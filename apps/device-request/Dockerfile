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

# Stage 1: build SPA (Vite, base /thiet-bi/)
FROM node:22.22.0-alpine AS builder

WORKDIR /app

ARG VITE_KEYCLOAK_URL=http://localhost:8080
ARG VITE_KEYCLOAK_REALM=dxdesk
ARG VITE_KEYCLOAK_CLIENT_ID=dxdesk-device

ENV VITE_KEYCLOAK_URL=$VITE_KEYCLOAK_URL
ENV VITE_KEYCLOAK_REALM=$VITE_KEYCLOAK_REALM
ENV VITE_KEYCLOAK_CLIENT_ID=$VITE_KEYCLOAK_CLIENT_ID

COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: phục vụ bằng Nginx phía sau APISIX
FROM nginx:1.28.0-alpine AS runner

RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html/thiet-bi

ARG VITE_KEYCLOAK_URL=http://localhost:8080
ARG VITE_KEYCLOAK_REALM=dxdesk
ARG VITE_KEYCLOAK_CLIENT_ID=dxdesk-device
ENV KEYCLOAK_URL=$VITE_KEYCLOAK_URL KEYCLOAK_REALM=$VITE_KEYCLOAK_REALM KEYCLOAK_CLIENT_ID=$VITE_KEYCLOAK_CLIENT_ID
ENV DXDESK_RUNTIME_CONFIG_FILE=/usr/share/nginx/html/thiet-bi/runtime-config.js
COPY --chmod=755 docker-entrypoint.sh /docker-entrypoint.d/40-dxdesk-runtime.sh
COPY LICENSE /usr/share/nginx/html/thiet-bi/LICENSE

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://localhost:80/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
