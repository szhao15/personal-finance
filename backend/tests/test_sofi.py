import os
from decimal import Decimal
from pathlib import Path

import pytest

from app import sofi, statements

FIXTURE = (Path(__file__).parent / "fixtures" / "sofi_savings.csv").read_text()


def by_merchant(rows):
    return {r.merchant: r for r in rows}


def test_detects_sofi_and_skips_pending_rows():
    bank, last4, rows = statements.parse(FIXTURE)
    assert (bank, last4) == ("SoFi", None)
    assert len(rows) == 8  # the pending transfer on 11-30 is left out
    assert rows[0].date.isoformat() == "2026-11-28"


def test_amounts_keep_their_sign():
    rows = by_merchant(statements.parse(FIXTURE)[2])
    assert rows["Interest earned"].amount == Decimal("31.22")
    assert rows["Withdrawal to Checking 0000"].amount == Decimal("-400.00")
    assert rows["SAMPLE COFFEE CO"].amount == Decimal("-4.50")


def test_transfers_between_accounts_are_marked():
    rows = by_merchant(statements.parse(FIXTURE)[2])
    for name in ["Withdrawal to Checking 0000", "Vault transfer", "Deposit from Checking", "FAKE BANK CREDIT CRD AUTOPAY"]:
        assert rows[name].is_transfer, name
    for name in ["Interest earned", "FAKE EMPLOYER INC Direct Deposit", "SAMPLE COFFEE CO"]:
        assert not rows[name].is_transfer, name
    assert all(r.bank_category is None for r in rows.values())


def test_identical_rows_get_distinct_keys_and_reimport_gives_same_keys():
    _, _, rows = statements.parse(FIXTURE)
    coffee = [r for r in rows if r.merchant == "SAMPLE COFFEE CO"]
    assert coffee[0].dedup_key != coffee[1].dedup_key
    assert [r.dedup_key for r in rows] == [r.dedup_key for r in statements.parse(FIXTURE)[2]]


def test_us_dates_lowercase_headers_and_extra_columns():
    text = "date,description,amount,status,Memo\n11/05/2026,Interest earned,1.25,Posted,x\n"
    bank, _, rows = statements.parse(text)
    assert bank == "SoFi"
    assert rows[0].date.isoformat() == "2026-11-05" and rows[0].amount == Decimal("1.25")


def test_without_status_or_type_columns():
    text = "Date,Description,Amount,Current balance\n2026-11-05,Transfer to Savings,-20.00,5.00\n"
    _, _, rows = statements.parse(text)
    assert rows[0].is_transfer and rows[0].amount == Decimal("-20.00")


def test_bad_date_reports_the_line():
    text = "Date,Description,Type,Amount,Current balance,Status\nNov 5,Interest earned,Interest,1.00,1.00,Posted\n"
    with pytest.raises(statements.ParseError, match="Line 2: invalid date"):
        statements.parse(text)


def test_card_formats_are_not_mistaken_for_sofi():
    assert not sofi.matches(["Date", "Description", "Debit", "Credit", "Category"])  # Citi
    assert not sofi.matches(["Transaction Date", "Post Date", "Description", "Category", "Type", "Amount"])  # Chase
    assert not sofi.matches(["Date", "Description", "Amount"])  # too generic to claim


@pytest.mark.parametrize(
    "kind, description, expected",
    [
        ("Transfer", "To Checking", True),
        ("Withdrawal", "Transfer to Savings", True),
        ("Deposit", "Deposit from Savings", True),
        ("Direct Deposit", "FAKE EMPLOYER PAYROLL", False),
        ("Deposit", "Direct Dep FAKE EMPLOYER", False),
        ("Interest", "Interest earned", False),
        ("Debit Card", "FAKE GROCER #101", False),
        ("Withdrawal", "Zelle payment to a friend", False),
    ],
)
def test_transfer_rule(kind, description, expected):
    assert sofi.is_transfer(kind, description) is expected


def test_account_type_is_validated():
    os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused@localhost/unused")  # engine never connects
    from pydantic import ValidationError

    from app.main import AccountIn

    assert AccountIn(name="SoFi Savings", type="savings").type == "savings"
    assert AccountIn(name="Card").type == "credit_card"
    with pytest.raises(ValidationError):
        AccountIn(name="Brokerage", type="brokerage")
