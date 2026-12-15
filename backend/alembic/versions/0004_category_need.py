"""add categories.is_need and mark the default needs

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

# Frozen copy of app.needs.DEFAULT_NEED_NAMES at the time of this migration, so later changes
# to the defaults don't change what this migration did.
DEFAULT_NEED_NAMES = (
    "home", "housing", "rent", "mortgage",
    "groceries",
    "bills & utilities", "utilities",
    "gas", "transportation", "auto", "automotive",
    "health & wellness", "health", "insurance",
)


def upgrade() -> None:
    op.add_column(
        "categories",
        sa.Column("is_need", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    categories = sa.table("categories", sa.column("name", sa.String), sa.column("is_need", sa.Boolean))
    op.execute(
        categories.update()
        .where(sa.func.lower(sa.func.trim(categories.c.name)).in_(DEFAULT_NEED_NAMES))
        .values(is_need=True)
    )


def downgrade() -> None:
    op.drop_column("categories", "is_need")
