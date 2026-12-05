-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
--
-- Keep the same FORCE RLS invariant as the other public domain tables.
-- Applied migration 042 stays unchanged; existing data and policies are preserved.
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notification_reads FORCE ROW LEVEL SECURITY;
