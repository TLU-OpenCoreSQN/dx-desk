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

import { useEffect, useRef, useState } from "react";
import { analyzeAnalytics, getAnalyticsSummary } from "../../../services/api";
import type {
  AnalyticsAnalysisResult,
  AnalyticsFact,
  AnalyticsSnapshot,
} from "../../../types/analytics";
import { Alert } from "../../../components/common/Alert";
import { Button } from "../../../components/common/Button";

const numbers = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const valueLabel = (fact: AnalyticsFact) =>
  fact.value === null
    ? "Chưa có dữ liệu"
    : numbers.format(fact.value) + " " + fact.unit;
const weekLabel = (date: string, dayOffset = 0) => {
  const day = new Date(date + "T00:00:00+07:00");
  day.setUTCDate(day.getUTCDate() + dayOffset);
  return day.toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
  });
};
const timeLabel = (date: string) =>
  new Date(date).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const priorities = {
  high: "Ưu tiên cao",
  medium: "Ưu tiên vừa",
  low: "Ưu tiên thấp",
};

function Evidence({ ids, facts }: { ids: string[]; facts: AnalyticsFact[] }) {
  return (
    <ul
      aria-label="Số liệu tham chiếu"
      className="mt-3 flex flex-wrap gap-2"
    >
      {ids.map((id) => {
        const fact = facts.find((item) => item.id === id);
        return (
          fact && (
            <li
              key={id}
              className="min-w-0 max-w-full rounded-md border border-edge bg-surface-muted px-2.5 py-1 text-xs text-content-muted break-words"
            >
              {fact.label}:{" "}
              <strong className="text-content">{valueLabel(fact)}</strong>
            </li>
          )
        );
      })}
    </ul>
  );
}

