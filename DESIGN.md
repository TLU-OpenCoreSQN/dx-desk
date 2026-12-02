<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Hướng thiết kế giao diện DX-Desk (#83)

Trạng thái: **đề xuất, chờ nhóm duyệt**. Áp dụng cho `apps/web` và `apps/device-request`.
Lý do đổi hệ token và bỏ preset ghi ở [ADR 0012](docs/adr/0012-he-token-giao-dien-doanh-nghiep.md).

DX-Desk là công cụ nội bộ dùng cả ngày: ưu tiên đọc nhanh, mật độ thông tin vừa phải và nhất quán.
Không dùng trang trí không mang thông tin.

## Màu

- Mọi màu đi qua token trong `src/styles/tokens.css` và theme Tailwind (`tailwind.config.js`).
  Component dùng class như `text-content-muted`, `border-edge-subtle`, `text-primary-ink`; không viết
  `[var(--color-...)]` hay mã màu rời.
- Hai ứng dụng dùng chung **một tệp** `tokens.css` và **một** `tailwind.config.js` (bản sao giống hệt);
  `npm run check` so khớp. Sửa một bên thì chép nguyên tệp sang bên kia.
- `tokens.css` chia ba tầng: giá trị gốc (màu, cỡ chữ, khoảng cách, bo góc), token ngữ nghĩa cho
  chế độ sáng và tối (cùng tên, nên component không cần biến thể `dark:`), token thành phần
  (nút, ô nhập, bảng, stepper, kanban). Component chỉ dùng tầng ngữ nghĩa qua class Tailwind.

| Nhóm | Token | Dùng cho |
|---|---|---|
| Nền, bề mặt | `background`, `surface`, `surface-muted`, `surface-card`, `surface-hover`, `surface-sidebar` | Nền ứng dụng, panel, đầu bảng |
| Chữ | `content`, `content-muted`, `content-subtle` | Chữ chính, phụ, metadata |
| Viền | `edge`, `edge-subtle`, `edge-strong`, `edge-control` | Panel, phân cách, ô nhập |
| Chủ đạo | `primary`, `primary-hover`, `primary-active`, `primary-tint`, `primary-border`, `primary-text` | Nút chính, mục chọn |
| Chữ chủ đạo | `primary-ink` | Liên kết, chữ/icon màu chủ đạo trên nền thường (tối: xanh nhạt đủ tương phản) |
| Tương tác | `state-hover`, `state-selected`, `state-selected-edge`, `state-disabled-bg`, `state-disabled-text`, `ring` | Rê chuột, dòng được chọn, điều khiển bị khóa, viền focus |
| Trạng thái | `status-<loại>`, `-bg`, `-border`, `-solid` (`success`, `warning`, `danger`, `info`, `pending`, `neutral`) | Nhãn trạng thái, chấm, thanh |
| Chữ trên nền đặc | `on-status` | Chữ/icon đặt trên `bg-status-*` hoặc `bg-status-*-solid` |

`status-<loại>` là **màu chữ**: ở chế độ tối nó rất nhạt. Khi dùng nó làm nền đặc (chấm bước, nút
xác nhận) thì chữ phía trên phải là `text-on-status` (trắng ở chế độ sáng, đậm ở chế độ tối), không
phải `text-white`. Trạng thái luôn kèm chữ hoặc icon, không chỉ phân biệt bằng màu.

Màu chủ đạo cố định (xanh doanh nghiệp `#2563eb`); người dùng chỉ chọn **sáng** hoặc **tối**
(mặc định theo hệ điều hành, lưu ở khóa `dx-desk-theme` dùng chung cho hai ứng dụng). Lựa chọn lưu
theo định dạng cũ (`{ mode, accent, ... }`) vẫn được đọc, chỉ giữ lại sáng/tối.

## Chữ

- Cả hai ứng dụng: Be Vietnam Pro (tự host), dự phòng font hệ thống (`--font-sans`).
- Thang: tiêu đề trang 24/600 (`dx-page-title`), tiêu đề nhóm 16/600 (`dx-section-title`),
  nội dung 14, metadata 12–13 (`dx-meta`). Không dùng chữ nội dung nhỏ hơn 12 px; cỡ 11 px chỉ
  cho nhãn phụ ngắn đã có.
- Số cần so sánh theo cột dùng `tabular-nums`.

## Khoảng cách và mật độ

Thang 4 px (`--space-*`, thang mặc định của Tailwind). Vùng chạm tối thiểu 44 px dưới breakpoint
`lg`; trên màn rộng được thu gọn còn 32–40 px.

Phần tử co giãn trong hàng (`flex-1`) chứa chữ phải có `min-w-0` để chữ xuống dòng thay vì đẩy
trang rộng ra. Vùng cuộn ngang riêng (thanh tab) phải là `relative` để nhãn `sr-only` bên trong
không tính theo cả trang.

## Bo góc

| Mức | Dùng cho |
|---|---|
| `rounded-xs`, `rounded-sm` | Nhãn, badge, bộ đếm |
| `rounded`, `rounded-md` | Nút, ô nhập |
| `rounded-lg` | Panel, thẻ, hộp thoại, bong bóng chat |
| `rounded-full` | **Chỉ** hình tròn (avatar, chấm, nút tiến trình, spinner) và thanh tiến độ |

Không dùng `rounded-2xl`, `rounded-3xl`. Giá trị bo góc cố định (4/6/8 px), không có preset.

## Đổ bóng

Thẻ và panel dùng **viền**, không đổ bóng. Chỉ có hai mức, định nghĩa riêng cho sáng và tối:

| Token | Dùng cho |
|---|---|
| `shadow-raised` | Menu thả, thanh thao tác dính đáy (bóng đều bốn phía) |
| `shadow-overlay` | Hộp thoại, ngăn kéo, thông báo nổi, liên kết "bỏ qua tới nội dung" khi hiện |

Không dùng gradient, hiệu ứng kính mờ (`backdrop-blur`) hay thẻ nhấc lên khi rê chuột.

## Icon

Chỉ dùng khi mang thông tin (loại thao tác, trạng thái, tác giả là trợ lý AI dùng icon robot).
Không dùng icon "lấp lánh". Nút chỉ có icon phải có tên truy cập; icon trang trí đặt `aria-hidden`.

## Kiểm tra

| Kiểm | Lệnh | Phạm vi |
|---|---|---|
| Token và cấu hình Tailwind giống nhau, không có style bị cấm, đủ token bóng cho sáng/tối | `npm run check --prefix tools/testing` | Mã nguồn hai ứng dụng |
| Tương phản AA, cuộn ngang, nút không tên | `npm run ui-audit --prefix tools/testing` | Dữ liệu giả: mọi route, sáng/tối, 1440×1000, 375×812, 812×375 |
| Không cuộn ngang ở hàng đợi và phê duyệt | `node tools/testing/week4-browser.mjs` | Stack thật, 375×812 và 812×375 |

Công cụ rà **không** thay thế kiểm bàn phím, trình đọc màn hình, tương phản của viền và icon,
trạng thái hover/focus, hay duyệt trên stack thật.
