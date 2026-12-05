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

/** Public OIDC settings only. API keys and credentials never belong here. */
interface RuntimeConfig {
  keycloakUrl?: string;
  keycloakRealm?: string;
  keycloakClientId?: string;
}
declare global {
  interface Window { __DXDESK_CONFIG__?: RuntimeConfig }
}
export function oidcConfig(defaultClient: string) {
  const settings = typeof window === 'undefined' ? undefined : window.__DXDESK_CONFIG__;
  return {
    url: settings?.keycloakUrl || import.meta.env.VITE_KEYCLOAK_URL || 'http://localhost:8080',
    realm: settings?.keycloakRealm || import.meta.env.VITE_KEYCLOAK_REALM || 'dxdesk',
    clientId: settings?.keycloakClientId || import.meta.env.VITE_KEYCLOAK_CLIENT_ID || defaultClient,
  };
}
