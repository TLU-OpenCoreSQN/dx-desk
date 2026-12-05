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

export interface AnalyticsFact {
  id: string;
  label: string;
  value: number | null;
  unit: string;
}
export interface AnalyticsSnapshot {
  id: string;
  generated_at: string;
  scope: "system";
  contains_synthetic: boolean;
  analysis_available: boolean;
  comparison: {
    latest_week: string;
    previous_week: string;
    latest_tickets: number;
    previous_tickets: number;
    change: number;
    change_percent: number | null;
  };
  current_week_start: string;
  facts: AnalyticsFact[];
}
export interface AnalyticsItem {
  title: string;
  text: string;
  evidence_ids: string[];
}
export interface AnalyticsAnalysisResult {
  snapshot: AnalyticsSnapshot;
  generated_at: string;
  cached: boolean;
  status: "complete" | "insufficient_data";
  analysis: null | {
    summary: { text: string; evidence_ids: string[] };
    trends: AnalyticsItem[];
    recommendations: (AnalyticsItem & {
      priority: "high" | "medium" | "low";
    })[];
  };
}
