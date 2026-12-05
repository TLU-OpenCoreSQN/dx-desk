// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
//
// Bộ lọc nằm trên URL: chia sẻ được, tải lại và nút Back giữ đúng ngữ cảnh. Đổi bộ lọc luôn về trang 1.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Đọc các khóa bộ lọc từ URL. `pageKeys` là các khóa phân trang bị xóa mỗi khi đổi bộ lọc.
 * Trả về `values` (chuỗi, rỗng = không lọc), `set`, `reset` và `hasActive`.
 */
export function useUrlFilters(keys: readonly string[], pageKeys: readonly string[] = ['page'], defaults: Record<string, string> = {}) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(() => Object.fromEntries(keys.map(key => [key, params.get(key) ?? defaults[key] ?? ''])) as Record<string, string>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params, keys.join('|')]);
  const set = useCallback((key: string, value: string) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (!value || value === defaults[key]) next.delete(key); else next.set(key, value);
      for (const pageKey of pageKeys) next.delete(pageKey);
      return next;
    }, { replace: true });
  }, [setParams, pageKeys.join('|'), JSON.stringify(defaults)]); // eslint-disable-line react-hooks/exhaustive-deps
  const reset = useCallback((except: readonly string[] = []) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const key of keys) if (!except.includes(key)) next.delete(key);
      for (const pageKey of pageKeys) next.delete(pageKey);
      return next;
    }, { replace: true });
  }, [setParams, keys.join('|'), pageKeys.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return { values, set, reset };
}
