import subprocess
import sys

import numpy as np
import pandas as pd
import pytest

from rarecatch.config import SAMPLES
from rarecatch.engine.codegen import write_script
from rarecatch.engine.data import DataError, Encoder, describe, read_table, split, tidy
from rarecatch.engine.learn import TRAININGS, fit, resample, smote, undo
from rarecatch.engine.measure import best_threshold, cost, counts, paired_gain, rates
from rarecatch.engine.study import compare, reasons


@pytest.fixture(scope="module")
def parts():
    return tidy(pd.read_parquet(SAMPLES / "parts.parquet"))


@pytest.fixture(scope="module")
def done(parts):
    return compare(parts, "defect", "Yes", None, [], 90, 3, None)


def test_samples_are_rare():
    for name, target, rare, most in (("complaints", "answered_late", "Yes", 0.02), ("cards", "fraud", 1, 0.002), ("parts", "defect", "Yes", 0.02)):
        d = pd.read_parquet(SAMPLES / f"{name}.parquet")
        assert 0.001 < (d[target] == rare).mean() < most


def test_company_history_knows_nothing_about_the_future():
    """Recomputed the slow way for a few rows: only cases sent 60 days or more before count."""
    d = pd.read_parquet(SAMPLES / "complaints.parquet")
    day = pd.to_datetime(d.sent_to_company)
    for i in np.random.default_rng(0).choice(np.flatnonzero(d.company_late_rate.notna()), 25, replace=False):
        old = d[(d.company == d.company[i]) & (day < day[i] - pd.Timedelta(days=60))]
        assert d.company_late_rate[i] == pytest.approx((old.answered_late == "Yes").mean(), abs=6e-5)


def test_time_split_never_learns_from_later_rows():
    d = tidy(pd.read_parquet(SAMPLES / "complaints.parquet").sample(20_000, random_state=1))
    t = split(d, "answered_late", "Yes", "sent_to_company")
    day = pd.to_datetime(d.sent_to_company).to_numpy()[t.order]
    assert t.by_time and day[t.part == 0].max() <= day[t.part == 1].min() and day[t.part == 1].max() <= day[t.part == 2].min()
    assert "sent_to_company" not in t.X and "answered_late" not in t.X


def test_random_split_keeps_the_share(parts):
    t = split(parts, "defect", "Yes", None)
    share = [t.y[t.part == k].mean() for k in range(3)]
    assert max(share) - min(share) < 0.0005 and not t.by_time


def test_encoder_learns_only_from_training_rows(parts):
    X = parts.drop(columns="defect")
    a = Encoder().fit(X.iloc[:5000]).transform(X.iloc[:6000])
    Z = X.copy()
    Z.loc[5000:, "temperature"] = 1e9
    b = Encoder().fit(Z.iloc[:5000]).transform(Z.iloc[:5000])
    assert np.array_equal(a[:5000], b)
    odd = X.iloc[:3].copy()
    odd["line"] = ["never seen", None, "A"]
    e = Encoder().fit(X)
    out = e.transform(odd)
    i, j = e.blocks[e.columns.index("line") - len(e.numbers)]
    assert out[:, i:j].sum(axis=1).tolist() == [0, 0, 1]


def test_smote_stays_between_neighbours_and_keeps_categories_whole():
    rng = np.random.default_rng(0)
    X = np.column_stack([rng.normal(size=(60, 2)), np.eye(3)[rng.integers(0, 3, 60)]]).astype(np.float32)
    new = smote(X, [(2, 5)], 500, rng)
    assert new.shape == (500, 5) and (new[:, 2:].sum(axis=1) == 1).all() and set(np.unique(new[:, 2:])) == {0, 1}
    assert new[:, :2].min() >= X[:, :2].min() - 1e-5 and new[:, :2].max() <= X[:, :2].max() + 1e-5


