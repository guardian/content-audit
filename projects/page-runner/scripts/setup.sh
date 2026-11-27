#! /bin/bash

set -e

cd "$(dirname "$0")/.."

echo "[Setup]: running containers"

docker compose up -d --wait

echo "[Setup]: writing env files"

# Add the connection string to the .env file read by Prisma for local development
LOCAL_TEST_HOSTNAME=localhost
LOCAL_DOCKER_HOSTNAME=host.docker.internal

write_env() {
    echo "DATABASE_URL=postgresql://contentaudit:contentaudit@$1:55432/contentaudit?schema=public" > "$2"
}

write_env "$LOCAL_TEST_HOSTNAME" .env
write_env "$LOCAL_DOCKER_HOSTNAME" .env-docker

echo "[Setup]: installing dependencies"

npm ci

echo "[Setup]: migrating DB"

npm run migrate

echo "[Setup]: complete"