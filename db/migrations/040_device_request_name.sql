-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0

-- "Thiết bị khác" cần tên cụ thể để quản lý duyệt và IT chuẩn bị đúng thiết bị.
-- Chỉ loại 'other' có tên; các loại khác đã tự mô tả. Đề nghị cũ không có tên vẫn
-- hợp lệ và vẫn chuyển trạng thái được, nên yêu cầu bắt buộc chỉ áp dụng khi tạo mới.
ALTER TABLE public.device_requests ADD COLUMN device_name text;
ALTER TABLE public.device_requests ADD CONSTRAINT device_requests_device_name_check CHECK (
  device_name IS NULL OR (device_type = 'other' AND device_name = btrim(device_name)
    AND char_length(device_name) BETWEEN 2 AND 120));

CREATE FUNCTION private.require_device_name() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.device_type = 'other' AND NEW.device_name IS NULL THEN
    RAISE sqlstate '23514' USING MESSAGE = 'Device name required for other devices';
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER device_requests_require_name BEFORE INSERT ON public.device_requests
  FOR EACH ROW EXECUTE FUNCTION private.require_device_name();

-- Cùng đường ghi với các cột hiện có: API (asUser) và ứng dụng 2 qua PostgREST.
GRANT INSERT (device_name) ON public.device_requests TO authenticated;

-- Biên bản bàn giao in tên thiết bị cụ thể. Thân hàm giữ nguyên bản 022, chỉ thêm device_name.
CREATE OR REPLACE FUNCTION private.device_handover_data(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE request public.device_requests;
BEGIN
  SELECT * INTO request FROM public.device_requests WHERE id = p_id;
  IF NOT FOUND THEN RAISE sqlstate 'PT404' USING MESSAGE = 'Device request not found'; END IF;
  PERFORM private.require_handover_access(request.requester_id, request.decided_by);
  IF request.status <> 'handed_over' THEN RAISE sqlstate '45015' USING MESSAGE = 'Device request is not handed over'; END IF;
  RETURN jsonb_build_object(
    'id', request.id, 'device_type', request.device_type, 'device_name', request.device_name,
    'quantity', request.quantity, 'department', request.department,
    'created_at', request.created_at, 'decided_at', request.decided_at, 'handed_over_at', request.handed_over_at,
    'handover_key', request.handover_key,
    'requester_name', (SELECT nullif(e.actor_name, '') FROM public.device_request_events e
      WHERE e.request_id = p_id AND e.from_status IS NULL ORDER BY e.created_at, e.id LIMIT 1),
    'approver_name', (SELECT nullif(e.actor_name, '') FROM public.device_request_events e
      WHERE e.request_id = p_id AND e.to_status = 'approved' ORDER BY e.created_at DESC, e.id DESC LIMIT 1),
    'handed_over_by_name', (SELECT nullif(e.actor_name, '') FROM public.device_request_events e
      WHERE e.request_id = p_id AND e.to_status = 'handed_over' ORDER BY e.created_at DESC, e.id DESC LIMIT 1));
END
$$;
