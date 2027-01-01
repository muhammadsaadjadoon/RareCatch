"""New cases: score them, put the risky ones in the queue, and keep count of what people found."""

from __future__ import annotations

import numpy as np
import pandas as pd
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from . import jobs
from .db import Batch, Case, Project, now
from .engine.data import DataError, show, split
from .engine.study import reasons

MAX_QUEUE = 2000


def _plain(v: object) -> object:
    if v is None or (isinstance(v, float) and not np.isfinite(v)) or pd.isna(v):
        return None
    if isinstance(v, pd.Timestamp):
        return str(v)[:19].removesuffix(" 00:00:00")
    return round(float(v), 6) if isinstance(v, (float, np.floating, int, np.integer)) else str(v)


def score(db: Session, a: Project, d: pd.DataFrame, source: str, name: str, truth: np.ndarray | None = None) -> tuple[Batch, np.ndarray]:
    kept, _ = jobs.kept(a.id)
    p = kept.chance(d)
    t = a.policy["threshold"]
    at = np.flatnonzero(p >= t)
    at = at[np.argsort(-p[at], kind="stable")]
    if len(at) > MAX_QUEUE:
        raise DataError(f"{len(at):,} of {len(d):,} cases would be flagged. That is too many to check. Raise the threshold, or check that the file holds the same columns as the training data.")
    b = Batch(project_id=a.id, source=source, name=name[:200], rows=len(d), flagged=len(at), threshold=t)
    db.add(b)
    db.flush()
    if len(at):
        part = d.iloc[at].reset_index(drop=True)
        why = reasons(kept, part)
        skip = {a.setup["target"]}
        for i, k in enumerate(at):
            values = {c: _plain(part[c].iloc[i]) for c in part.columns if c not in skip}
            db.add(Case(project_id=a.id, batch_id=b.id, row=int(k) + 1, values=values, chance=float(p[k]), reasons=why[i], truth=None if truth is None else bool(truth[k])))
    db.commit()
    return b, p


def example(db: Session, a: Project) -> Batch:
    """The next rows of the test part, in the order in which they really arrived."""
    _, test = jobs.kept(a.id)
    s = a.setup
    d = jobs.load(a.dataset_id)
    size = int(np.clip(25 / max(a.summary["flagged"], 1e-4), 300, 6000))
    start = a.example_at % len(test)
    rows = test[start : start + size]
    part = d.loc[rows].reset_index(drop=True)
    truth = part[s["target"]].map(lambda v: show(v) == s["rare"] if v is not None else False).to_numpy(bool)
    a.example_at = 0 if start + size >= len(test) else start + size
    b, _ = score(db, a, part, "example", f"Example cases {start + 1:,} to {start + len(rows):,}", truth)
    return b


def numbers(db: Session, project_ids: list[str]) -> dict[str, dict]:
    """For every project: what came in, what was flagged, and what people decided."""
    out = {i: {"checked_rows": 0, "flagged": 0, "waiting": 0, "caught": 0, "false": 0, "promised": 0.0} for i in project_ids}
    if not project_ids:
        return out
    for i, rows, flagged in db.execute(select(Batch.project_id, func.sum(Batch.rows), func.sum(Batch.flagged)).where(Batch.project_id.in_(project_ids)).group_by(Batch.project_id)):
        out[i] |= {"checked_rows": int(rows), "flagged": int(flagged)}
    q = (
        select(Case.project_id, *(func.sum(case((Case.status == s, 1), else_=0)) for s in ("waiting", "caught", "false")), func.sum(case((Case.status != "waiting", Case.chance), else_=0.0)))
        .where(Case.project_id.in_(project_ids))
        .group_by(Case.project_id)
    )
    for i, w, c, f, p in db.execute(q):
        out[i] |= {"waiting": int(w), "caught": int(c), "false": int(f), "promised": float(p)}
    return out


def decide(c: Case, answer: str, note: str | None) -> None:
    c.status = answer
    c.decided = None if answer == "waiting" else now()
    if note is not None:
        c.note = note


def form(a: Project) -> list[dict]:
    """The fields for one case, filled with typical values."""
    kept, _ = jobs.kept(a.id)
    e = kept.encoder
    out = [{"name": c, "kind": "number", "value": round(m, 4), "options": []} for c, m, *_ in e.numbers]
    out += [{"name": c, "kind": "text", "value": e.typical[c], "options": [v for v in lv if v not in ("(other)", "(missing)")]} for c, lv in e.texts]
    rank = {r["name"]: i for i, r in enumerate(a.result["drivers"])}
    return sorted(out, key=lambda f: rank.get(f["name"], 999))


def split_check(d: pd.DataFrame, s: dict) -> None:
    """Problems in the setup are reported at once, before the long run starts."""
    split(d, s["target"], s["rare"], s.get("time"), s.get("leave", []))
