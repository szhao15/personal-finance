import os

import pytest
from pydantic import ValidationError

os.environ.setdefault("DATABASE_URL", "postgresql+psycopg://unused")  # app.main builds an engine; nothing connects

from app.main import RecurringIn  # noqa: E402


def test_accepts_an_interval_or_not_recurring():
    assert str(RecurringIn(merchant_key="GYM", amount="45.00", interval="monthly").amount) == "45.00"
    assert RecurringIn(merchant_key="GYM", amount="45.00", interval=None).interval is None


@pytest.mark.parametrize(
    "bad",
    [
        {"interval": "daily"},
        {"amount": "0"},
        {"amount": "-45.00"},
        {"amount": "45.001"},
        {"merchant_key": ""},
    ],
)
def test_rejects_bad_values(bad):
    with pytest.raises(ValidationError):
        RecurringIn(**{"merchant_key": "GYM", "amount": "45.00", "interval": "monthly", **bad})


def test_interval_must_be_stated():
    with pytest.raises(ValidationError):
        RecurringIn(merchant_key="GYM", amount="45.00")
