// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Copyright 2026 TLU-OpenCoreSQN (https://github.com/TLU-OpenCoreSQN/dx-desk)
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import { spawnSync } from 'node:child_process';
import { validateWorkflowDirectory } from './validate-workflows.mjs';

const workflows = await validateWorkflowDirectory('/import/workflows');
for (const { workflow } of workflows) {
  if (workflow.id !== 'dxdeskHello001' && process.env.DXDESK_AUTOMATION_ENABLED !== 'true') continue;
  const result = spawnSync('n8n', ['publish:workflow', '--id=' + workflow.id], { stdio: 'inherit' });
  if (result.error || result.status !== 0) throw new Error('Workflow publication failed: ' + workflow.id);
}
