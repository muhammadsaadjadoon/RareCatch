"""One complete comparison: twenty combinations, honest test numbers, and a recommendation."""

from __future__ import annotations

import time
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np
import pandas as pd

from .data import Encoder, Table, split
from .learn import MODELS, RANDOM, TRAININGS, Repair, chance, fit, unchanged
from .measure import (
    best_threshold,
    cost,
    counts,
    ladder,
    paired_gain,
    rates,
    reliability,
    scores,
)

SEEDS = 3
ORDER = {k: i for i, k in enumerate(("none", "weights", "under", "over", "smote"))}  # simplest first


@dataclass
class Kept:
    """What is needed to score new cases later."""

    encoder: Encoder
    model: object
    repair: Callable[[np.ndarray], np.ndarray]
    columns: list[str]

    def chance(self, X: pd.DataFrame) -> np.ndarray:
        return self.repair(chance(self.model, self.encoder.transform(X)))


def _steps(y: np.ndarray, p: np.ndarray, grid: np.ndarray) -> tuple[list[int], list[int]]:
    """Caught and false alarms when everything at or above each threshold is flagged."""
    s = np.sort(p)
    r = np.sort(p[y == 1])
    flagged = len(s) - np.searchsorted(s, grid, "left")
    tp = len(r) - np.searchsorted(r, grid, "left")
    return tp.tolist(), (flagged - tp).tolist()


def _grid(y: np.ndarray, p: np.ndarray, cut: float, size: int = 150) -> np.ndarray:
    """Thresholds for the curves: dense where few cases are flagged, because that is where decisions are made."""
    t, tp, fp = ladder(y, p)
    n = tp + fp
    want = np.unique(np.geomspace(1, len(y), size).astype(int))
    at = np.unique(np.searchsorted(n, want, "left").clip(0, len(t) - 1))
    return np.unique(np.append(t[at], cut))[::-1]  # the chosen threshold is always one of the steps


def compare(
    d: pd.DataFrame, target: str, rare: str, when: str | None, leave: list[str], miss: float, check: float, most: float | None, tell: Callable[[int, str], None] = lambda p, s: None
) -> tuple[dict, Kept, Table]:
    tell(2, "Splitting the rows")
    tb: Table = split(d, target, rare, when, leave)
    tr, va, te = (tb.part == k for k in range(3))
    y, yt, yv, ys = tb.y, tb.y[tr], tb.y[va], tb.y[te]
    enc = Encoder().fit(tb.X[tr])
    X = enc.transform(tb.X)
    Xt, Xv, Xs = X[tr], X[va], X[te]
    base = float(yt.mean())
    notes = list(tb.notes) + [f"“{c}” is not used: {why}." for c, why in enc.dropped]
    if ys.sum() < 50:
        notes.append(f"The test rows hold only {int(ys.sum())} rare cases, so the ranges are wide.")

    nothing = cost(0, 0, int(ys.sum()), miss, check)
    rows, fits, repairs, flags_v, flags_t = [], {}, {}, {}, {}
    todo = sum(SEEDS if k in RANDOM else 1 for m in MODELS for k in TRAININGS)
    done = 0
    for m in MODELS:
        for k in TRAININGS:
            seeds = SEEDS if k in RANDOM else 1
            runs = []
            for seed in range(seeds):
                tell(5 + round(85 * done / todo), f"{MODELS[m]}, {TRAININGS[k].lower()}" + (f", repeat {seed + 1} of {seeds}" if seeds > 1 else ""))
                clock = time.perf_counter()
                model, used = fit(m, k, Xt, yt, enc.blocks, seed)
                took = time.perf_counter() - clock
                pv, ps = chance(model, Xv), chance(model, Xs)
                cut = best_threshold(yv, pv, miss, check, most)
                runs.append({"half": counts(ys, ps, 0.5), "tuned": counts(ys, ps, cut), "cut": cut, "scores": scores(ys, ps), "took": took})
                if seed == 0:
                    fits[m, k] = (model, pv, ps, cut, used)
                done += 1
            model, pv, ps, cut, used = fits[m, k]
            mean = {q: float(np.mean([r["scores"][q] for r in runs])) for q in runs[0]["scores"]}
            repair = repairs[m, k] = unchanged if k == "none" else Repair(base, pv, yv)
            fixed = repair(ps)
            grid = _grid(yv, pv, cut)
            row = {
                "id": f"{m}-{k}", "model": m, "training": k, "scores": mean, "seconds": float(np.mean([r["took"] for r in runs])), "rows": used, "repeats": seeds,
                "fixed": {"mean": float(fixed.mean()), "brier": float(((fixed - ys) ** 2).mean())},
                "curve": dict(zip(("t", "tv", "fv", "ts", "fs"), (grid.tolist(), *_steps(yv, pv, grid), *_steps(ys, ps, grid)), strict=True)),
                "reliability": reliability(ys, ps), "reliability_fixed": reliability(ys, fixed),
            }  # fmt: skip
            for name in ("half", "tuned"):
                c = np.array([r[name] for r in runs], float)
                got = rates(*c.mean(axis=0))
                each = [cost(a, b, f, miss, check) for a, b, f, _ in c]
                got |= {"cost": float(np.mean(each)), "saved": float(1 - np.mean(each) / nothing), "low": float(np.min(each)), "high": float(np.max(each)), "threshold": 0.5 if name == "half" else cut}
                row[name] = got
                t = got["threshold"]
                flags_v[m, k, name], flags_t[m, k, name] = pv >= t, ps >= t
            tp, fp, fn, _ = counts(yv, pv, cut)
            row["tuning_cost"] = float(cost(tp, fp, fn, miss, check))
            rows.append(row)

    tell(92, "Checking which differences are real")
    # the choice is made on the tuning rows; the test rows only report
    lead = min(rows, key=lambda r: r["tuning_cost"])
    key = lambda r: (r["model"], r["training"], "tuned")  # noqa: E731
    equal = []
    for r in rows:
        g = paired_gain(yv, flags_v[key(lead)], flags_v[key(r)], miss, check)
        if r is lead or (g["low"] <= 0 and r["tuning_cost"] <= 1.1 * lead["tuning_cost"]):
            equal.append(r)
    pick = min(equal, key=lambda r: (ORDER[r["training"]], r["tuning_cost"]))
    for r in rows:
        r["equal"] = r in equal
        r["against"] = {n: paired_gain(ys, flags_t[key(pick)], flags_t[r["model"], r["training"], n], miss, check) for n in ("half", "tuned")}

    tell(95, "Finding what the model looks at")
    model, pv, ps, cut, _ = fits[pick["model"], pick["training"]]
    drivers = _drivers(model, enc, Xs, ys)
    repair = repairs[pick["model"], pick["training"]]
    fixed_cut = float(repair(np.array([cut]))[0])
    fixed_v, fixed_s = repair(pv), repair(ps)
    edges = np.linspace(-7, 5, 49)
    logit = np.log(np.clip(fixed_s, 1e-4, 0.9999) / (1 - np.clip(fixed_s, 1e-4, 0.9999)))
    hist = {"edges": edges.tolist(), "rare": np.histogram(logit[ys == 1].clip(-7, 5), edges)[0].tolist(), "rest": np.histogram(logit[ys == 0].clip(-7, 5), edges)[0].tolist()}
    grid = _grid(yv, fixed_v, fixed_cut, 220)
    sim = dict(zip(("t", "tv", "fv", "ts", "fs"), (grid.tolist(), *_steps(yv, fixed_v, grid), *_steps(ys, fixed_s, grid)), strict=True))
    parts = [{"name": n, "rows": int(s.sum()), "rare": int(y[s].sum())} for n, s in (("Learn", tr), ("Tune", va), ("Test", te))]
    if tb.by_time and when:
        t = d.loc[tb.order, when]
        for part, s in zip(parts, (tr, va, te), strict=True):
            a, b = t[s].iloc[0], t[s].iloc[-1]
            part["from"], part["to"] = (str(v)[:10] if not isinstance(v, float) else f"{v:,.0f}" for v in (a, b))
    result = {
        "target": target, "rare": rare, "time": when if tb.by_time else None, "by_time": tb.by_time, "parts": parts, "base": float(y.mean()), "test_base": float(ys.mean()),
        "inputs": len(enc.columns), "costs": {"miss": miss, "check": check, "most": most}, "nothing": float(nothing), "rows": rows, "pick": pick["id"], "leader": lead["id"],
        "threshold": fixed_cut, "drivers": drivers, "hist": hist, "sim": sim, "notes": notes,
    }  # fmt: skip
    tell(98, "Saving")
    return result, Kept(enc, model, repair, enc.columns), tb