export function AnalyticsAnalysisPanel() {
  const [snapshot, setSnapshot] = useState<AnalyticsSnapshot>();
  const [result, setResult] = useState<AnalyticsAnalysisResult>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [summaryAttempt, setSummaryAttempt] = useState(0);
  const active = useRef<AbortController>();
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void getAnalyticsSummary(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setSnapshot(data);
      },
      (failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      },
    );
    return () => {
      controller.abort();
      active.current?.abort();
    };
  }, [summaryAttempt]);

  const analyze = async () => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    try {
      const data = await analyzeAnalytics(controller.signal);
      if (!controller.signal.aborted) {
        setResult(data);
        setSnapshot(data.snapshot);
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError((failure as Error).message);
    } finally {
      if (!controller.signal.aborted) {
        active.current = undefined;
        setLoading(false);
      }
    }
  };
  const facts = snapshot?.facts ?? [];
  const analysis = result?.analysis;
  return (
    <section
      aria-labelledby="analytics-ai-title"
      className="rounded-lg border border-edge bg-surface p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="analytics-ai-title" className="dx-section-title">
            Phân tích vận hành bằng AI
          </h2>
          <p className="mt-0.5 text-sm text-content-muted">
            AI giúp bạn nắm bắt tình hình hoạt động, nhận biết xu hướng và tham
            khảo các đề xuất cải thiện.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => void analyze()}
          disabled={!snapshot?.analysis_available}
          isLoading={loading}
        >
          {loading
            ? "Đang phân tích…"
            : result
              ? "Phân tích lại"
              : "Phân tích số liệu"}
        </Button>
      </div>
      {snapshot && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-xs text-content-muted">
            <span className="font-medium text-content">Tổng quan toàn hệ thống</span>
            <span>
              So sánh tuần {weekLabel(snapshot.comparison.latest_week)} –{" "}
              {weekLabel(snapshot.comparison.latest_week, 6)} với tuần{" "}
              {weekLabel(snapshot.comparison.previous_week)} –{" "}
              {weekLabel(snapshot.comparison.previous_week, 6)}. Chưa bao gồm tuần
              đang diễn ra.
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="rounded-md border border-edge bg-background px-3 py-2.5">
              <p className="text-xs text-content-muted">Tuần hoàn chỉnh gần nhất</p>
              <p data-numeric className="mt-0.5 text-lg font-semibold text-content">
                {numbers.format(snapshot.comparison.latest_tickets)} <span className="text-xs font-normal text-content-muted">phiếu</span>
              </p>
            </div>
            <div className="rounded-md border border-edge bg-background px-3 py-2.5">
              <p className="text-xs text-content-muted">Tuần liền trước</p>
              <p data-numeric className="mt-0.5 text-lg font-semibold text-content">
                {numbers.format(snapshot.comparison.previous_tickets)} <span className="text-xs font-normal text-content-muted">phiếu</span>
              </p>
            </div>
            <div className="rounded-md border border-edge bg-background px-3 py-2.5">
              <p className="text-xs text-content-muted">Chênh lệch khối lượng</p>
              <p data-numeric className="mt-0.5 text-lg font-semibold text-content">
                {snapshot.comparison.change > 0 ? `+${numbers.format(snapshot.comparison.change)}` : numbers.format(snapshot.comparison.change)}{" "}
                <span className="text-xs font-normal text-content-muted">
                  {snapshot.comparison.change_percent === null
                    ? "phiếu"
                    : `phiếu (${snapshot.comparison.change_percent > 0 ? "+" : ""}${numbers.format(snapshot.comparison.change_percent)}%)`}
                </span>
              </p>
            </div>
          </div>
        </div>
      )}
      {!snapshot && !error && (
        <p role="status" className="text-sm text-content-muted">
          Đang lấy số liệu báo cáo…
        </p>
      )}
      {snapshot && !snapshot.analysis_available && (
        <Alert type="info" title="Chưa cấu hình AI">
          Quản trị viên cần kiểm tra kết nối AI của hệ thống. Các chỉ số SQL bên
          dưới vẫn sử dụng được.
        </Alert>
      )}
      {loading && (
        <p role="status" className="text-sm text-content-muted">
          AI đang đọc số liệu và nhận xét xu hướng… Có thể mất đến hai phút.
        </p>
      )}
      {error && (
        <Alert type="error" title="Chưa nhận được phân tích">
          <p>{error}</p>
          {!snapshot && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-2"
              onClick={() => setSummaryAttempt((value) => value + 1)}
            >
              Thử tải số liệu lại
            </Button>
          )}
        </Alert>
      )}
      {result?.status === "insufficient_data" && (
        <Alert type="info" title="Chưa đủ dữ liệu">
          Chưa có phiếu hỗ trợ hoặc yêu cầu thiết bị để phân tích.
        </Alert>
      )}
      {analysis && (
        <div aria-live="polite" className="space-y-3.5 border-t border-edge-subtle pt-3.5">
          <p className="text-xs text-content-muted">
            Phân tích lúc {timeLabel(result.generated_at)}
            {result.cached
              ? " · Dùng lại kết quả gần nhất vì số liệu chưa đổi."
              : ""}
          </p>
          <div className="rounded-md border border-edge bg-surface-muted p-3.5">
            <h3 className="text-sm font-semibold">Nhận định tổng quan</h3>
            <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line">
              {analysis.summary.text}
            </p>
            <Evidence ids={analysis.summary.evidence_ids} facts={facts} />
          </div>
          <div className="grid gap-3.5 lg:grid-cols-2">
            <div className="min-w-0 space-y-2.5">
              <h3 className="text-sm font-semibold">Xu hướng và điểm cần chú ý</h3>
              <div className="space-y-2.5">
                {analysis.trends.map((item, index) => (
                  <article
                    key={index}
                    className="min-w-0 rounded-md border border-edge bg-background p-3.5 break-words"
                  >
                    <h4 className="text-sm font-semibold">{item.title}</h4>
                    <p className="mt-1.5 text-[0.8125rem] leading-relaxed whitespace-pre-line">
                      {item.text}
                    </p>
                    <Evidence ids={item.evidence_ids} facts={facts} />
                  </article>
                ))}
              </div>
            </div>
            <div className="min-w-0 space-y-2.5">
              <h3 className="text-sm font-semibold">Đề xuất cải thiện</h3>
              <div className="space-y-2.5">
                {analysis.recommendations.map((item, index) => (
                  <article
                    key={index}
                    className="min-w-0 rounded-md border border-edge bg-background p-3.5 break-words"
                  >
                    <span className="inline-block rounded-sm bg-surface-muted px-2 py-0.5 text-xs font-medium text-content-muted">
                      {priorities[item.priority]}
                    </span>
                    <h4 className="mt-1.5 text-sm font-semibold">{item.title}</h4>
                    <p className="mt-1.5 text-[0.8125rem] leading-relaxed whitespace-pre-line">
                      {item.text}
                    </p>
                    <Evidence ids={item.evidence_ids} facts={facts} />
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {snapshot && (
        <details className="rounded-md border border-edge bg-background px-3.5 py-2.5">
          <summary className="min-h-11 cursor-pointer text-sm font-medium lg:min-h-0">
            Số liệu làm căn cứ
          </summary>
          <dl className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {facts.map((fact) => (
              <div key={fact.id} className="min-w-0 rounded-md border border-edge bg-surface p-2.5">
                <dt className="text-xs text-content-muted break-words">
                  {fact.label}
                </dt>
                <dd data-numeric className="mt-0.5 text-sm font-semibold text-content">
                  {valueLabel(fact)}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-content-muted">
            Vi phạm SLA là số tích lũy trong lịch sử. Giờ xử lý tính đến lần
            giải quyết đầu. Tự động hóa chỉ đếm lượt đổi trạng thái phiếu hỗ
            trợ.
          </p>
        </details>
      )}
    </section>
  );
}
