<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Phát hành v1.0.0 (mốc M5–M6) — BẢN NHÁP

Tài liệu chuẩn bị cho #93. Người phụ trách: `Enrique-Nguyen`; người duyệt PR phát hành: `itsthquyen`.
**Chưa phát hành, chưa nâng version, chưa gắn thẻ.** Chỉ gắn thẻ khi cả đội đồng ý. Quy trình gắn thẻ
giống [v0.1.0](archive/phat-hanh-v0.1.0.md); bài học của lần trước ở [v0.5.0](archive/phat-hanh-v0.5.0.md).

Cập nhật 29/11/2026. "Đạt local" nghĩa là test chạy trên máy phát triển, **chưa** phải CI hay stack thật.

## Bảng mục cần đạt

| Issue | Việc | Trạng thái 29/11 | Còn lại trước khi tính là đạt |
|---|---|---|---|
| #78, #80, #81, #88, #91, #97–#100, #102 | Gộp ở PR #101 | Đã đóng; bổ sung test và sửa #81 ở local | Hậu kiểm trên stack; walkthrough #91 và thử giọng thật #97 |
| #79, #82, #84, #85 | Sửa 4 lỗi | Đạt local | PR, review, CI, E2E trên stack |
| #83 | Giao diện | Làm ở local theo [DESIGN.md](../DESIGN.md) | Duyệt thiết kế; kiểm bàn phím; chụp lại ảnh hướng dẫn; đối chiếu nhánh `feature/enterprise-ui-lockdown` |
| #90 | Hardening | Một phần ở local | Xem bảng nghiệm thu trong [kế hoạch](archive/ke-hoach-hoan-thien-18-issue.md#checklist-nghiệm-thu-90) |
| #92 | Hồi quy và máy sạch | **Chưa chạy** | Toàn bộ, trên đúng SHA gắn thẻ |

## Mục dời sang mốc sau

Điền khi đội quyết định. Không để trống cột lý do.

| Mục | Lý do dời | Rủi ro còn lại | Người nhận | Issue ở M7 |
|---|---|---|---|---|
| | | | | |

Ứng viên cần đội quyết định: triển khai bản Internet (`up` hiện từ chối chế độ `public`); chuyển CSP
từ report-only sang chặn; API tìm kiếm và lọc phiếu phía máy chủ (chỉ có trên nhánh giao diện riêng).

## Checklist phát hành

Ghi SHA, link CI hoặc tên người nghiệm thu cạnh mỗi mục khi tick.

- [ ] Mọi PR thuộc phạm vi đã gộp `main`; bảng trên cập nhật; mục dời có lý do.
- [ ] `CHANGELOG.md`: đổi mục `[Unreleased]` thành `[1.0.0] - <ngày gắn thẻ>`.
- [ ] Nâng `0.5.0 → 1.0.0`: `package.json` và lockfile của `api`, `web`, `device-request`; chuỗi version trong `/api/health` (`apps/api/src/controllers.ts`) và `docs/api/openapi.yaml`; fixture test dùng chuỗi này. Tìm toàn kho `0.5.0` để rà, giữ nguyên tài liệu lịch sử.
- [ ] `THIRD-PARTY-NOTICES.md` rà dependency mới; `reuse lint` sạch tại SHA gắn thẻ.
- [ ] `npm audit --omit=dev --audit-level=high` sạch trên SHA đó.
- [ ] CI xanh trên `main` tại SHA sẽ gắn thẻ, gồm stack, E2E, `gateway-test` và `ui-audit`.
- [ ] #92 chạy lại trên đúng SHA đó, gồm cài mới `full` và `demo-light`.
- [ ] Người không viết Compose cài trên máy sạch và ghi biên bản (mục còn treo từ v0.5.0).
- [ ] Rà commit và tarball không có `.env`, credentials, token, `.local`, `work`.
- [ ] `git tag -a v1.0.0 -m "DX-Desk v1.0.0"`, đẩy tag, `make release VERSION=1.0.0`.
- [ ] GitHub Release kèm `dx-desk-1.0.0.tar.gz`, release notes theo mục `[1.0.0]` của CHANGELOG.
- [ ] Đóng milestone M6, chuyển mục dời sang M7.
- [ ] `itsthquyen` đã duyệt PR phát hành.
- [ ] Báo thầy kèm link release và bảng mốc, gồm mục còn treo của v0.5.0.

## Lưu ý khi nâng cấp (đưa vào release notes)

- Migration 030 và 031. Không sửa migration đã áp dụng.
- **Không tương thích client cũ (#84):** hủy phiếu, yêu cầu bổ sung và trả lời của người tạo bắt buộc lý do 5–2000 ký tự.
- Phiếu đã đóng hoặc đã hủy không nhận tệp mới (HTTP 409).
- Lỗi từ `/rest` chỉ còn `code` và `message`.
- Biến mới `DXDESK_DEPLOYMENT`; `up` từ chối secret hoặc URL không khớp chế độ.
