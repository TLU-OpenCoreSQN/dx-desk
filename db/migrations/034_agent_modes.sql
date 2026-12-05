-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
ALTER TABLE private.assistant_sessions ADD COLUMN agent_mode text NOT NULL DEFAULT 'confirm'
 CHECK(agent_mode IN ('confirm','assist','autonomous'));
