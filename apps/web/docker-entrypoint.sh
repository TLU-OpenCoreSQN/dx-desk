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

set -eu
# Validate the alphabet before interpolating public values into JavaScript JSON.
# Reject quotes, backslashes and control characters; never serialize the environment.
case "$KEYCLOAK_URL" in http://*|https://*) ;; *) echo "Invalid KEYCLOAK_URL" >&2; exit 1 ;; esac
case "$KEYCLOAK_URL" in *[!a-zA-Z0-9:/._?\&=%+-]*) echo "Invalid KEYCLOAK_URL" >&2; exit 1 ;; esac
for value in "$KEYCLOAK_REALM" "$KEYCLOAK_CLIENT_ID"; do
  case "$value" in ''|*[!a-zA-Z0-9._-]*) echo "Invalid OIDC realm/client" >&2; exit 1 ;; esac
done
printf 'window.__DXDESK_CONFIG__ = {"keycloakUrl":"%s","keycloakRealm":"%s","keycloakClientId":"%s"};\n' \
  "$KEYCLOAK_URL" "$KEYCLOAK_REALM" "$KEYCLOAK_CLIENT_ID" > "$DXDESK_RUNTIME_CONFIG_FILE"
