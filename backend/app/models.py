import datetime as dt
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, UniqueConstraint, false, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str]
    institution: Mapped[str]
    type: Mapped[str]
    last4: Mapped[str | None] = mapped_column(String(4))


class Category(Base):
    __tablename__ = "categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    # Set for a subcategory (e.g. Movies -> Entertainment). One level only: a parent has no parent.
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    # Spending here is a need (e.g. rent, groceries). A subcategory is also a need if its parent is.
    is_need: Mapped[bool] = mapped_column(default=False, server_default=false())


class Rule(Base):
    __tablename__ = "rules"
    id: Mapped[int] = mapped_column(primary_key=True)
    match_text: Mapped[str]
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))


class Import(Base):
    """One row per uploaded file. Deleting it undoes the import (transactions cascade)."""

    __tablename__ = "imports"
    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"))
    filename: Mapped[str]
    file_sha256: Mapped[str] = mapped_column(String(64))
    row_count: Mapped[int]
    imported_at: Mapped[dt.datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (UniqueConstraint("account_id", "dedup_key"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"))
    import_id: Mapped[int] = mapped_column(ForeignKey("imports.id", ondelete="CASCADE"))
    date: Mapped[dt.date]
    description_raw: Mapped[str]
    merchant: Mapped[str]
    merchant_key: Mapped[str] = mapped_column(index=True)  # cleaned merchant name, for learning categories
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # negative = money out
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    is_transfer: Mapped[bool]
    dedup_key: Mapped[str] = mapped_column(String(64))


class RecurringSetting(Base):
    """The user's say on whether a charge repeats, over what the app detects. It covers the
    merchant's charges of about this amount, including future ones."""

    __tablename__ = "recurring_settings"
    __table_args__ = (UniqueConstraint("merchant_key", "amount"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    merchant_key: Mapped[str]
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))  # typical charge, positive
    interval: Mapped[str | None]  # weekly, monthly, quarterly or yearly; None = not recurring


class EmergencyFund(Base):
    """The user's emergency fund settings: a single row, id 1, created on first save."""

    __tablename__ = "emergency_fund"
    id: Mapped[int] = mapped_column(primary_key=True)
    months: Mapped[int]  # how many months of needs to cover
    monthly_needs: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))  # None = use average spending on needs
    saved: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))  # typed by the user; None = not entered yet
    saved_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))  # when `saved` last changed
