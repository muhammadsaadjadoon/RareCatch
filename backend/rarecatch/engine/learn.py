"""The five ways to train, and the two models."""

from __future__ import annotations

import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import NearestNeighbors

TRAININGS = {
    "none": "As it is",
    "weights": "Class weights",
    "under": "Undersampling",
    "over": "Oversampling",
    "smote": "SMOTE",
}
MODELS = {"linear": "Logistic regression", "trees": "Boosted trees"}
# scikit-learn 1.10 renamed the setting for the strength of the penalty
STRENGTH = {"alpha": 2.0} if "alpha" in LogisticRegression().get_params() else {"C": 0.5}
RANDOM = {"under", "over", "smote"}


def smote(X: np.ndarray, blocks: list[tuple[int, int]], extra: int, rng: np.random.Generator, k: int = 5) -> np.ndarray:
    """New rare rows between a rare row and one of its rare neighbours (Chawla and others, 2002).

    Yes/no inputs of a text column cannot be averaged. They take the most common value among the neighbours (SMOTE-NC).
    """
    k = min(k, len(X) - 1)
    near = NearestNeighbors(n_neighbors=k + 1).fit(X).kneighbors(X, return_distance=False)[:, 1:]
    a = rng.integers(0, len(X), extra)
    b = near[a, rng.integers(0, k, extra)]
    out = X[a] + rng.random((extra, 1), dtype=np.float32) * (X[b] - X[a])
    for i, j in blocks:
        votes = X[near][:, :, i:j].sum(axis=1) + 0.5 * X[:, i:j]
        winner = np.zeros_like(votes)
        winner[np.arange(len(X)), votes.argmax(axis=1)] = 1
        out[:, i:j] = winner[a]
    return out


def resample(X: np.ndarray, y: np.ndarray, how: str, blocks: list[tuple[int, int]], seed: int) -> tuple[np.ndarray, np.ndarray]:
    """Balances the training rows one to one. Never used on the rows for tuning or testing."""
    rng = np.random.default_rng(seed)
    rare, rest = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    if how == "under":
        at = np.concatenate([rare, rng.choice(rest, len(rare), replace=False)])
    elif how == "over":
        at = np.concatenate([rest, rare, rng.choice(rare, len(rest) - len(rare))])
    elif how == "smote":
        new = smote(X[rare], blocks, len(rest) - len(rare), rng)
        X, y = np.concatenate([X, new]), np.concatenate([y, np.ones(len(new), y.dtype)])
        at = np.arange(len(y))
    else:
        return X, y
    at = rng.permutation(at)
    return X[at], y[at]


def fit(model: str, how: str, X: np.ndarray, y: np.ndarray, blocks: list[tuple[int, int]], seed: int = 0):
    """Returns the trained model and the number of rows it learned from."""
    Xt, yt = resample(X, y, how, blocks, seed)
    w = None
    if how == "weights":
        w = np.where(yt == 1, len(yt) / (2 * yt.sum()), len(yt) / (2 * (len(yt) - yt.sum())))
    if model == "linear":
        m = LogisticRegression(**STRENGTH, max_iter=400, tol=1e-3)
    else:
        m = HistGradientBoostingClassifier(
            max_iter=120, learning_rate=0.07, max_leaf_nodes=15, min_samples_leaf=max(5, min(40, int(y.sum()) // 15)), l2_regularization=5.0, max_bins=96, early_stopping=False, random_state=seed
        )
    return m.fit(Xt, yt, sample_weight=w), len(yt)


def chance(m, X: np.ndarray) -> np.ndarray:
    return m.predict_proba(X)[:, 1].astype(float)


def undo(p: np.ndarray, base: float) -> np.ndarray:
    """Turns the scores of a balanced training back into real chances (Elkan 2001, Dal Pozzolo and others 2015)."""
    odds = np.clip(p, 1e-9, 1 - 1e-9)
    odds = odds / (1 - odds) * base / (1 - base)
    return odds / (1 + odds)


class Repair:
    """Real chances from the scores of a balanced training: first the exact correction for the share of rare rows,
    then a small adjustment that is learned from the tuning rows (Platt 1999). The order of the cases stays the same.
    """

    def __init__(self, base: float, p: np.ndarray, y: np.ndarray):
        self.base, self.a, self.b = base, 1.0, 0.0
        z = self._logit(undo(p, base))
        m = LogisticRegression(**({"alpha": 1e-3} if "alpha" in STRENGTH else {"C": 1e3})).fit(z[:, None], y)
        if m.coef_[0, 0] > 0:
            self.a, self.b = float(m.coef_[0, 0]), float(m.intercept_[0])

    @staticmethod
    def _logit(p: np.ndarray) -> np.ndarray:
        p = np.clip(p, 1e-9, 1 - 1e-9)
        return np.log(p / (1 - p))

    def __call__(self, p: np.ndarray) -> np.ndarray:
        return 1 / (1 + np.exp(-(self.a * self._logit(undo(np.asarray(p, float), self.base)) + self.b)))


def unchanged(p: np.ndarray) -> np.ndarray:
    return p