def _drivers(model, enc: Encoder, X: np.ndarray, y: np.ndarray, most: int = 20_000) -> list[dict]:
    """How much the ranking suffers when one column is shuffled."""
    from sklearn.metrics import average_precision_score

    rng = np.random.default_rng(0)
    rare, rest = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    at = np.sort(np.concatenate([rare, rng.choice(rest, min(len(rest), most), replace=False)]))
    X, y = X[at], y[at]
    full = average_precision_score(y, chance(model, X))
    home = np.array(enc.home)
    out = []
    for c in enc.columns:
        cols = np.flatnonzero(home == c)
        drop = []
        for _ in range(3):
            Z = X.copy()
            Z[:, cols] = X[rng.permutation(len(X))][:, cols]
            drop.append(full - average_precision_score(y, chance(model, Z)))
        out.append({"name": c, "drop": float(np.mean(drop) / full)})
    return sorted(out, key=lambda r: -r["drop"])[:12]


def reasons(kept: Kept, X: pd.DataFrame, most: int = 3) -> list[list[dict]]:
    """For every row: the columns that raise its chance the most, compared with a typical value."""

    def z(p):
        p = np.clip(p, 1e-6, 1 - 1e-6)
        return np.log(p / (1 - p))

    own = z(kept.chance(X))
    lift = np.zeros((len(X), len(kept.columns)))
    for j, c in enumerate(kept.columns):
        Z = X.copy()
        Z[c] = kept.encoder.typical[c]
        lift[:, j] = own - z(kept.chance(Z))
    out = []
    for i in range(len(X)):
        top = [j for j in np.argsort(-lift[i])[:most] if lift[i, j] > 0.15]
        out.append(
            [
                {"column": kept.columns[j], "value": None if pd.isna(v := X[kept.columns[j]].iloc[i]) else (round(v, 3) if isinstance(v, float) else str(v)), "lift": float(np.exp(lift[i, j]))}
                for j in top
            ]
        )
    return out
