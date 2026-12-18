"""remove password authentication fields

Revision ID: f50c4cd029f1
Revises: ef62354cd91a
Create Date: 2026-12-18

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "f50c4cd029f1"
down_revision: Union[str, Sequence[str], None] = "ef62354cd91a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_column("users", "hashed_password")
    op.drop_column("users", "is_admin")


def downgrade() -> None:
    op.add_column(
        "users",
        sa.Column("is_admin", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "users",
        sa.Column("hashed_password", sa.String(length=255), nullable=False, server_default="!"),
    )
    op.alter_column("users", "is_admin", server_default=None)
    op.alter_column("users", "hashed_password", server_default=None)
