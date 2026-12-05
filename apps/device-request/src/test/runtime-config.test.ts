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

import { afterEach, expect, it, vi } from 'vitest';
import { oidcConfig } from '../runtime-config';
afterEach(() => { delete window.__DXDESK_CONFIG__; vi.unstubAllEnvs(); });
it('uses deployment OIDC settings instead of the build host, and excludes unrelated fields', () => {
  vi.stubEnv('VITE_KEYCLOAK_URL', 'http://build-host:8080');
  window.__DXDESK_CONFIG__ = { keycloakUrl:'https://identity.example.test', keycloakRealm:'tenant', keycloakClientId:'public-client' };
  expect(oidcConfig('fallback')).toEqual({url:'https://identity.example.test',realm:'tenant',clientId:'public-client'});
});
it('keeps source development and build-time configuration working without a runtime file', () => {
  vi.stubEnv('VITE_KEYCLOAK_URL', 'http://localhost:28080');
  vi.stubEnv('VITE_KEYCLOAK_REALM', 'dxdesk');
  vi.stubEnv('VITE_KEYCLOAK_CLIENT_ID', '');
  expect(oidcConfig('fallback')).toEqual({url:'http://localhost:28080',realm:'dxdesk',clientId:'fallback'});
});
