#!/usr/bin/env bash
set -Eeuo pipefail

REPO_DIR="/opt/bees/repository"
ENV_FILE="/opt/bees/.env"
LOCK_FILE="/opt/bees/.deploy.lock"
DEPLOY_STATE="/opt/bees/.deployed-revision"

test -f "$ENV_FILE" || { echo "Missing $ENV_FILE" >&2; exit 1; }
for key in API_KEY_FRONTEND API_KEY_WEBAPP API_KEY_ADMIN API_KEY_BOT; do
  grep -q "^${key}=." "$ENV_FILE" || { echo "Missing ${key} in $ENV_FILE (openssl rand -hex 32)" >&2; exit 1; }
done
exec 9>"$LOCK_FILE"
flock -n 9 || { echo "A deployment is already running"; exit 0; }

cd "$REPO_DIR"
git fetch --prune origin main
target="$(git rev-parse origin/main)"
current="$(git rev-parse HEAD)"

if [[ "$target" == "$current" ]] && [[ -f "$DEPLOY_STATE" ]] && grep -qxF "$target" "$DEPLOY_STATE"; then
  echo "Already deployed: $current"
  exit 0
fi

# This repository is a disposable deployment clone. Configuration and data live
# outside it, so resetting it never touches /opt/bees/.env or Docker volumes.
git reset --hard "$target"
docker compose --env-file "$ENV_FILE" up -d --build --remove-orphans

# API va uchala ilova javob berayotganini tekshirish.
healthy() {
  curl -fsS --max-time 5 http://127.0.0.1:4600/api/health >/dev/null &&
    curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4602/ &&
    curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4601/user &&
    curl -fsS --max-time 5 -o /dev/null -H 'Host: admin.bees.uz' http://127.0.0.1:4603/ &&
    curl -fsS --max-time 5 -o /dev/null http://127.0.0.1:4604/health
}

for _ in {1..36}; do
  if healthy; then
    printf '%s\n' "$target" > "$DEPLOY_STATE"
    echo "Deployed: $target"
    exit 0
  fi
  sleep 5
done

echo "Containers started but health check failed (api/frontend/webapp/admin/payments)" >&2
docker compose --env-file "$ENV_FILE" ps >&2
exit 1
