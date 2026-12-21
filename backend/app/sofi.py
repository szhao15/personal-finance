"""SoFi Checking & Savings CSV.

UNVERIFIED FORMAT: built from the layout commonly documented for SoFi bank exports, not from a real file:

    Date,Description,Type,Amount,Current balance,Status
    2026-11-30,Interest earned,Interest,4.12,10254.12,Posted

- Amounts are already signed: negative = money out, positive = money in.
- Dates are ISO (YYYY-MM-DD); MM/DD/YYYY is accepted too.
- Only Date, Description and Amount are required. Column names are matched case-insensitively
  and unknown extra columns are ignored. Rows whose Status is "Pending" are skipped: they can
  still change or disappear, and the posted version arrives in a later export.
- There is no category column, and the export does not name the account number.

Transfers: until transfer detection works across accounts (FIN-2), a row is marked as a transfer
only when it clearly moves money between the user's own accounts, so savings activity does not
show up as spending or income:
- the Type or Description says "transfer" (e.g. "Transfer to Checking", "Vault transfer"),
- the Description says deposit from / withdrawal to (or from) an account, or names the other
  account ("from Savings", "to Checking"),
- or it pays a credit card (the card's statement already marks the same payment as a transfer).
"Direct Deposit" (a paycheck) is income, not a transfer, and interest stays a normal positive row.
"""

import csv
import datetime as dt
import re

from .statements import ParseError, Row, clean, merchant_key, parse_amount, parse_date, records

DATE_FORMATS = ("%Y-%m-%d", "%m/%d/%Y")

TRANSFER = re.compile(
    r"\bTRANSFERS?\b"
    r"|\b(DEPOSIT|WITHDRAWAL)\s+(FROM|TO)\b"
    r"|\b(FROM|TO)\s+(CHECKING|SAVINGS|VAULT)\b",
    re.IGNORECASE,
)
CARD_PAYMENT = re.compile(r"\b(CREDIT\s*CA?RD|CRD|CARD)\b.*\b(PAYMENT|AUTOPAY|AUTO\s*PMT|EPAY|PMT)\b", re.IGNORECASE)
DIRECT_DEPOSIT = re.compile(r"\bDIRECT\s+DEP(OSIT)?\b", re.IGNORECASE)


def _columns(header: list[str]) -> dict[str, str]:
    """lower-case name -> the name as written in the file."""
    return {h.strip().lower(): h.strip() for h in header}


def matches(header: list[str]) -> bool:
    cols = _columns(header)
    return (
        {"date", "description", "amount"} <= cols.keys()
        and bool({"current balance", "balance", "status", "type"} & cols.keys())
    )


def is_transfer(kind: str, description: str) -> bool:
    text = f"{kind} {description}"
    if DIRECT_DEPOSIT.search(text):
        return False
    return bool(TRANSFER.search(text) or CARD_PAYMENT.search(description))


def _date(text: str | None, line_no: int) -> dt.date:
    for fmt in DATE_FORMATS[:-1]:
        try:
            return dt.datetime.strptime((text or "").strip(), fmt).date()
        except ValueError:
            pass
    return parse_date(text, DATE_FORMATS[-1], line_no)


def parse(preamble: str, reader: csv.DictReader, first_line_no: int) -> tuple[str | None, list[Row]]:
    cols = _columns(reader.fieldnames or [])
    missing = [c for c in ("Date", "Description", "Amount") if c.lower() not in cols]
    if missing:
        raise ParseError(f"Missing columns: {', '.join(missing)}")
    date_col, desc_col, amount_col = cols["date"], cols["description"], cols["amount"]
    type_col, status_col = cols.get("type"), cols.get("status")

    rows = []
    for line_no, rec in records(reader, first_line_no):
        if status_col and clean(rec.get(status_col)).lower() == "pending":
            continue
        merchant = clean(rec[desc_col])
        if not merchant:
            raise ParseError(f"Line {line_no}: missing description")
        kind = clean(rec.get(type_col)) if type_col else ""
        rows.append(
            Row(
                date=_date(rec[date_col], line_no),
                description_raw=rec[desc_col],
                merchant=merchant,
                merchant_key=merchant_key(merchant),
                amount=parse_amount(rec[amount_col], line_no, required=True),
                bank_category=None,
                is_transfer=is_transfer(kind, merchant),
            )
        )
    return None, rows
