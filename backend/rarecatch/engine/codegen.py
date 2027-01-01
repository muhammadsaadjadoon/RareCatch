"""Writes a Python script that trains and tunes the recommended strategy outside RareCatch."""

from __future__ import annotations

from .data import show

BALANCE = {
    "none": "",
    "weights": "",
    "under": """
def balance(X, y):
    \"\"\"Keep every rare row and the same number of other rows.\"\"\"
    rng = np.random.default_rng(0)
    rare, rest = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    at = rng.permutation(np.concatenate([rare, rng.choice(rest, len(rare), replace=False)]))
    return X[at], y[at]
""",
    "over": """
def balance(X, y):
    \"\"\"Repeat rare rows until both classes have the same size.\"\"\"
    rng = np.random.default_rng(0)
    rare, rest = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    at = rng.permutation(np.concatenate([rest, rare, rng.choice(rare, len(rest) - len(rare))]))
    return X[at], y[at]
""",
    "smote": """
def balance(X, y):
    \"\"\"SMOTE: new rare rows between a rare row and one of its five nearest rare rows.\"\"\"
    from sklearn.neighbors import NearestNeighbors

    rng = np.random.default_rng(0)
    R = X[y == 1]
    extra = int((y == 0).sum() - len(R))
    near = NearestNeighbors(n_neighbors=6).fit(R).kneighbors(R, return_distance=False)[:, 1:]
    a = rng.integers(0, len(R), extra)
    b = near[a, rng.integers(0, near.shape[1], extra)]
    new = R[a] + rng.random((extra, 1)) * (R[b] - R[a])
    at = rng.permutation(len(X) + extra)
    return np.concatenate([X, new])[at], np.concatenate([y, np.ones(extra, int)])[at]
""",
}


def write_script(r: dict, setup: dict, policy: dict, file: str) -> str:
    model, how = r["pick"].split("-")
    numbers = setup["numbers"]
    texts = setup["texts"]
    weight = ', class_weight="balanced"' if how == "weights" else ""
    if model == "linear":
        imp, make = "from sklearn.linear_model import LogisticRegression", f"LogisticRegression(max_iter=1000{weight})"
    else:
        imp = "from sklearn.ensemble import HistGradientBoostingClassifier"
        make = f"HistGradientBoostingClassifier(max_iter=120, learning_rate=0.07, max_leaf_nodes=15, l2_regularization=5.0, early_stopping=False, random_state=0{weight})"
    resample = how in ("under", "over", "smote")
    most = policy.get("most")
    return f'''"""Trains and tunes the strategy that RareCatch recommended.

Strategy: {model} model, training "{how}", threshold chosen by cost.
Needs: pip install numpy pandas scikit-learn
Use:   python train.py {file if file.endswith(".csv") else "data.csv"}
"""

import sys

import numpy as np
import pandas as pd
from sklearn.compose import make_column_transformer
from sklearn.impute import SimpleImputer
{imp}
from sklearn.metrics import average_precision_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

TARGET, RARE, TIME = {r["target"]!r}, {show(r["rare"])!r}, {r["time"]!r}
NUMBERS = {numbers!r}
TEXTS = {texts!r}
MISS_COST, CHECK_COST, MOST = {policy["miss"]!r}, {policy["check"]!r}, {most!r}  # MOST: largest share of cases you can check
{BALANCE[how]}

def best_threshold(y, p):
    """The cheapest threshold: every flagged case costs a check, every missed case costs its damage."""
    order = np.argsort(-p)
    caught = np.cumsum(y[order])
    flagged = np.arange(1, len(y) + 1)
    cost = MISS_COST * (y.sum() - caught) + CHECK_COST * flagged
    if MOST is not None:
        cost = np.where(flagged > MOST * len(y), np.inf, cost)
    i = int(cost.argmin())
    return float("inf") if cost[i] >= MISS_COST * y.sum() else float(p[order][i])


d = pd.read_csv(sys.argv[1])
d = d[d[TARGET].notna()]
if TIME:
    d = d.sort_values(TIME, kind="stable")
else:
    d = d.sample(frac=1, random_state=0)
y = (d[TARGET].map(lambda v: str(int(v)) if isinstance(v, float) and v.is_integer() else str(v)) == RARE).to_numpy().astype(int)
a, b = int(0.6 * len(d)), int(0.8 * len(d))  # learn on the first 60%, tune on the next 20%, test on the rest

prepare = make_column_transformer(
    (make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), NUMBERS),
    (OneHotEncoder(handle_unknown="infrequent_if_exist", min_frequency=20, max_categories=40, sparse_output=False), TEXTS),
)
X = np.concatenate([prepare.fit_transform(d.iloc[:a]), prepare.transform(d.iloc[a:])])
model = {make}
model.fit({"*balance(X[:a], y[:a])" if resample else "X[:a], y[:a]"})

chance = model.predict_proba(X)[:, 1]
threshold = best_threshold(y[a:b], chance[a:b])
yt, flag = y[b:], chance[b:] >= threshold
cost = MISS_COST * ((yt == 1) & ~flag).sum() + CHECK_COST * flag.sum()
print(f"Threshold          {{threshold:.4f}}")
print(f"Caught             {{(flag & (yt == 1)).sum()}} of {{yt.sum()}} rare cases")
print(f"Right when flagged {{yt[flag].mean() if flag.any() else 0:.1%}}")
print(f"PR-AUC             {{average_precision_score(yt, chance[b:]):.3f}} (by luck: {{yt.mean():.3f}})")
print(f"Cost saved         {{1 - cost / (MISS_COST * yt.sum()):.1%}} compared with checking nobody")
'''
