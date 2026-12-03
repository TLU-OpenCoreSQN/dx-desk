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

import { ApiClientError, requestResponse } from '../../services/api';

export type SuggestedPriority = 'low' | 'normal' | 'high';
export interface SuggestionValues { category_id: string; team_id: string; priority: SuggestedPriority; summary: string }
export interface AiSuggestion extends SuggestionValues { id: string }

function suggestionPath(ticket: string) { return '/tickets/' + encodeURIComponent(ticket) + '/ai-suggestion'; }

export async function getAiSuggestion(ticket: string, signal: AbortSignal): Promise<AiSuggestion | null> {
  try {
    const response = await requestResponse(suggestionPath(ticket), { signal });
    return response.status === 204 ? null : await response.json() as AiSuggestion;
  } catch (error) {
    if (error instanceof ApiClientError && error.statusCode === 404) return null;
    throw error;
  }
}

export async function decideAiSuggestion(ticket: string, id: string, values: SuggestionValues | null) {
  await requestResponse(suggestionPath(ticket) + '/decision', {
    method: 'POST', body: JSON.stringify(values ? { id, action: 'accept', values } : { id, action: 'ignore' }),
  });
}
