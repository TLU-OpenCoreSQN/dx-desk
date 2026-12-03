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
# Sinh các tệp cấu hình cần giá trị từ .env (không lưu bí mật vào kho mã):
#   - infra/seaweedfs/s3.json   danh tính S3 cho SeaweedFS
#   - infra/postgrest/jwks.json giá trị tạm; scripts/sync-jwks.sh thay bằng khóa thật của Keycloak
set -eu

ROOT="${1:-$(cd "$(dirname "$0")/.." && pwd)/}"
set -a
# shellcheck disable=SC1090,SC1091
. "${ROOT}.env"
set +a

cat > "${ROOT}infra/seaweedfs/s3.json" <<EOF
{
  "identities": [
    {
      "name": "dxdesk",
      "credentials": [
        { "accessKey": "${S3_ACCESS_KEY}", "secretKey": "${S3_SECRET_KEY}" }
      ],
      "actions": ["Admin", "Read", "Write", "List", "Tagging"]
    }
  ]
}
EOF

if [ ! -s "${ROOT}infra/postgrest/jwks.json" ]; then
  printf '{"keys":[]}\n' > "${ROOT}infra/postgrest/jwks.json"
fi
