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

/** Accept SemVer tags (with optional v); never pass arbitrary input to Docker or a shell. */
export function imageVersion(value) {
  const version = String(value ?? '').replace(/^v/, '');
  if (version.length > 128 || /\s/.test(version)) throw new Error('Invalid container version length or whitespace');
  const number = '(?:0|[1-9][0-9]*)';
  const identifier = '(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)';
  if (!new RegExp('^' + number + '\\.' + number + '\\.' + number + '(?:-' + identifier + '(?:\\.' + identifier + ')*)?$').test(version)) {
    throw new Error('Expected a SemVer image version, e.g. 0.5.1 or 0.5.1-rc.1 (no build metadata).');
  }
  return version;
}
export function imageNamespace(repository) {
  const parts = String(repository).toLowerCase().split('/');
  if (parts.length !== 2 || parts.some(part => !/^[a-z0-9][a-z0-9._-]*$/.test(part))) throw new Error('Invalid repository');
  return parts[0];
}
