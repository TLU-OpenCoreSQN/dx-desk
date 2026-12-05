# Dữ liệu v1 — W2-06

Schema gồm bảy bảng nghiệp vụ. `categories`, `sla_policies`, `routing_rules` là
dữ liệu tham chiếu, được seed ngay khi bootstrap. Chưa có ticket giả lập của user thật.

- `tickets`: chủ sở hữu UUID Keycloak, danh mục, nội dung, ưu tiên và trạng thái.
- `ticket_events`: audit append-only do trigger sinh khi tạo ticket.
- `attachments`: metadata tệp (object nằm ở SeaweedFS, không phải S3 thẳng; đọc bằng
  URL do API ký HMAC theo ADR 0007/0009) và trạng thái quét.
- `categories`: VPN, tài khoản, thiết bị, phần mềm.
- `sla_policies`: số phút phản hồi/xử lý theo mức ưu tiên; chưa có timer n8n.
- `routing_rules`: ánh xạ danh mục → team; tuần 2 chưa tự phân công.
- `device_requests`: nhu cầu thiết bị với số lượng, lý do; từ migration 018 (W5-02) có đơn vị lấy từ JWT, luồng
  `pending → approved → preparing → handed_over` (hoặc `rejected`) và lịch sử ở `device_request_events`.
  Quy tắc duyệt và quyền đọc: `docs/api/contract.md`. Migration 019 (W5-03) thêm khóa tệp biên bản bàn giao PDF.
  Migration 040 thêm `device_name`: tên thiết bị cụ thể, bắt buộc (2–120 ký tự) khi tạo đề nghị loại `other`,
  luôn `null` với loại khác; đề nghị `other` tạo trước migration có thể chưa có tên.

```mermaid
erDiagram
  categories ||--o{ tickets : categorizes
  categories ||--o| routing_rules : routes
  sla_policies ||--o{ tickets : priority
  tickets ||--o{ ticket_events : records
  tickets ||--o{ attachments : contains
```

Employee đọc dữ liệu của mình, staff (Agent/Manager) đọc tất cả ticket và yêu cầu
thiết bị. Chỉ Manager tạo Critical. Không nhận requester/status/assignee từ client.
Chưa cấp quyền cập nhật/xóa nghiệp vụ trong tuần 2.
`private.*` chứa helper claims và trigger, không expose qua PostgREST.
`migration_meta.applied` lưu checksum từng migration và thời điểm áp dụng.

Tài khoản `api_login` và `authenticator` chỉ chuyển sang role `authenticated`
trong transaction. Chủ sở hữu schema là tài khoản migration, không phải user API.
Mỗi lần mượn connection phải thiết lập claims mới và kết thúc bằng COMMIT/ROLLBACK.

Các trạng thái được dự trù trong schema, nhưng quy tắc chuyển trạng thái,
Poka-yoke theo loại yêu cầu, SLA, routing và upload thuộc tuần 3–4.
## Danh mục dữ liệu công khai (W5-07)

Trang `/du-lieu` đọc `/ld/catalog` và hiển thị ba bộ dữ liệu DCAT với giấy phép CC0 1.0,
ngày cập nhật và liên kết tải. Các tài nguyên sử dụng URI `/ld/services/{code}`,
`/ld/request-types/{code}` và `/ld/device-types/{code}`, có JSON-LD để kiểm tra trên Playground.
Các bản tải công khai nằm trong bundle web, tách khỏi DB nghiệp vụ.

### JSON-LD/DCAT từ Service Desk API (W5-04, migration 020)

APISIX chuyển `GET`/`HEAD /ld/*` tới API, không cần JWT, giới hạn tần suất như các route
công khai khác. API trả `Content-Type: application/ld+json` và sinh nội dung từ dữ liệu
tham chiếu trong PostgreSQL, không viết tay từng tệp:

| URI | Kiểu | Nguồn |
|---|---|---|
| `/ld/services/{code}` | `schema:Service` | `categories` đang dùng (`active`) |
| `/ld/request-types/{code}` | `schema:DefinedTerm` | `categories` đang dùng |
| `/ld/device-types/{code}` | `schema:Product` | `private.device_types` (khóa ngoại từ `device_requests.device_type`) |
| `/ld/services`, `/ld/request-types`, `/ld/device-types` | `@graph` | Danh sách đang hoạt động theo nhóm |
| `/ld/catalog` | `dcat:Catalog` gồm 3 `dcat:Dataset` | `private.linked_datasets` + số mức của `sla_policies` |

Người ẩn danh không có claims nên không đi qua RLS của `authenticated`. API đọc qua các
hàm `SECURITY DEFINER` `private.linked_resource(kind, code)`, `private.linked_resources(kind)` và `private.linked_catalog()`,
chỉ cấp cho `api_login`, chỉ trả cột công khai (mã, tên, mô tả, giấy phép, ngày cập nhật).
Không có phiếu, người dùng hay sự kiện thật trong JSON-LD. Mã sai định dạng, nhóm lạ,
danh mục ngừng dùng hoặc phương thức khác đều nhận 404 với thông báo cố định.

