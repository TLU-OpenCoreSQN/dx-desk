<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Hướng thiết kế giao diện DX-Desk (#83)

Trạng thái: **đề xuất, chờ nhóm duyệt**. Áp dụng cho `apps/web` và `apps/device-request`.

DX-Desk là công cụ nội bộ dùng cả ngày: ưu tiên đọc nhanh, mật độ thông tin vừa phải và nhất quán.
Không dùng trang trí không mang thông tin.

## Màu

- Mọi màu đi qua token trong `src/index.css` và theme Tailwind (`apps/web/tailwind.config.js`,
  khối `@theme` của ứng dụng thiết bị). Component dùng class như `text-content-muted`,
  `border-edge-subtle`, `text-primary-ink`; không viết `[var(--color-...)]` hay mã màu rời.
- Hai ứng dụng dùng chung khối token ngữ nghĩa sáng và tối; `npm run check` so khớp.

| Nhóm | Token | Dùng cho |
|---|---|---|
| Nền, bề mặt | `background`, `surface`, `surface-muted`, `surface-warm`, `surface-sidebar` | Nền ứng dụng, panel, đầu bảng |
| Chữ | `content`, `content-muted`, `content-subtle` | Chữ chính, phụ, metadata |
| Viền | `edge`, `edge-subtle`, `edge-strong`, `edge-control` | Panel, phân cách, ô nhập |
| Chủ đạo | `primary`, `primary-tint`, `primary-border`, `primary-ink`, `primary-text` | Nút chính, liên kết, mục chọn |
| Trạng thái | `status-<loại>`, `-bg`, `-border`, `-solid` | Nhãn trạng thái, chấm, thanh |
| Nền đặc | `action-success`, `action-danger`, `action-warning`, `action-pending` | **Nền mang chữ trắng** |

`status-<loại>` là **màu chữ**: ở chế độ tối nó rất nhạt, không dùng làm nền dưới chữ trắng.
Trạng thái luôn kèm chữ hoặc icon, không chỉ phân biệt bằng màu.

Preset màu nhấn đổi nhóm "Chủ đạo". Màu tùy chọn do người dùng nhập không được bảo đảm tương phản.

## Chữ

- Web: Be Vietnam Pro (tự host), dự phòng font hệ thống. Ứng dụng thiết bị: font hệ thống.
- Thang: tiêu đề trang 24/600 (`dx-page-title`), tiêu đề nhóm 16/600 (`dx-section-title`),
  nội dung 14, metadata 12–13 (`dx-meta`). Không dùng chữ nội dung nhỏ hơn 12 px; cỡ 11 px chỉ
  cho nhãn phụ ngắn đã có.
- Số cần so sánh theo cột dùng `tabular-nums`.

## Khoảng cách và mật độ

Thang 4 px (`--space-*`, thang mặc định của Tailwind). Vùng chạm tối thiểu 44 px dưới breakpoint
`lg`; trên màn rộng được thu gọn còn 32–40 px.

## Bo góc

| Mức | Dùng cho |
|---|---|
| `rounded-xs`, `rounded-sm` | Nhãn, badge, bộ đếm |
| `rounded`, `rounded-md` | Nút, ô nhập |
| `rounded-lg` | Panel, thẻ, hộp thoại, bong bóng chat |
| `rounded-full` | **Chỉ** hình tròn (avatar, chấm, nút tiến trình, spinner) và thanh tiến độ |

Không dùng `rounded-2xl`, `rounded-3xl`. Preset giao diện (`clear`, `classic`, `modern`) được đổi
giá trị token bo góc.

## Đổ bóng

Thẻ và panel dùng **viền**, không đổ bóng. Chỉ có hai mức:

| Token | Dùng cho |
|---|---|
| `shadow-raised` | Menu thả, thanh thao tác dính đáy |
| `shadow-overlay` | Hộp thoại, ngăn kéo, thông báo nổi |

Không dùng gradient, hiệu ứng kính mờ (`backdrop-blur`) hay thẻ nhấc lên khi rê chuột.

## Icon

Chỉ dùng khi mang thông tin (loại thao tác, trạng thái, tác giả là trợ lý AI dùng icon robot).
Không dùng icon "lấp lánh". Nút chỉ có icon phải có tên truy cập; icon trang trí đặt `aria-hidden`.

## Kiểm tra

| Kiểm | Lệnh | Phạm vi |
|---|---|---|
| Token chung, không có style bị cấm | `npm run check --prefix tools/testing` | Mã nguồn hai ứng dụng |
| Tương phản AA, cuộn ngang, nút không tên | `npm run ui-audit --prefix tools/testing` | Dữ liệu giả: mọi route, sáng/tối, 1440×1000, 375×812, 812×375, 10 preset màu nhấn trên 4 trang |

Công cụ rà **không** thay thế kiểm bàn phím, trình đọc màn hình, tương phản của viền và icon,
trạng thái hover/focus, hay duyệt trên stack thật.
