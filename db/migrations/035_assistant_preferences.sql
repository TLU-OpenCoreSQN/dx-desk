-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
CREATE TABLE private.assistant_preferences (
  owner_id uuid PRIMARY KEY DEFAULT private.user_id(),
  agent_mode text NOT NULL CHECK(agent_mode IN ('confirm','assist','autonomous')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.assistant_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.assistant_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY assistant_preferences_owner ON private.assistant_preferences TO authenticated
  USING(owner_id=private.user_id()) WITH CHECK(owner_id=private.user_id());
GRANT SELECT,INSERT,UPDATE ON private.assistant_preferences TO authenticated;
