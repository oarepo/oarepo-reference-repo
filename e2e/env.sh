# Repository-specific commands and settings of the e2e setup (see the invenio-e2e
# template's env.sh). Sourced from the repository root.

export SSL_CERT=docker/development.crt SSL_KEY=docker/development.key

e2e_install() { ./run.sh install; }

# services, app_data fixtures, then the roles the workflows of invenio.cfg require
e2e_setup() { ./run.sh services setup -N && e2e/scripts/grant-roles.sh; }
