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

import { syncKnowledge, wikiKnowledge } from './knowledge.mjs';

const config = wikiKnowledge();
const interval = 60000;
let stopping = false;
let wake = null;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    stopping = true;
    wake?.();
  });
}
do {
  try {
    console.log('Wiki knowledge index', await syncKnowledge(config));
  } catch (error) {
    console.error('Wiki knowledge synchronization failed:', error.message);
    if (process.argv.includes('--once')) process.exit(1);
  }
  if (stopping || process.argv.includes('--once')) break;
  await new Promise(resolve => {
    const timer = setTimeout(() => { wake = null; resolve(); }, interval);
    wake = () => { clearTimeout(timer); wake = null; resolve(); };
  });
} while (!stopping);
