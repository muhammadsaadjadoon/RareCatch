"""Builds the three sample files in backend/samples.

python scripts/prepare_data.py complaints_150k.parquet creditcard.csv

complaints_150k.parquet: a random sample of the CFPB complaint database, 2018 to 2026.
creditcard.csv: the ULB credit card fraud data (see data/README.md).
"""

import sys
from pathlib import Path

import numpy as np
import pandas as pd

OUT = Path(__file__).resolve().parents[1] / "backend" / "samples"


def complaints(path: str) -> pd.DataFrame:
    """Everything here is known on the day the complaint reaches the company."""
    d = pd.read_parquet(path)
    sent = pd.to_datetime(d.date_sent_to_company)
    d = d.assign(sent=sent, received=pd.to_datetime(d.date_received)).sort_values(["sent", "complaint_id"], kind="stable").reset_index(drop=True)
    day = d.sent.to_numpy().astype("datetime64[D]").astype(int)
    late = d.target_untimely.to_numpy().astype(float)
    n30, rate = np.zeros(len(d)), np.full(len(d), np.nan)
    for at in d.groupby("company", observed=True).indices.values():
        t, y = day[at], np.concatenate([[0], np.cumsum(late[at])])
        here = np.searchsorted(t, t, "left")
        n30[at] = here - np.searchsorted(t, t - 30, "left")
        # a late answer is only known after the deadline, so the last 60 days do not count yet
        known = np.searchsorted(t, t - 60, "left")
        ok = known > 0
        rate[at[ok]] = y[known[ok]] / known[ok]
    return pd.DataFrame(
        {
            "sent_to_company": d.sent.dt.strftime("%Y-%m-%d"),
            "product": d["product"].astype(str),
            "sub_product": d.sub_product.astype(object),
            "issue": d.issue.astype(object),
            "company": d.company.astype(str),
            "state": d.state.astype(object),
            "submitted_via": d.submitted_via.astype(str),
            "customer_group": d.tags.astype(object),
            "days_to_send": (d.sent - d.received).dt.days.clip(0, 365),
            "company_cases_30d": n30.astype(int),
            "company_late_rate": rate.round(4),
            "answered_late": np.where(late == 1, "Yes", "No"),
        }
    )


def cards(path: str) -> pd.DataFrame:
    d = pd.read_csv(path)
    d = d.rename(columns={"Time": "seconds", "Amount": "amount", "Class": "fraud"})
    for c in d.columns:
        if c.startswith("V"):
            d[c] = d[c].round(2).astype("float32")
    d["seconds"] = d.seconds.astype("int32")
    d["fraud"] = d.fraud.astype("int8")
    return d


def parts(n: int = 40_000, seed: int = 11) -> tuple[pd.DataFrame, np.ndarray]:
    """Invented machine parts. The true chance of a defect is known for every part, so the best rule is known too."""
    r = np.random.default_rng(seed)
    line = r.choice(["A", "B", "C", "D"], n, p=[0.4, 0.3, 0.2, 0.1])
    heat, press, wear = r.normal(182, 6, n), r.normal(44, 4, n), r.gamma(3, 18, n)
    supplier = r.choice(["Nordic", "Delta", "Atlas"], n, p=[0.5, 0.35, 0.15])
    z = -10.2 + 0.33 * np.abs(heat - 182) + 0.034 * wear + 1.5 * (line == "D") + 1.8 * (supplier == "Atlas") + 0.25 * np.maximum(press - 47, 0) * (heat > 186)
    p = 1 / (1 + np.exp(-z))
    d = pd.DataFrame(
        {
            "line": line,
            "supplier": supplier,
            "temperature": heat.round(1),
            "pressure": press.round(1),
            "tool_hours": wear.round(1),
            "operator": r.choice([f"op{i}" for i in range(1, 13)], n),
            "humidity": r.normal(40, 8, n).round(1),
        }
    )
    d["defect"] = np.where(r.random(n) < p, "Yes", "No")
    return d, p


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, table in (("complaints", complaints(sys.argv[1])), ("cards", cards(sys.argv[2])), ("parts", parts()[0])):
        table.to_parquet(OUT / f"{name}.parquet", index=False, compression="zstd", compression_level=19)
        rare = table.iloc[:, -1].isin(["Yes", 1]).mean()
        print(f"{name}: {len(table):,} rows, {table.shape[1]} columns, {rare:.2%} rare, {(OUT / f'{name}.parquet').stat().st_size / 1e6:.1f} MB")
