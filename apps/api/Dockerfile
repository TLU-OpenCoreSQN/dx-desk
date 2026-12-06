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

FROM node:22.22.0-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
COPY legal ./legal
RUN npm run build && npm prune --omit=dev
FROM node:22.22.0-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app/package*.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
# Adobe requires this permission notice to accompany the bundled Core14 AFM data.
COPY --chown=node:node legal/adobe-core14-AFM.txt ./node_modules/pdfkit/js/data/ADOBE-AFM-LICENSE.txt
COPY --from=build --chown=node:node /app/dist ./dist
# W5-03: phông Noto Sans (OFL-1.1) nhúng vào biên bản PDF, kèm giấy phép.
COPY --chown=node:node assets ./assets
COPY --chown=node:node LICENSE ./LICENSE
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
