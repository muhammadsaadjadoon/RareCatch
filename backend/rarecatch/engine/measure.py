"""Measures that still mean something when almost every row is a 'no'."""

from __future__ import annotations

import numpy as np
from sklearn.metrics import average_precision_score, roc_auc_score


def counts(y: np.ndarray, p: np.ndarray, t: float) -> tuple[int, int, int, int]:
    """Caught, false alarms, missed, left alone."""
    f = p >= t
    tp, fp = int((f & (y == 1)).sum()), int((f & (y == 0)).sum())
    return tp, fp, int(y.sum()) - tp, int(len(y) - y.sum()) - fp


def rates(tp: float, fp: float, fn: float, tn: float) -> dict:
    n = tp + fp + fn + tn
    precision, recall = tp / (tp + fp) if tp + fp else 0.0, tp / (tp + fn) if tp + fn else 0.0
    down = float(tp + fp) * (tp + fn) * (tn + fp) * (tn + fn)
    f = lambda b: (1 + b * b) * precision * recall / (b * b * precision + recall) if precision + recall else 0.0  # noqa: E731
    return {
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "precision": precision, "recall": recall, "f1": f(1), "f2": f(2),
        "accuracy": (tp + tn) / n, "mcc": (tp * tn - fp * fn) / down**0.5 if down else 0.0, "flagged": (tp + fp) / n,
    }  # fmt: skip


def cost(tp, fp, fn, miss: float, check: float):
    """Every flagged case is checked by a person. Every missed case causes its damage."""
    return miss * fn + check * (tp + fp)


def ladder(y: np.ndarray, p: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """All useful thresholds from high to low, with the cases caught and the false alarms at each."""
    at = np.argsort(-p, kind="stable")
    s, r = p[at], y[at]
    last = np.flatnonzero(np.append(s[1:] != s[:-1], True))
    tp = np.cumsum(r)[last]
    return s[last], tp, last + 1 - tp


def best_threshold(y: np.ndarray, p: np.ndarray, miss: float, check: float, most: float | None = None) -> float:
    """The cheapest threshold on the tuning rows. ``most``: the largest share of cases that people can check."""
    t, tp, fp = ladder(y, p)
    c = cost(tp, fp, y.sum() - tp, miss, check).astype(float)
    if most is not None:
        c[(tp + fp) > most * len(y)] = np.inf
    nothing = miss * float(y.sum())
    if not np.isfinite(c).any() or c.min() >= nothing:
        return float(np.nextafter(p.max(), np.inf))  # checking is never worth it: flag nobody
    i = int(c.argmin())
    below = t[i + 1] if i + 1 < len(t) else t[i]
    return float((t[i] + below) / 2)


def scores(y: np.ndarray, p: np.ndarray) -> dict:
    return {"pr_auc": float(average_precision_score(y, p)), "roc_auc": float(roc_auc_score(y, p)), "brier": float(((p - y) ** 2).mean()), "mean": float(p.mean())}


def reliability(y: np.ndarray, p: np.ndarray, bins: int = 8) -> list[dict]:
    """Said and real share in groups of equal expected weight, so that the rare high scores get their own groups."""
    at = np.argsort(p)
    w = np.cumsum(p[at] + y.mean() / 4)
    group = np.minimum((w / w[-1] * bins).astype(int), bins - 1)
    return [{"said": float(p[at][group == g].mean()), "real": float(y[at][group == g].mean()), "n": int((group == g).sum())} for g in range(bins) if (group == g).sum() >= 20]


def paired_gain(y: np.ndarray, a: np.ndarray, b: np.ndarray, miss: float, check: float, rounds: int = 2000, seed: int = 0) -> dict:
    """How much cheaper flags ``a`` are than flags ``b``, per 1,000 cases, with a 95% bootstrap range.

    Both are judged on the same resampled cases. Only eight kinds of case exist, so drawing their counts is enough.
    """
    kind = (y.astype(int) * 4 + a.astype(int) * 2 + b.astype(int)).astype(int)
    share = np.bincount(kind, minlength=8) / len(y)
    k = np.arange(8)
    own = np.where(k & 4, miss, 0.0)
    diff = (np.where(k & 1, check, own) - np.where(k & 2, check, own)) * 1000
    draw = np.random.default_rng(seed).multinomial(len(y), share, rounds) / len(y)
    g = draw @ diff
    return {"gain": float(share @ diff), "low": float(np.quantile(g, 0.025)), "high": float(np.quantile(g, 0.975))}
