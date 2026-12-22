import os

import pytest
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused")  # app.main builds an engine; nothing connects

from app.main import EmergencyFundIn, get_emergency_fund, set_emergency_fund  # noqa: E402
from app.models import EmergencyFund  # noqa: E402

pytestmark = pytest.mark.filterwarnings("ignore:Dialect sqlite")  # sqlite has no exact decimals; Postgres does


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    EmergencyFund.__table__.create(engine)
    with Session(engine) as session:
        yield session


def save(db, months=6, monthly_needs=None, saved=None):
    set_emergency_fund(EmergencyFundIn(months=months, monthly_needs=monthly_needs, saved=saved), db)
    return get_emergency_fund(db)


def test_defaults_before_anything_is_saved(db):
    assert get_emergency_fund(db) == {"months": 6, "monthly_needs": None, "saved": None, "saved_at": None}


def test_saves_and_replaces_one_row(db):
    save(db, months=4, monthly_needs="2500.50", saved="1000.25")
    fund = save(db, months=9, saved="1000.25")
    assert (fund["months"], fund["monthly_needs"], fund["saved"]) == (9, None, "1000.25")
    assert db.query(EmergencyFund).count() == 1


def test_saved_date_moves_only_when_the_amount_changes(db):
    first = save(db, months=3, saved="100.00")["saved_at"]
    assert first is not None
    assert save(db, months=9, saved="100")["saved_at"] == first
    assert save(db, months=9, saved="200.00")["saved_at"] != first
    assert save(db, months=9)["saved_at"] is None


def test_zero_saved_is_not_the_same_as_not_entered(db):
    fund = save(db, saved="0")
    assert fund["saved"] == "0.00" and fund["saved_at"] is not None


@pytest.mark.parametrize(
    "bad",
    [
        {"months": 0},
        {"months": 121},
        {"months": 4.5},
        {"months": None},
        {"monthly_needs": "0"},
        {"monthly_needs": "-1"},
        {"saved": "-0.01"},
        {"saved": "1.001"},
        {"saved": "10000000000"},
    ],
)
def test_rejects_bad_values(bad):
    with pytest.raises(ValidationError):
        EmergencyFundIn(**{"months": 6, "monthly_needs": None, "saved": None, **bad})
