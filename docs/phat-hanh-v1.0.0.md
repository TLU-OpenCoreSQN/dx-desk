<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Phát hành DX-Desk v1.0.0

Phiên bản ứng dụng/API/OpenAPI: **1.0.0**. Tag source: **v1.0.0**. Tag bốn image: **1.0.0**.
Chức năng và lưu ý nâng cấp nằm trong [CHANGELOG](../CHANGELOG.md#100---2026-12-06).

Nguồn xác nhận kết quả sau khi phát hành:

- [GitHub Release v1.0.0](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v1.0.0).
- [release-evidence.json](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/download/v1.0.0/release-evidence.json):
  SHA source, CI, tag, archive/checksum, digest và kết quả kiểm tra bốn image.
- [release-checklist.md](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/download/v1.0.0/release-checklist.md):
  biên bản các bước thực hiện với liên kết/bằng chứng cụ thể.

Checklist trong source mô tả điều kiện phát hành. Kết quả và SHA thực tế nằm trong các asset trên;
không sửa commit/tag sau khi phát hành chỉ để bổ sung ngày giờ hoặc đánh dấu checkbox.

## Phạm vi đã chốt trong source

- [x] Giữ lịch sử release v0.1.0/v0.5.0 và các migration đã áp dụng.
- [x] Metadata API, portal, app thiết bị, health và OpenAPI thống nhất 1.0.0.
- [x] Changelog tổng hợp Agent, báo cáo, giao diện, nhập nhân viên, backup và hardening.
- [x] Notices runtime API, MIT bổ sung, Apache của Brotli và quyền Adobe Core14 đi cùng bản đóng gói.
- [x] Bằng chứng COPYING GPL v2 trong ba archive ClamAV; không bundle chữ ký vào source/image ứng dụng.
- [x] README Anh/Việt có cách build/chạy, package Public, kiến trúc đúng phạm vi và giới hạn hiện thực.

## Gate bắt buộc trước khi công bố

| Gate | Bằng chứng phải ghi trong asset phát hành |
|---|---|
| PR phát hành đã review và merge vào main | PR, head được review, SHA merge |
| CI xanh trên đúng SHA main sẽ gắn tag | Link run, SHA và kết quả 16 job; không dùng commit xanh khác |
| Build/test image trên PR | Kết quả bốn job và smoke test license/runtime |
| Cài mới từ source | CI full/demo-light đúng SHA; stack, RLS, gateway, browser và quét tệp |
| Audit phụ thuộc và REUSE | Kết quả npm audit/REUSE; nguồn và hash notices bổ sung |
| Archive sạch | git archive từ tag; có LICENSE, LICENSES, source, lockfile, cấu hình mẫu và hướng dẫn |
| Không lộ dữ liệu local | Không có .env thật, .local, node_modules, .git, chats, database dump hoặc credentials |
| Phiên bản chưa tồn tại | Không ghi đè tag v1.0.0 hoặc image 1.0.0 thuộc SHA khác |
| Bốn image đã publish đủ | Cùng SHA; OCI labels/version, digest, SBOM/provenance của workflow |
| Người ngoài tải được | Manifest và Docker pull với cấu hình không chứa thông tin đăng nhập |
| Public release | Source .tar.gz, SHA256SUMS, notes, release-evidence.json và release-checklist.md |

## Trình tự thực hiện

1. Sửa trên develop-secnv, kiểm thử, commit theo chức năng, push và tạo PR vào main.
2. Review diff và CI của PR; merge, rồi chờ CI push trên SHA merge của main hoàn tất.
3. Gắn annotated tag v1.0.0 vào chính SHA đó và push tag. Workflow Container images publish bốn image.
4. Tạo source bằng git archive từ v1.0.0, định dạng tar.gz và thư mục gốc dx-desk-1.0.0/.
5. Kiểm tra archive, tính SHA-256; xác minh image 1.0.0 bằng pull ẩn danh và smoke test.
6. Đưa artifact và bằng chứng lên GitHub Release; chỉ công bố khi các gate đạt. Không đưa .env lên release.

## Nâng cấp và giới hạn

Backup trước khi nâng cấp; giữ .env và volume. Checkout v1.0.0, đặt DXDESK_IMAGE_TAG=1.0.0 nếu dùng
image, rồi chạy node scripts/dxdesk.mjs up. Chỉ triển khai khi đủ bốn image. Không sửa migration cũ;
rollback image không rollback schema. Custom client phải gửi lý do 5–2000 ký tự cho thao tác bắt buộc.

Chat/embedding vẫn là API bên ngoài, cần key, mạng và quota. Không công bố model weights hoặc chứng
nhận rằng CI mock đã kiểm chất lượng provider thật. n8n giữ giấy phép riêng; workflow nhóm Apache-2.0.
Lakehouse, sensor/digital twin, lineage toàn diện, GitOps reconciler, HA nhiều máy và computer use
không nằm trong v1.0.0. Dữ liệu giả lập không chứng minh hiệu quả doanh nghiệp thực tế.

CI có runner sạch và browser tự động. Hồ sơ này không tự xác nhận một người độc lập đã cài thủ công,
đã thử giọng nói thật, đã gửi email BTC hoặc đã hoàn thành đăng ký đội. Các xác nhận đó cần biên bản
riêng nếu nhóm dùng trong bài trình bày; không đánh dấu thay cho người khác.
