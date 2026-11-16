#!/usr/bin/env bash
#
# SessionStart hook (declared in .claude/settings.json).
#
# Prepares a Claude Code CLOUD session (claude.ai/code) so that `pnpm test`,
# `pnpm lint` and `pnpm dev` work right away:
#   1. Node.js 24 (the cloud image only ships Node 20-22)
#   2. pnpm, at the exact version pinned in package.json ("packageManager")
#   3. PostgreSQL (pre-installed in the cloud image, but stopped) + user + databases
#   4. apps/api/.env copied from .env.example
#   5. pnpm install (skipped when nothing changed), migrations, seed
#
# On your own machine it does nothing: the first test below exits immediately.
# Every step can run again safely (it checks before acting), because the hook
# runs at every session start and resume.

[ "${CLAUDE_CODE_REMOTE:-}" = "true" ] || exit 0

set -uo pipefail
cd "${CLAUDE_PROJECT_DIR:?}" || exit 0

# Whatever this script prints on stdout is shown to Claude, so details go to a
# log file and only a one-line summary goes to stdout (kept on file descriptor 3).
LOG=/tmp/cloud-session-start.log
exec 3>&1 >>"$LOG" 2>&1
echo "=== $(date -Is) session start"

fail() {
  echo "Cloud setup FAILED at step \"$1\". Read $LOG, fix the cause, then re-run: bash scripts/cloud/session-start.sh" >&3
  exit 0 # never block the session: Claude can still read the log and repair
}

# Makes a PATH change visible to the commands Claude runs later in the session.
persist_path() {
  export PATH="$1:$PATH"
  if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
    echo "export PATH=\"$1:\$PATH\"" >>"$CLAUDE_ENV_FILE"
  fi
}

# --- 1. Node.js 24 --------------------------------------------------------------
NODE_DIR="$HOME/.local/node24"
if ! node --version 2>/dev/null | grep -q '^v24\.'; then
  if [ ! -x "$NODE_DIR/bin/node" ]; then
    echo "--- installing Node.js 24"
    base=https://nodejs.org/dist/latest-v24.x
    sums=$(curl -fsSL "$base/SHASUMS256.txt") || fail "download Node.js checksums"
    file=$(awk '/linux-x64\.tar\.xz$/ { print $2 }' <<<"$sums")
    [ -n "$file" ] || fail "find the Node.js 24 archive"
    tmp=$(mktemp -d)
    curl -fsSL "$base/$file" -o "$tmp/$file" || fail "download Node.js"
    # Check the archive is exactly the one nodejs.org published.
    (cd "$tmp" && grep " $file\$" <<<"$sums" | sha256sum --check --status) || fail "verify Node.js checksum"
    mkdir -p "$NODE_DIR" && tar -xJf "$tmp/$file" -C "$NODE_DIR" --strip-components=1 || fail "unpack Node.js"
    rm -rf "$tmp"
  fi
  persist_path "$NODE_DIR/bin"
fi

# --- 2. pnpm, pinned version ----------------------------------------------------
PNPM_VERSION=$(sed -n 's/.*"packageManager": *"pnpm@\([^"]*\)".*/\1/p' package.json)
[ -n "$PNPM_VERSION" ] || fail "read packageManager from package.json"
if [ "$(pnpm --version 2>/dev/null)" != "$PNPM_VERSION" ]; then
  echo "--- installing pnpm $PNPM_VERSION"
  # Installed next to our Node 24, so it comes first in PATH.
  npm install --global --prefix "$NODE_DIR" "pnpm@$PNPM_VERSION" || fail "install pnpm"
  case ":$PATH:" in *":$NODE_DIR/bin:"*) ;; *) persist_path "$NODE_DIR/bin" ;; esac
fi

# --- 3. PostgreSQL --------------------------------------------------------------
# Locally we use the postgres container of docker-compose.yml. In the cloud the
# pre-installed PostgreSQL is faster to start (no image to download). Same user,
# password and database names, so .env.example works unchanged.
if ! pg_isready -q -h localhost; then
  echo "--- starting PostgreSQL"
  service postgresql start || fail "start PostgreSQL"
  for _ in $(seq 1 30); do pg_isready -q -h localhost && break; sleep 1; done
  pg_isready -q -h localhost || fail "wait for PostgreSQL"
fi

if [ "$(id -u)" -eq 0 ]; then
  as_postgres() { runuser -u postgres -- "$@"; }
else
  as_postgres() { sudo -u postgres "$@"; }
fi
psql_admin() { as_postgres psql -v ON_ERROR_STOP=1 -tAc "$1"; }

# CREATEDB: `prisma migrate dev` needs to create a temporary "shadow" database.
if [ "$(psql_admin "SELECT 1 FROM pg_roles WHERE rolname = 'alternance'")" != "1" ]; then
  psql_admin "CREATE ROLE alternance LOGIN CREATEDB PASSWORD 'alternance'" || fail "create database user"
fi
for db in alternance alternance_test; do
  if [ "$(psql_admin "SELECT 1 FROM pg_database WHERE datname = '$db'")" != "1" ]; then
    psql_admin "CREATE DATABASE $db OWNER alternance" || fail "create database $db"
  fi
done

# --- 4. Environment file --------------------------------------------------------
[ -f apps/api/.env ] || cp apps/api/.env.example apps/api/.env || fail "create apps/api/.env"

# --- 5. Dependencies, migrations, seed ------------------------------------------
# Skip `pnpm install` when none of the files that drive it changed.
hashes=node_modules/.cloud-install.sha256
inputs=(scripts/cloud/session-start.sh package.json pnpm-lock.yaml pnpm-workspace.yaml apps/*/package.json apps/api/prisma/schema.prisma)
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  echo "--- pnpm install"
  rm -f "$hashes"
  pnpm install --frozen-lockfile || fail "pnpm install"
  sha256sum "${inputs[@]}" >"$hashes"
fi

echo "--- migrations + seed"
pnpm --filter api exec prisma migrate deploy || fail "apply migrations"
pnpm db:seed || fail "seed"

echo "Cloud session ready: Node $(node --version), pnpm $(pnpm --version), PostgreSQL running, database migrated and seeded. Use pnpm test / pnpm lint / pnpm dev. Setup log: $LOG" >&3
exit 0
