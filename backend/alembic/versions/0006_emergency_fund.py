"""add emergency_fund: the user's months, monthly needs override and amount saved

Revision ID: 0006
Revises: 0005
"""
from alembic import op
import sqlalchemy as sa

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "emergency_fund",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("months", sa.Integer, nullable=False),
        sa.Column("monthly_needs", sa.Numeric(12, 2), nullable=True),
        sa.Column("saved", sa.Numeric(12, 2), nullable=True),
        sa.Column("saved_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_table("emergency_fund")
