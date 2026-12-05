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

import { execFileSync } from 'node:child_process';
import { imageNamespace, imageVersion } from './image-version.mjs';

/** Run inside actions/github-script, with read-only Actions/contents permissions. */
export async function imagePublishGate({ github, context, core }, {
  git = execFileSync, now = Date.now, pause = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  const version = imageVersion(context.eventName === 'workflow_dispatch' ? process.env.IMAGE_VERSION : context.ref.replace('refs/tags/', ''));
  const sha = git('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (!/^[0-9a-f]{40}$/.test(sha) || sha !== context.sha) throw new Error('Checkout SHA differs from workflow SHA');
  git('git', ['fetch', 'origin', 'main'], { stdio: 'pipe' });
  git('git', ['merge-base', '--is-ancestor', sha, 'origin/main'], { stdio: 'pipe' });
  const deadline = now() + 25 * 60 * 1000;
  let passed = false;
  while (now() < deadline) {
    const response = await github.rest.actions.listWorkflowRuns({
      ...context.repo, workflow_id: 'ci.yml', head_sha: sha, event: 'push', branch: 'main', per_page: 20,
    });
    const run = response.data.workflow_runs.filter(run => run.head_sha === sha).sort((a,b) => b.id-a.id)[0];
    if (run?.status === 'completed') {
      if (run.conclusion !== 'success') throw new Error('CI failed for image SHA: ' + run.html_url);
      passed = true;
      await core.summary.addLink('Exact-SHA CI', run.html_url).addRaw('\n').write();
      break;
    }
    core.info('Waiting for main CI on ' + sha);
    await pause(30000);
  }
  if (!passed) throw new Error('No successful main CI for this exact SHA. Publish again after CI finishes.');
  core.setOutput('version', version);
  core.setOutput('namespace', imageNamespace(context.payload.repository.full_name));
  core.setOutput('sha', sha);
}
