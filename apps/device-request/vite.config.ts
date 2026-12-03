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

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Ứng dụng 2 chạy cùng origin với DX-Desk, dưới đường dẫn /thiet-bi/ của APISIX.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: '/thiet-bi/',
    plugins: [react()],
    server: {
      port: 5174,
      host: true,
      proxy: Object.fromEntries(['/rest', '/api'].map(path =>
        [path, { target: env.VITE_PROXY_TARGET || 'http://localhost:9080', changeOrigin: true }])),
    },
  };
});