@pytest.mark.parametrize("how, size", [("none", 1000), ("under", 40), ("over", 1960), ("smote", 1960)])
def test_resampling_sizes(how, size):
    rng = np.random.default_rng(0)
    X, y = rng.normal(size=(1000, 3)).astype(np.float32), np.r_[np.ones(20), np.zeros(980)].astype(np.int8)
    Xr, yr = resample(X, y, how, [], 0)
    assert len(yr) == len(Xr) == size and yr.sum() == (20 if how == "none" else size // 2)


def test_undo_gives_back_the_real_chance():
    """With plenty of data, a model on undersampled rows plus the correction agrees with one on all rows."""
    rng = np.random.default_rng(0)
    X = rng.normal(size=(200_000, 1)).astype(np.float32)
    true = 1 / (1 + np.exp(5 - 1.2 * X[:, 0]))
    y = (rng.random(len(X)) < true).astype(np.int8)
    m, _ = fit("linear", "under", X, y, [])
    raw = m.predict_proba(X)[:, 1]
    assert raw.mean() > 10 * y.mean() and abs(undo(raw, y.mean()).mean() - y.mean()) < 0.002
    assert np.corrcoef(undo(raw, y.mean()), true)[0, 1] > 0.99


def test_best_threshold_is_the_cheapest():
    rng = np.random.default_rng(0)
    y = (rng.random(3000) < 0.03).astype(int)
    p = np.clip(rng.normal(0.1 + 0.25 * y, 0.1), 0, 1).round(3)
    t = best_threshold(y, p, 50, 2)
    of = lambda t: cost(*counts(y, p, t)[:3], 50, 2)  # noqa: E731
    assert of(t) == min(of(x) for x in np.unique(np.r_[p, 1.1]))
    capped = best_threshold(y, p, 50, 2, 0.01)
    assert (p >= capped).mean() <= 0.01
    assert best_threshold(y, np.full(3000, 0.5), 2.1, 2) > 0.5  # nothing is worth checking


def test_chance_times_damage_rule():
    """With true chances, the cheapest threshold is the cost of a check divided by the cost of a miss."""
    rng = np.random.default_rng(1)
    p = rng.beta(0.4, 20, 400_000)
    y = (rng.random(len(p)) < p).astype(int)
    assert best_threshold(y, p, 60, 2) == pytest.approx(2 / 60, rel=0.25)


def test_rates_by_hand():
    r = rates(30, 70, 20, 880)
    assert (r["precision"], r["recall"], r["accuracy"], r["flagged"]) == (0.3, 0.6, 0.91, 0.1)
    assert r["f1"] == pytest.approx(0.4) and r["f2"] == pytest.approx(0.5)
    assert r["mcc"] == pytest.approx((30 * 880 - 70 * 20) / (100 * 50 * 950 * 900) ** 0.5)
    assert rates(0, 0, 10, 990)["precision"] == 0


def test_paired_range_covers_zero_for_equal_rules():
    rng = np.random.default_rng(0)
    y = (rng.random(20_000) < 0.02).astype(int)
    a, b = rng.random(20_000) < 0.05, rng.random(20_000) < 0.05
    g = paired_gain(y, a, b, 50, 2)
    assert g["low"] < 0 < g["high"]
    exact = (cost(*[((b) & (y == 1)).sum(), ((b) & (y == 0)).sum(), ((~b) & (y == 1)).sum()], 50, 2) - cost(*[((a) & (y == 1)).sum(), ((a) & (y == 0)).sum(), ((~a) & (y == 1)).sum()], 50, 2)) / 20
    assert g["gain"] == pytest.approx(exact)


def test_comparison(done):
    r, _, _ = done
    rows = {x["id"]: x for x in r["rows"]}
    assert len(rows) == 10 and {x["training"] for x in r["rows"]} == set(TRAININGS)
    assert rows[r["pick"]]["model"] == "trees"
    plain = rows["trees-none"]
    assert plain["half"]["recall"] < 0.15 and plain["tuned"]["recall"] > 0.5
    assert plain["tuned"]["saved"] > plain["half"]["saved"] + 0.25
    assert abs(plain["scores"]["mean"] - r["test_base"]) < 0.004 and rows["trees-under"]["scores"]["mean"] > 10 * r["test_base"]
    assert abs(rows["trees-under"]["fixed"]["mean"] - r["test_base"]) < 0.02
    for x in r["rows"]:
        t = x["tuned"]
        assert t["tp"] + t["fn"] == pytest.approx(91) and t["cost"] == pytest.approx(90 * t["fn"] + 3 * (t["tp"] + t["fp"]))
        assert x["curve"]["tv"] == sorted(x["curve"]["tv"]) and max(x["curve"]["ts"]) <= 91


def test_stored_model_gives_the_same_numbers(done, parts):
    r, kept, tb = done
    test = parts.loc[tb.order[tb.part == 2]]
    p = kept.chance(test)
    y = (test.defect == "Yes").to_numpy()
    pick = next(x for x in r["rows"] if x["id"] == r["pick"])
    if pick["repeats"] == 1:
        assert (p[y] >= r["threshold"]).sum() == pick["tuned"]["tp"]
    assert p.mean() == pytest.approx(y.mean(), abs=0.004)
    top = test.iloc[np.argsort(-p)[:5]].reset_index(drop=True)
    why = reasons(kept, top)
    assert all(w and w[0]["lift"] > 1.5 for w in why) and {x["column"] for w in why for x in w} <= set(kept.columns)


@pytest.mark.parametrize("pick", ["linear-none", "trees-weights", "linear-under", "trees-over", "linear-smote"])
def test_script_runs(tmp_path, done, parts, pick):
    r, kept, _ = done
    e = kept.encoder
    parts.to_csv(tmp_path / "d.csv", index=False)
    (tmp_path / "train.py").write_text(
        write_script({**r, "pick": pick}, {"numbers": [n[0] for n in e.numbers], "texts": [t[0] for t in e.texts]}, {"miss": 90, "check": 3, "most": None}, "d.csv"), encoding="utf-8"
    )
    out = subprocess.run([sys.executable, "train.py", "d.csv"], cwd=tmp_path, capture_output=True, text=True)
    assert out.returncode == 0, out.stderr
    saved = float(out.stdout.split("Cost saved")[1].split("%")[0])
    assert 8 < saved < 65, out.stdout


def table(n=1000, rare=60, **more):
    return tidy(pd.DataFrame({"a": np.arange(n) % 7, "y": ["bad"] * rare + ["ok"] * (n - rare), **more}))


@pytest.mark.parametrize(
    "d, target, rare, words", [(table(rare=10), "y", "bad", "At least 50"), (table(rare=400), "y", "bad", "not rare"), (table(), "y", "none", "No row"), (table(), "z", "bad", "not in this file")]
)
def test_setup_problems_are_explained(d, target, rare, words):
    with pytest.raises(DataError, match=words):
        split(d, target, rare, None)


def test_reading_files():
    d = read_table("x.csv", b"id;when;amount;fraud\n" + b"".join(b"%d;2024-%02d-%02d;%d;%d\n" % (i, i % 12 + 1, i % 28 + 1, i % 90, i % 50 == 0) for i in range(600)))
    i = describe(d)
    assert i["suggested"] == {"target": "fraud", "rare": "1", "time": "when"} and len(i["preview"]) == 8
    for name, raw in (("a.csv", b""), ("a.pdf", b"x"), ("a.xlsx", b"no"), ("a.csv", b"\x00\x01")):
        with pytest.raises(DataError):
            read_table(name, raw)
    with pytest.raises(DataError, match="same name"):
        tidy(pd.DataFrame([[1, 2]], columns=["a", "a"]))


def test_useless_columns_are_left_out():
    n = 400
    d = pd.DataFrame({"id": np.arange(n, dtype=float), "same": ["x"] * n, "text": [f"note {i}" for i in range(n)], "v": np.random.default_rng(0).normal(size=n)})
    e = Encoder().fit(tidy(d))
    assert e.columns == ["v"] and {c for c, _ in e.dropped} == {"id", "same", "text"}
