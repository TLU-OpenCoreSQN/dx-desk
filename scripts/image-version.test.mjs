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
import { imageVersion, imageNamespace } from './image-version.mjs';
test('version tags are canonical SemVer and safe as container tags', () => {
  for (const [input, expected] of [['v1.2.3','1.2.3'], ['0.5.0','0.5.0'], ['1.0.0-rc.1','1.0.0-rc.1']]) assert.equal(imageVersion(input), expected);
  for (const invalid of ['', 'latest', '1.2', '01.2.3', '1.2.3-01', '1.2.3+meta', '1.2.3;echo nope', '1.2.3\n', '../main']) assert.throws(() => imageVersion(invalid));
  assert.equal(imageNamespace('TLU-OpenCoreSQN/dx-desk'), 'tlu-opencoresqn');
  assert.throws(() => imageNamespace('owner/repo/extra'));
});
