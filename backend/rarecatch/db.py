"""Tables and database session."""

from __future__ import annotations

import datetime as dt
from collections.abc import Iterator

from sqlalchemy import JSON, ForeignKey, Index, String, create_engine, event
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    Session,
    deferred,
    mapped_column,
    sessionmaker,
)

from .config import STORAGE


def now() -> dt.datetime:
    return dt.datetime.now(dt.UTC).replace(tzinfo=None)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(80), default="")
    password: Mapped[str | None] = mapped_column(String(300))
    avatar: Mapped[str | None] = mapped_column(String)
    key_hash: Mapped[str | None] = mapped_column(String(64), index=True)
    key_end: Mapped[str | None] = mapped_column(String(4))
    is_guest: Mapped[bool] = mapped_column(default=False)
    created: Mapped[dt.datetime] = mapped_column(default=now)


class Login(Base):
    __tablename__ = "logins"
    token: Mapped[str] = mapped_column(String(64), primary_key=True)  # SHA-256 of the cookie, never the cookie itself
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires: Mapped[dt.datetime]


class Dataset(Base):
    __tablename__ = "datasets"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    rows: Mapped[int]
    info: Mapped[dict] = mapped_column(JSON)
    created: Mapped[dt.datetime] = mapped_column(default=now)


class Project(Base):
    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    dataset_id: Mapped[str] = mapped_column(ForeignKey("datasets.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(10), default="running")  # running, done, failed
    progress: Mapped[int] = mapped_column(default=0)
    step: Mapped[str] = mapped_column(String(300), default="Waiting to start")
    setup: Mapped[dict] = mapped_column(JSON)
    summary: Mapped[dict | None] = mapped_column(JSON)
    result: Mapped[dict | None] = deferred(mapped_column(JSON))
    policy: Mapped[dict | None] = mapped_column(JSON)  # miss, check, most, threshold
    example_at: Mapped[int] = mapped_column(default=0)
    created: Mapped[dt.datetime] = mapped_column(default=now)


class Batch(Base):
    """One delivery of new cases."""

    __tablename__ = "batches"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    source: Mapped[str] = mapped_column(String(10))  # file, example, form, api
    name: Mapped[str] = mapped_column(String(200))
    rows: Mapped[int]
    flagged: Mapped[int]
    threshold: Mapped[float]
    created: Mapped[dt.datetime] = mapped_column(default=now)


class Case(Base):
    """A flagged case that a person should check."""

    __tablename__ = "cases"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="CASCADE"), index=True)
    row: Mapped[int]  # row in the delivery, from 1
    values: Mapped[dict] = mapped_column(JSON)
    chance: Mapped[float]
    reasons: Mapped[list] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(String(8), default="waiting")  # waiting, caught, false
    truth: Mapped[bool | None]  # known for example cases only, shown after the decision
    note: Mapped[str] = mapped_column(String(500), default="")
    decided: Mapped[dt.datetime | None]
    created: Mapped[dt.datetime] = mapped_column(default=now)
    __table_args__ = (Index("ix_cases_queue", "project_id", "status", "chance"),)


STORAGE.mkdir(parents=True, exist_ok=True)
engine = create_engine(f"sqlite:///{STORAGE / 'rarecatch.db'}", connect_args={"check_same_thread": False, "timeout": 30})


@event.listens_for(engine, "connect")
def _pragmas(conn, _) -> None:
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute("PRAGMA journal_mode=WAL")


SessionLocal = sessionmaker(engine, expire_on_commit=False)
Base.metadata.create_all(engine)


def get_db() -> Iterator[Session]:
    with SessionLocal() as s:
        yield s
