#!/usr/bin/env bash
# Gives the e2e test users what this repository's workflows (invenio.cfg) require:
#   - roles submitter (create drafts) and direct-publisher (publish without a request)
#     for all test users (*@example.com, *@demo.org);
#   - administration-access for the users that create communities (user-w*@example.com,
#     user@demo.org): communities' can_create is Administration().
# Run from the repository root after `./run.sh services setup`; safe to re-run.
set -euo pipefail

.venv/bin/python - <<'EOF'
from invenio_access.models import ActionUsers
from invenio_access.proxies import current_access
from invenio_accounts.models import User
from invenio_accounts.proxies import current_datastore
from invenio_app.factory import create_app
from invenio_db import db

ROLES = ["submitter", "direct-publisher"]

with create_app().app_context():
    for name in ROLES:
        if not current_datastore.find_role(name):
            current_datastore.create_role(id=name, name=name)
    action = current_access.actions["administration-access"]
    users = User.query.filter(
        User.email.like("%@example.com") | User.email.like("%@demo.org")
    ).all()
    admins = 0
    for user in users:
        for name in ROLES:
            current_datastore.add_role_to_user(user, name)
        if user.email.startswith("user") and not ActionUsers.query.filter_by(
            action=action.value, user_id=user.id
        ).first():
            db.session.add(ActionUsers.allow(action, user_id=user.id))
            admins += 1
    db.session.commit()
    print(f"{len(users)} users got roles {ROLES}; {admins} got administration-access")
EOF
