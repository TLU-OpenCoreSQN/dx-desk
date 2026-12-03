#!/bin/sh
# SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
# SPDX-License-Identifier: Apache-2.0
#
# Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.
#
# PostgREST không tải khóa công khai từ URL, nên lấy JWKS của realm Keycloak về tệp,
# rồi khởi động lại PostgREST nếu khóa thay đổi (ví dụ sau `make reset`).
set -eu

ROOT="${1:-$(cd "$(dirname "$0")/.." && pwd)/}"
set -a
# shellcheck disable=SC1090,SC1091
. "${ROOT}.env"
set +a

URL="http://localhost:${KEYCLOAK_PORT}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/certs"
TARGET="${ROOT}infra/postgrest/jwks.json"
TMP="${TARGET}.new"

curl -sf "$URL" -o "$TMP" || { echo "Không lấy được JWKS từ $URL" >&2; rm -f "$TMP"; exit 1; }

if cmp -s "$TMP" "$TARGET"; then
  rm -f "$TMP"
else
  # Ghi đè nội dung (giữ nguyên inode) vì tệp được bind-mount vào container PostgREST.
  cat "$TMP" > "$TARGET"
  rm -f "$TMP"
  # A new installation has no PostgREST container yet. Recreate after sync in make up.
  # For a running stack restart only when the service is currently running.
  if [ -n "$(docker compose --env-file "${ROOT}.env" -f "${ROOT}infra/compose/docker-compose.yml" ps -q --status running postgrest)" ]; then
    docker compose --env-file "${ROOT}.env" -f "${ROOT}infra/compose/docker-compose.yml" restart postgrest
  fi
fi
