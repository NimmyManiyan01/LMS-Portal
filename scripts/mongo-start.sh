#!/bin/bash
set -euo pipefail
umask 077
cd /data/db
for file in .rs-key .bootstrap-password; do
  if [[ ! -s "$file" ]]; then
    head -c 384 /dev/urandom | base64 -w0 > "$file.tmp"
    mv "$file.tmp" "$file"
  fi
  chmod 400 "$file"
  chown mongodb:mongodb "$file"
done
# The official entrypoint creates the administrator only on first boot.
export MONGO_INITDB_ROOT_USERNAME=lmsBootstrap
export MONGO_INITDB_ROOT_PASSWORD_FILE=/data/db/.bootstrap-password
exec /usr/local/bin/docker-entrypoint.sh mongod --replSet rs0 --auth --keyFile /data/db/.rs-key --bind_ip_all
