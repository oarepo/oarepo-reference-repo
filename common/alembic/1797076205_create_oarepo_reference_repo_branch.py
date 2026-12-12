# SPDX-FileCopyrightText: 2016-2018 CERN.
# SPDX-License-Identifier: MIT

"""Create oarepo_reference_repo branch."""

from alembic import op
import sqlalchemy as sa
import sqlalchemy_utils
import invenio_db.shared


# revision identifiers, used by Alembic.
revision = '1797076205'
down_revision = None
branch_labels = ('oarepo_reference_repo',)
depends_on = None


def upgrade():
    """Upgrade database."""
    pass


def downgrade():
    """Downgrade database."""
    pass