Mẫu tĩnh `apps/web/catalog-fixtures.ts` vẫn là dự phòng khi không có stack: Vite dev thử
gateway trước rồi mới dùng mẫu, còn nginx của container web chỉ trả mẫu khi được gọi trực
tiếp không qua APISIX. Chỉ mẫu mới có header `X-DXDesk-Catalog: sample`, và trang
`/du-lieu` dựa vào header này để ghi "Đang hiển thị danh mục mẫu". Khi API trả 404 cho tài nguyên,
trang hiển thị trạng thái tài nguyên đã vắng mặt. Ngày cập nhật của bộ
dữ liệu là ngày xuất mẫu bằng `scripts/export-demo-samples.mjs`; khi xuất lại, thêm một
migration cập nhật `private.linked_datasets.modified`.

Cảnh 3 demo có thể mở trực tiếp `/du-lieu` trong cửa sổ ẩn danh, tải một mẫu, rồi
chọn **Dịch vụ → Kết nối VPN** để xem JSON-LD, sao chép URI hoặc mở Playground.

## Tri thức và tự phục vụ (migration 012, W5-08)

- `knowledge_articles`: 6 bài Wiki.js (slug, tiêu đề, tóm tắt, `wiki_path`); nội dung bài ở `docs/wiki/`.
- `category_articles`: ánh xạ danh mục → bài kèm thứ tự; giao diện đọc bảng này qua API, không viết cứng.
- `self_service_resolutions`: một dòng mỗi lần người dùng bấm "Đã tự xử lý được" (người dùng từ JWT,
  danh mục, bài, thời điểm). RLS: mỗi người chỉ đọc dòng của mình; khóa ngoại kép bảo đảm bài thuộc
  gợi ý của danh mục.
- `reporting.self_service_weekly`: số lượt và số người theo tuần/danh mục/bài, không có định danh;
  chỉ cấp cho vai trò `reporting_reader` (Metabase, W5-06), không lộ qua PostgREST.

## Chỉ số tự động hóa H-P-D-I (migration 017, W5-10)

`reporting.automation_weekly` trả mỗi tuần (thứ Hai, giờ `Asia/Ho_Chi_Minh`) một dòng:
`steps`, `human_steps`, `system_steps`, `ai_steps`, `manual_percent`, `system_percent`, `ai_percent`.

- **Bước xử lý** = một sự kiện `status_changed` trong `ticket_events`. Phân loại/định tuyến, phân công,
  nhận việc, chờ người dùng, giải quyết, đóng, hủy, mở lại đều là một lần chuyển trạng thái nên đều được đếm.
- **Không đếm**: `created` (tạo phiếu là đầu vào, chưa phải xử lý); `assignment_changed` (dòng audit đi kèm
  bước chuyển trạng thái, đếm sẽ trùng); `routing_unresolved`, `sla_warning`, `sla_breached` (cảnh báo).
- **Ai thực hiện** lấy từ `actor_type` do PostgreSQL ghi, không nhận từ trình duyệt: `user` (người, qua JWT
  người dùng), `system` (vai trò `ticket_automation`: định tuyến theo `routing_rules`, SLA), `ai` (W6-08).
- **Tỷ lệ thao tác thủ công** `manual_percent` = `human_steps / steps × 100`, làm tròn một chữ số.

Đối chiếu bằng tay: `SELECT actor_type, count(*) FROM public.ticket_events WHERE event_type = 'status_changed'
AND created_at >= '<thứ Hai>' AND created_at < '<thứ Hai kế>' GROUP BY 1` (mốc theo giờ Việt Nam).
View chỉ cấp `SELECT` cho `reporting_reader`; Metabase không đọc được `ticket_events`. Dashboard có hai thẻ
dùng view này: "Tỷ lệ thao tác thủ công theo tuần (%)" và "Bước xử lý theo tác nhân theo tuần (H-P-D-I)".
`reporting.ticket_operations_weekly` (migration 015) giữ nguyên để tương thích.

## Bộ sinh demo trong bối cảnh trường (W4-07)

`make seed` hoặc `node scripts/dxdesk.mjs seed` đọc team từ `/api/system/teams` và kiểm tra
các tài khoản mẫu trong Keycloak cục bộ. Hồ sơ nhân viên và đơn vị là thuộc tính
giả lập của phiếu. Các hồ sơ dùng chung những tài khoản demo có sẵn trong realm.
Các tham số `--weeks`, `--users`, `--weights=vpn:25,account:35` và `--scenario` điều chỉnh dữ liệu.
Phân bố mặc định theo [giả định của đội](tham-so-du-lieu-gia-lap.md#tham-số-cho-bộ-sinh-dữ-liệu-giả-định-của-đội).
Dùng `--offline` để sinh thử khi stack chưa chạy. File xuất mặc định nằm trong `.local/reports`.
Xem [thẻ dữ liệu giả lập](data/README.md) cho kịch bản VPN, giấy phép và cách nạp DB demo.
