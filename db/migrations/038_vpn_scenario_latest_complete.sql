-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0

-- An unrelated synthetic import must not hide the last complete VPN demonstration.
CREATE OR REPLACE VIEW reporting.vpn_demo_scenario AS
WITH recent AS (
  SELECT r.id FROM private.synthetic_runs r
  JOIN private.synthetic_vpn_cohorts c ON c.run_id = r.id
  JOIN public.tickets t ON t.id = c.ticket_id
  GROUP BY r.id, r.loaded_at
  HAVING count(DISTINCT c.phase) = 2
  ORDER BY r.loaded_at DESC, r.id DESC LIMIT 1
), measurements AS (
  SELECT cohort.phase, count(*) AS tickets,
         round(avg(extract(epoch FROM resolution.resolved_at - t.created_at) / 3600), 1) AS hours,
         count(*) FILTER (WHERE t.request_fields->>'client_version' = '4.2') AS client_42
  FROM recent JOIN private.synthetic_vpn_cohorts cohort ON cohort.run_id = recent.id
  JOIN public.tickets t ON t.id = cohort.ticket_id
  CROSS JOIN LATERAL (
    SELECT min(created_at) AS resolved_at FROM public.ticket_events e
    WHERE e.ticket_id = t.id AND e.event_type = 'status_changed' AND e.payload->>'to' = 'resolved'
  ) resolution
  GROUP BY cohort.phase
)
SELECT b.tickets AS tickets_before, a.tickets AS tickets_after,
       round(100.0 * (a.tickets - b.tickets) / nullif(b.tickets, 0)) AS increase_percent,
       b.hours AS hours_before, a.hours AS hours_after,
       round(100.0 * a.client_42 / nullif(a.tickets, 0)) AS client_4_2_percent
FROM measurements b CROSS JOIN measurements a WHERE b.phase = 'before' AND a.phase = 'after';
