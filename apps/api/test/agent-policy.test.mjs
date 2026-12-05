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

import test from 'node:test';
import assert from 'node:assert/strict';
import {AGENT_MODES,agentMode,mayAuto} from '../dist/agent-policy.js';
import {agentModes,mayAuto as serverMayAuto} from '../../assistant/permissions.mjs';
import {personalWriteTools as apiPersonalWrites} from '../dist/agent-tools.js';
import {personalWriteTools as serverPersonalWrites} from '../../assistant/permissions.mjs';
test('API and assistant agree on automatic execution boundaries for every mode and tool',()=>{
  assert.deepEqual([...AGENT_MODES],agentModes);
  assert.deepEqual([...apiPersonalWrites],serverPersonalWrites);
  for(const mode of [...AGENT_MODES,'invalid'])for(const tool of ['create_ticket','create_device_request','create_task','claim_ticket','reply_ticket','transition_ticket','assign_ticket','transition_device_request','unknown'])
    assert.equal(mayAuto(mode,tool),serverMayAuto(mode,tool));
  assert.ok(mayAuto('assist','reply_ticket'));
  assert.ok(!mayAuto('assist','transition_ticket'));
  assert.ok(!mayAuto('confirm','reply_ticket'));
});
test('Employee personal creation mode does not grant staff-only assist mode',()=>{
  const claims={realm_access:{roles:['Employee']}};
  assert.equal(agentMode('confirm',claims),'confirm');
  assert.equal(agentMode('autonomous',claims),'autonomous');
  assert.throws(()=>agentMode('assist',claims),/chỉ dành/);
  for(const mode of ['',null,'root'])assert.throws(()=>agentMode(mode,claims));
});
