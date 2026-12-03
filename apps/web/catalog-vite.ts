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

import type { Connect, Plugin } from 'vite';
import { sampleCatalog, sampleCollections, sampleResources } from './catalog-fixtures';

/**
 * Dev/preview: /ld/* đi tới API thật qua gateway (W5-04) khi stack đang chạy; chỉ khi
 * không kết nối được gateway mới phục vụ mẫu tĩnh kèm header X-DXDesk-Catalog: sample.
 */
export function catalogFallback(gateway?: string): Plugin {
  const files = new Map(Object.entries({ '/ld/catalog': sampleCatalog, ...sampleCollections, ...sampleResources })
    .map(([path, json]) => [path, JSON.stringify(json, null, 2) + '\n']));
  function sample(path: string, method: string, response: Parameters<Connect.NextHandleFunction>[1]) {
    const json = files.get(path);
    if (!['GET', 'HEAD'].includes(method)) {
      response.setHeader('Allow', 'GET, HEAD');
      response.statusCode = 405;
    } else if (json === undefined) response.statusCode = 404;
    else {
      response.setHeader('Content-Type', 'application/ld+json; charset=utf-8');
      response.setHeader('X-DXDesk-Catalog', 'sample');
    }
    response.end(method === 'GET' && response.statusCode === 200 ? json : undefined);
  }
  const middleware: Connect.NextHandleFunction = (request, response, next) => {
    const path = request.url?.split('?')[0];
    if (!path?.startsWith('/ld/')) return next();
    const method = request.method ?? '';
    if (!gateway || !['GET', 'HEAD'].includes(method)) return sample(path, method, response);
    void fetch(new URL(path, gateway), {
      method, headers: { Accept: 'application/ld+json' }, signal: AbortSignal.timeout(1500),
    }).then(async upstream => {
      if (upstream.status >= 500) {
        await upstream.body?.cancel();
        return sample(path, method, response);
      }
      const body = method === 'GET' ? Buffer.from(await upstream.arrayBuffer()) : undefined;
      response.statusCode = upstream.status;
      // Stack cũ chưa có route W5-04 thì nginx trả mẫu: giữ nguyên header đánh dấu mẫu.
      for (const name of ['Content-Type', 'X-DXDesk-Catalog']) {
        const value = upstream.headers.get(name);
        if (value) response.setHeader(name, value);
      }
      response.end(body);
    }).catch(() => sample(path, method, response));
  };
  return {
    name: 'dxdesk-catalog-sample',
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
    generateBundle() {
      for (const [path, source] of files) this.emitFile({ type: 'asset', fileName: path.slice(1) + '.json', source });
    },
  };
}
