-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- Hold the ticket lock until commit to serialize inserts against status changes.
CREATE FUNCTION private.guard_attachment_ticket_state() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE ticket_status text;
BEGIN
  SELECT status INTO ticket_status FROM public.tickets
    WHERE id = NEW.ticket_id FOR SHARE;
  IF ticket_status IN ('closed', 'cancelled') THEN
    RAISE SQLSTATE '45009'
      USING MESSAGE = 'Phiếu đã đóng hoặc đã hủy nên không thêm tệp được.';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION private.guard_attachment_ticket_state() FROM PUBLIC;

CREATE TRIGGER attachments_ticket_state_guard
  BEFORE INSERT ON public.attachments
  FOR EACH ROW EXECUTE FUNCTION private.guard_attachment_ticket_state();
