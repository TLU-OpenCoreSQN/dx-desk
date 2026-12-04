-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- Danh mục phiếu `hardware` đổi tên "Thiết bị" thành "Sự cố thiết bị" để không nhầm với
-- "Xin cấp thiết bị mới" (device_requests) trên màn "Gửi yêu cầu". Chỉ đổi khi tên vẫn là
-- giá trị mặc định của 002; tên do doanh nghiệp đặt qua `dxdesk config apply` được giữ nguyên.
UPDATE public.categories
SET name = 'Sự cố thiết bị',
    description = 'Máy tính hoặc thiết bị ngoại vi đang dùng bị hỏng, chạy chậm, không nhận'
WHERE code = 'hardware' AND name = 'Thiết bị';
