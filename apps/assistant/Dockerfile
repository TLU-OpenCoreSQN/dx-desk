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

FROM node:22.22.0-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --chown=node:node apps/assistant/*.mjs ./
COPY --chown=node:node LICENSE ./
COPY --chown=node:node config/doanh-nghiep/assistant.json /config/doanh-nghiep/assistant.json
USER node
EXPOSE 3000
CMD ["node", "start.mjs"]
