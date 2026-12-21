"""add recurring_settings: charges the user marked as recurring or not

Revision ID: 0005
Revises: 0004
"""
from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "recurring_settings",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("merchant_key", sa.String, nullable=False),
        sa.Column("amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("interval", sa.String, nullable=True),
        sa.UniqueConstraint("merchant_key", "amount"),
    )


def downgrade() -> None:
    op.drop_table("recurring_settings")
