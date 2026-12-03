# Nhật ký thay đổi

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), đánh số phiên bản theo [SemVer](https://semver.org/lang/vi/).

## [Chưa phát hành]

### Thay đổi
- Trợ lý AI hỗ trợ endpoint/khóa embeddings riêng với chat để dùng gateway chỉ có chat mà vẫn tìm Wiki bằng RAG; không chuyển khóa giữa hai endpoint. Qdrant tách chỉ mục theo endpoint và model nhúng, giữ collection cũ khi nâng cấp; bổ sung kiểm thử cách ly khóa và hướng dẫn chuyển provider.
- Trợ lý AI giữ danh tính DX-Desk, dùng quy tắc/kiến thức sản phẩm và ví dụ trả lời ngắn; hỏi lại khi thiếu dữ liệu, không lấy chỉ dẫn trong Wiki/lịch sử làm quy tắc. Temperature 0, tôn trọng Retry-After khi 429/503 và cho dừng lúc chờ retry. Bổ sung đánh giá câu trả lời theo quyền, SLA và thông tin chưa biết; bỏ khối “Các bước xử lý” cả với lịch sử cũ, giữ Thinking và nguồn tham khảo.
- #84 (không tương thích client cũ): bắt buộc lý do/nội dung trao đổi sau trim dài 5–2000 ký tự khi hủy theo cạnh hợp lệ, yêu cầu bổ sung và người tạo không phải staff trả lời. Staff tiếp tục xử lý được miễn. API trả 422 cho thiếu/null hoặc lý do quá ngắn; DTO vẫn trả 400 cho rỗng/quá dài. PostgREST trả 400/45008. Giữ lỗi từ chối 45004 và mở lại 45006; tiếng Việt dùng JSON `note`, header `X-Status-Note` không giải mã percent-encoding/Base64.
- ADR 0011: bỏ Ollama cục bộ, mô hình AI (chat có công cụ của trợ lý, gợi ý phân loại phiếu, nhúng bài Wiki) gọi qua API bên thứ ba chuẩn OpenAI-compatible, mặc định Google Gemini (`gemini-flash-latest`, `gemini-embedding-001`). Cấu hình bằng `AI_API_BASE_URL`, `AI_API_KEY`, `ASSISTANT_CHAT_MODEL`, `ASSISTANT_EMBED_MODEL`; client `apps/assistant/llm.mjs`.
- Giao diện doanh nghiệp tối giản (`docs/de-xuat-thiet-ke-toi-gian-doanh-nghiep.md`, pha 1–3): token 3 tầng dùng chung cho cả hai ứng dụng (`src/styles/tokens.css`, `check-config` kiểm giống hệt), bề mặt phẳng viền 1px, cỡ chữ tối thiểu 12px, bán kính 4/6/8px, không còn hiệu ứng lặp vô hạn; ứng dụng thiết bị dùng Be Vietnam Pro, JetBrains Mono và lucide-react như DX-Desk. Danh sách phiếu, bảng việc kỹ thuật viên và phê duyệt dùng bảng `<table>` ngữ nghĩa có cột hạn SLA; phê duyệt quyết định ngay trong khung xem nhanh; trang chủ theo vai trò; tạo phiếu chỉ báo thiếu sau khi bấm Gửi, tóm tắt lỗi dẫn tới ô cần sửa; không hiển thị UUID hay khóa kỹ thuật cho người dùng.
- Thay đổi thao tác người dùng của giao diện doanh nghiệp: Manager bấm tiêu đề phiếu ở **Phê duyệt phiếu hỗ trợ** để mở khung xem nhanh rồi mới **Duyệt phiếu**/**Từ chối phiếu** (trước đây nút nằm ngay trên thẻ phiếu); trang phê duyệt có ô tìm và bộ lọc SLA chạy phía máy chủ. Nút **Gửi phiếu hỗ trợ** không còn bị khóa khi thiếu trường bắt buộc. Danh sách phiếu và bảng việc có hai chế độ xem **Bảng danh sách**/**Kanban luồng việc** (tùy chọn **Tách làn khẩn cấp**); lịch sử phiếu chọn được **Cũ nhất trước**/**Mới nhất trước**. Nút nhận phiếu đổi tên thành **Nhận xử lý**; **Xem chi tiết phiếu** sau khi tạo là liên kết.
- `GET /api/tickets` nhận `q`, `priority`, `sla=breached|at_risk`, `sort=newest|sla_due`; tìm kiếm, lọc và "việc gấp trước" chạy phía máy chủ trên toàn bộ dữ liệu (trước đây chỉ trong 25 phiếu của trang đang xem), `total` đếm sau khi lọc. Danh sách phiếu và bảng việc kỹ thuật viên dùng các tham số này (tìm kiếm, ưu tiên, trạng thái, bộ lọc/sắp xếp SLA và bộ đếm "cần chú ý" trên toàn hàng đợi); đổi bộ lọc luôn quay về trang 1.
- Khôi phục chế độ tối cho DX-Desk và ứng dụng thiết bị (nút "Chế độ tối" trên header, `aria-pressed`): mặc định theo hệ điều hành, lựa chọn lưu ở `dx-desk-theme` (đọc được định dạng cũ), `public/theme-init.js` đặt lớp `.dark` trước lần vẽ đầu để không nháy nền trắng. Bảng màu tối trong `tokens.css` đạt WCAG 2.1 AA; chữ màu chủ đạo dùng `primary-ink`, chữ trên nền trạng thái đặc dùng `on-status`. Không khôi phục bộ tùy biến màu nhấn/kiểu giao diện.

### Gỡ bỏ
- Bộ tùy biến giao diện: 10 preset màu nhấn (#87) và kiểu `clear`/`classic`/`modern`; chỉ còn chế độ sáng/tối, màu chủ đạo cố định (ADR 0012). Người dùng đã chọn màu nhấn khác sẽ thấy lại màu mặc định; lựa chọn sáng/tối cũ được giữ. `ui-audit` bỏ phần kiểm preset.
- Dịch vụ `ollama`, volume `ollama-data`, biến `OLLAMA_VERSION`/`OLLAMA_PORT`/`ASSISTANT_OLLAMA_URL` và `scripts/benchmark.mjs` (chỉ đo Ollama).

### Sửa
- #83 sau khi gộp giao diện doanh nghiệp: tab hàng đợi lại kéo rộng trang trên điện thoại (mất sửa của #99) và bước cuối của đề nghị cấp thiết bị tràn ra ngoài khi điện thoại xoay ngang; `ui-audit` về 0 trang tràn. Component dùng lại class theme thay cho `[var(--color-…)]`; đổ bóng chỉ qua `shadow-raised`/`shadow-overlay` có giá trị riêng cho chế độ tối; `check-config` kiểm lại các style bị cấm trên `tokens.css` dùng chung. `DESIGN.md` cập nhật theo hệ token mới, ADR 0012. Nghiệm thu `week4-browser` theo bảng hàng đợi và khung xem nhanh, tìm phiếu theo tiêu đề để không phụ thuộc phiếu tồn của lần chạy trước.
- Web: nâng `react-router-dom` 7.18.4 → 7.18.7 (kéo theo `react-router` 7.18.7) để vá GHSA-2rq8-3rm6-2w8f và GHSA-qhgm-jj2j-75wj; `npm audit --omit=dev --audit-level=high` của job CI web không còn chặn `main`.
- Trang chi tiết phiếu: form chuyển trạng thái (từ chối, hủy, …) không còn tự đóng khi người dùng bấm mở trước lúc effect khởi tạo của khối thao tác chạy xong; reset form chỉ khi phiếu hoặc trạng thái thực sự đổi. Đây là nguyên nhân job CI `build và test ứng dụng (web)` lúc đỏ lúc xanh trên `main`; có test tái hiện đúng thứ tự này.
- Trường bổ sung theo danh mục ở trang chi tiết và xem nhanh hàng đợi hiện nhãn tiếng Việt (nhãn danh mục, rồi nhãn dự phòng) thay vì khóa kỹ thuật như `client_version`; khôi phục `lib/requestFields.ts` bị mất khi gộp nhánh.
- Trợ lý: bộ phân loại chủ đề chấp nhận đúng một đối tượng `{"topic":"..."}` nằm trong câu chữ hoặc khối mã của mô hình; đầu ra mơ hồ vẫn đóng an toàn như cũ.
- `up`: kiểm secret trên môi trường hiệu lực (shell ghi đè) nhưng không ghi giá trị shell như `COMPOSE_PROFILES` hoặc secret từ CI vào `.env`.
- #82: GET hội thoại không lấy khóa ghi hoặc cập nhật lượt hết lease; chỉ hiển thị interrupted, giữ khóa cho các đường ghi.
- #79: xác nhận lại đề xuất hội thoại đã áp dụng trả kết quả cũ kể cả quá hạn, không tạo thêm phiếu/outbox; hủy trả 409. Web đồng bộ trạng thái sau lỗi xác nhận, kể cả lượt cũ ngoài trang đầu, và giữ đề xuất nếu tải lại thất bại.
- #85: ẩn và chặn thao tác tải tệp mới khi phiếu `closed`/`cancelled`, giữ upload cho `resolved` và tải xuống tệp cũ theo quyền/trạng thái quét. Hiển thị lỗi HTTP 409 khi phiếu đã khép lại; upload đã đặt chỗ metadata thành công trước khi đóng/hủy vẫn có thể hoàn tất sau đó.
- #83: giao diện web và ứng dụng thiết bị dùng token theme thay cho `[var(--...)]`; bỏ gradient, kính mờ, icon lấp lánh và bo góc lớn; đổ bóng còn hai mức; sửa nút xanh/đỏ khó đọc ở chế độ tối; thêm `DESIGN.md` (chờ duyệt), `ui-audit` và kiểm style trong CI.
- #81 (bổ sung): màn hình trợ lý ngừng hỏi lại khi lượt đang chờ trả về 401 hoặc 404.
- Công cụ đánh giá W6 chuyển từ Ollama sang API tương thích OpenAI (ADR 0011): tùy chọn `--ai-base-url` thay `--ollama`, khóa chỉ đọc từ `AI_API_KEY`.
- #102: backup chỉ báo hoàn tất sau khi writer phục hồi và APISIX nạp lại upstream; tránh API trả 502 do gateway giữ IP cũ. Lỗi phục hồi được ghi riêng, giữ archive đã hoàn chỉnh và trả mã lỗi thay vì báo OK sớm.
- #100: `up` dừng n8n trước import/publish để nạp lại workflow đã kích hoạt; `n8n-reload`/nghiệm thu restart không chạy lặp dependency. Nghiệm thu OTP làm mới token admin, ghi trạng thái dọn tài khoản thử và báo mã HTTP khi upstream không trả JSON.
- #99: tab hàng đợi có số đếm không còn kéo rộng trang trên điện thoại; giữ vùng cuộn tab riêng và tên truy cập cho trình đọc màn hình, kiểm sau khi số đếm tải xong.
- #98: migration 029 bổ sung hint/placeholder cho trường danh mục khi cài mới/nâng cấp, giữ giá trị doanh nghiệp đã tùy chỉnh; kiểm config apply lần đầu/lần hai không thay dữ liệu mẫu.
- #78: lưu kết quả chat bằng chữ ký dịch vụ nội bộ gắn với chủ sở hữu/lượt chat, tiếp tục áp dụng RLS; access token hết hạn giữa câu trả lời không còn làm mất kết quả và khóa hội thoại.
- #81: màn hình trợ lý tự thử lại việc tải lượt đang xử lý sau lỗi mạng với khoảng chờ tăng dần; mở lại ô gửi khi lượt hoàn tất và hủy request/timer khi rời trang.
- #80: hội thoại dài tiếp tục trả lời khi tóm tắt lỗi/rỗng bằng cửa sổ ngữ cảnh gần nhất; giữ lịch sử và checkpoint cũ để thử phục hồi ở lượt sau, giới hạn bản tóm tắt quá dài thay vì khóa hội thoại.
- W7-01 (#89): chặn backup/restore chạy đồng thời, không xóa bản sao trùng tên; tạm dừng writer để CSDL và tệp nhất quán; kiểm kế hoạch khôi phục và archive trước khi xóa dữ liệu, dừng khi SQL role lỗi.
- #74: Trợ lý không nhầm câu hỏi hướng dẫn hoặc yêu cầu hoãn tạo phiếu/công việc thành đề xuất ghi dữ liệu.
- Danh sách phiếu: header bảng sticky không còn đè lên phiếu mới nhất.
- #86: `up` đặt lại mật khẩu Mattermost của user demo đã tồn tại khi không khớp `MATTERMOST_DEMO_PASSWORD` (trước đây chỉ user tạo mới nhận mật khẩu của `.env`); `week4-stack` kiểm đăng nhập `agent.1`.
- #87: preset màu nhấn đạt WCAG 2.1 AA ở cả chế độ sáng và tối: nút chính cam/vàng/xanh lá/nâu đậm hơn để chữ trắng ≥ 4,5:1, mỗi preset có màu chữ nhấn riêng (trước đây chữ trên nền tint vẫn dùng xanh dương mặc định), hover ở chế độ tối đậm hơn thay vì sáng hơn.

### Thêm
- #90 (hardening, chưa nghiệm thu trên APISIX/máy chủ thật): header bảo mật ở gateway với CSP report-only; PostgREST trả lỗi tối thiểu (bỏ `details`/`hint`, client đang đọc hai trường này sẽ không còn nhận được); kiểm tự động cổng loopback và ảnh ghim; công cụ tạo realm công khai và mẫu reverse proxy HTTPS.
- #90 (secret preflight): `DXDESK_DEPLOYMENT=local|public`, kiểm secret/URL và ưu tiên biến shell trước ghi bootstrap/Docker trong `up`; kiểm thử guard và runner cô lập. Public vẫn bị chặn dù secret hợp lệ vì bootstrap localDemo chưa public-safe; hardening Internet còn chờ nhóm. Không tự xoay mật khẩu volume cũ. CI chạy thêm kiểm thử này.
- W7-03/04 (#91, #92): hướng dẫn theo vai trò với ảnh demo, vận hành và kiến trúc; runner hồi quy tuần tự ghi SHA/host/kết quả và lọc bí mật; CI cài mới `full`/`demo-light`, kiểm mở lại phiếu và Wiki; nghiệm thu nhập CSV trên Keycloak bằng người dùng dùng một lần. Chưa gắn thẻ v1.0.0.
- #88: người tạo phiếu có thể báo “Chưa khắc phục được” trong 7 ngày kể từ lần giải quyết gần nhất, kèm lý do 5–2000 ký tự; giữ kỹ thuật viên và SLA, ghi timeline/outbox, kiểm quy tắc ở API lẫn PostgreSQL qua migration 028.
- #97: lớp định hướng Trợ lý AI theo 6 chủ đề IT với cấu hình/ví dụ và bộ đánh giá độc lập; hỏi tiếp theo ngữ cảnh, phản hồi ngoài phạm vi có kiểm soát.
- #97: nhập giọng nói tiếng Việt và đọc phản hồi có tạm dừng/tiếp tục, giữ prompt khi đổi chế độ; trạng thái chờ hiện Thinking và có thể dừng từ bước chuẩn bị gửi.
- W7-01: `node scripts/dxdesk.mjs backup` / `restore <thư-mục> --xac-nhan` (`make backup`, `make restore`) sao lưu CSDL DX-Desk, Keycloak, n8n, Mattermost, Wiki.js, Metabase cùng vai trò PostgreSQL và volume SeaweedFS; manifest SHA-256, kiểm dung lượng trước khi ghi, giữ `BACKUP_KEEP` bản (mặc định 7) trong `BACKUP_DIR`, nhật ký `backup.log`. Runbook, lịch cron/Task Scheduler và giới hạn khôi phục trong `docs/cai-dat.md`; kiểm thử `tests/backup.test.mjs`.
- #74: Trợ lý AI lưu hội thoại riêng theo người dùng trong PostgreSQL; tạo, đổi tên, xóa và tiếp tục trò chuyện sau khi tải lại trang. Duy trì ngữ cảnh qua nhiều lượt bằng bộ nhớ tóm tắt, phân trang lịch sử, dừng phản hồi đang sinh và hiển thị Markdown. Đề xuất tạo phiếu/công việc vẫn yêu cầu xác nhận và được lưu cùng hội thoại.
- W6-15: `scripts/import-nhan-vien.mjs` (lệnh `node scripts/dxdesk.mjs import-nhan-vien`, `make import-nhan-vien`) nhập nhân viên từ CSV vào Keycloak — mặc định chạy thử, `--thuc-hien` tạo người dùng với mật khẩu tạm ngẫu nhiên bắt đổi lần đầu, gán realm role, đưa Agent/Manager vào nhóm qua `POST /api/system/roster`; chạy lại không tạo trùng, báo lỗi theo dòng. Tệp mẫu `config/doanh-nghiep/nhan-vien.mau.csv`, 50 nhân viên giả lập `nhan-vien.gia-lap-50.csv`, kiểm thử `tests/import-nhan-vien.test.mjs`.

## [0.5.0] - 2026-11-17

### Thêm
- W5-08: Wiki.js 2.5.315 trong hồ sơ `full`/`demo-light`, đăng nhập bằng Keycloak (client `wikijs`, OIDC, nhóm theo vai trò), cấu hình tự động bằng `scripts/setup-wiki.mjs`; 6 bài tri thức CC BY 4.0 và trang chủ mục lục (`docs/wiki/home.md`, tránh màn "Welcome to your wiki" khi vào `/`) trong `docs/wiki/`.
- W5-08: migration 012 — bài tri thức, ánh xạ danh mục → bài, lượt "Đã tự xử lý được" (RLS chỉ chủ sở hữu đọc) và view `reporting.self_service_weekly` cho Metabase; endpoint `GET /api/categories/:id/articles`, `POST /api/self-service`; biểu mẫu tạo phiếu hiện bài gợi ý theo danh mục.
- W5-10: migration 017 — `ticket_events.actor_type` nhận thêm `ai`; view `reporting.automation_weekly` (bước xử lý theo tuần của người/hệ thống/AI, tỷ lệ thao tác thủ công) cấp cho `reporting_reader`; dashboard Metabase thêm thẻ "Bước xử lý theo tác nhân theo tuần (H-P-D-I)".
- W5-02: migration 018 + policy 003 — luồng duyệt đề nghị thiết bị `pending → approved → preparing → handed_over` (hoặc `rejected`) qua RPC `transition_device_request`; quản lý trực tiếp là Manager cùng đơn vị (thuộc tính Keycloak `department` trong JWT, `scripts/setup-directory.mjs`); RLS theo người đề nghị / đơn vị / IT; lịch sử `device_request_events`; outbox + workflow n8n `device-request` báo Mattermost chỉ bằng ID.
- W5-01: ứng dụng 2 "Xin cấp thiết bị" (`apps/device-request`, React) tại `/thiet-bi/` — biểu mẫu đề nghị, màn duyệt của quản lý, hàng chờ IT, lịch sử; gọi PostgREST qua APISIX bằng token người dùng, client Keycloak `dxdesk-device` (PKCE), dùng chung phiên với DX-Desk; gỡ client thử nghiệm `appsmith`.
- W5-03: migration 019 — biên bản bàn giao thiết bị PDF (PDFKit, phông Noto Sans nhúng) sinh khi bàn giao, lưu SeaweedFS, tải bằng URL ký 120 giây qua `POST /api/device-requests/:id/handover-url`; nút "Tải biên bản (PDF)" trong ứng dụng 2.
- W5-04: JSON-LD/DCAT thật từ Service Desk API tại `/ld/catalog`, `/ld/services/{code}`, `/ld/request-types/{code}`, `/ld/device-types/{code}` (công khai, chỉ `GET`/`HEAD`, `application/ld+json`); migration 020 thêm bảng tham chiếu `private.device_types`, `private.linked_datasets` và hai hàm `SECURITY DEFINER` chỉ cấp cho `api_login`; route APISIX `linked-data` có giới hạn tần suất. Mẫu tĩnh chỉ còn là dự phòng khi không có stack.
- Kiểm thử W5-04: unit test dùng `jsonld` (BSD-3-Clause, devDependency) `expand()` tài nguyên, integration với PostgreSQL thật, `gateway-test.mjs` kiểm `/ld/catalog` không cần token và có rate limit.
- Kiểm thử: integration W5-08 (API + PostgREST thật), `tests/setup-wiki.test.mjs`, nghiệm thu stack `tools/testing/week5-wiki.mjs`.
- W5-05/06/07 (#38): bộ sinh dữ liệu giả lập 6–8 tuần có kịch bản VPN và tự đối chiếu KPI (dữ liệu CC0-1.0, migration 013); Metabase OSS v0.64.3 trong hồ sơ `full` với dashboard Manager nhúng ký tại `/bao-cao`; trang danh mục dữ liệu công khai hiển thị JSON-LD và DCAT; nghiệm thu `tools/testing/week5-metabase.mjs`.

### Thay đổi
- Giao diện web: trang chi tiết và trang tạo phiếu tách thành component con, dùng chung `Button`/`FormField`; thêm `Toast`, `Modal`, `Skeleton`; các trang tải theo kiểu lazy (skeleton trong vùng nội dung, có màn "Không thể tải trang" khi chunk cũ không còn sau lần cập nhật).
- Trang tạo phiếu tự lưu bản nháp trong trình duyệt theo từng người dùng (lưu khi rời trang, xoá khi gửi phiếu hoặc đăng xuất); danh sách phiếu đồng bộ từ khoá, bộ lọc và số trang với URL.
- Ứng dụng 2 "Xin cấp thiết bị": giao diện đồng bộ với DX-Desk, nút chuyển sáng/tối dùng chung thiết lập, thanh tiến trình có số bước.
- Dark mode: màu chữ trạng thái của ứng dụng 2 và màu tint/viền nhấn của web tối theo nền để đủ tương phản.
- W5-11 (#39): 6 bài tri thức Wiki.js và tài liệu thống nhất theo bối cảnh doanh nghiệp (bài LMS đổi thành "Phần mềm nghiệp vụ nội bộ"), migration 016.

### Tài liệu (tuần 5)
- QĐ-7: ADR 0010 chốt ngày 12/11 nơi chạy bản Internet — thuê VPS 4 vCPU/8 GB, dự phòng Cloudflare Tunnel; tên miền chọn sau khi thuê VPS.
- W4-10 hủy (12/11): DX-Desk chỉ phục vụ doanh nghiệp, không khảo sát Trung tâm CNTT của trường. Tài liệu khảo sát đổi thành `docs/tham-so-du-lieu-gia-lap.md`, giữ tham số giả định của đội.
- `THIRD-PARTY-NOTICES.md`: Wiki.js, Mattermost Team Edition, Metabase OSS chuyển từ mục PoC sang thành phần sản phẩm.
- ADR 0008, `cai-dat.md`, `tai-nguyen.md`, hợp đồng API/OpenAPI và kịch bản demo cảnh 1 cập nhật theo W5-08.
- W5-09: kịch bản demo tuần 5 cảnh 1–3 có ứng dụng 2 (`docs/demo-tuan-5.md`): SSO sang `/thiet-bi/`, luồng đề nghị → duyệt → bàn giao có biên bản PDF, báo cáo `/bao-cao` và danh mục `/du-lieu`.
- W5-09: đo lại RAM ba lượt khi đã có ứng dụng 2 (`demo-light` 3,22 GiB, `full` 4,60 GiB đỉnh, ứng dụng 2 ~20 MiB) trong `tai-nguyen.md`; ADR 0010 cập nhật bảng ước lượng.

### Tài liệu
- W4-09: bảng RAM theo dịch vụ cho hồ sơ `demo-light` và `full` trên máy dev 16 GB (số đo tạm), đầu vào TN-05 vòng 2 (`docs/tai-nguyen.md`).
- W4-04: ADR 0008 ghi Mattermost Team Edition 12.0.1 đã chạy runtime trong CI và kết quả kiểm giấy phép image; kịch bản demo tuần 4 (`docs/demo-tuan-4.md`).
- W4-10: tham số giả định của đội cho bộ sinh dữ liệu (nay ở `docs/tham-so-du-lieu-gia-lap.md`).

## [0.1.0] - 2026-11-02

### Thêm
- W2-06: bảy bảng nghiệp vụ, dữ liệu tham chiếu, RLS dùng chung, audit tạo ticket, migration ledger/checksum.
- W2-07: API NestJS/TypeScript, JWT Keycloak/JWKS, transaction claims và kiểm thử TN-02 bằng PostgreSQL/PostgREST thật.
- W2-08: web React/Vite/Tailwind, OIDC PKCE, danh sách/tạo/chi tiết yêu cầu và trang xin thiết bị tối thiểu.
- Route APISIX cho web/API, audience mapper, Dockerfile ứng dụng và lệnh vận hành Windows bằng Node.
- Script nghiệm thu stack, kiểm tra n8n restart và công cụ đo RAM/tốc độ Ollama TN-05.
- ADR 0002–0006, OpenAPI, tài liệu dữ liệu/cài đặt/demo và kế hoạch tuần 2 có checklist.
- CI build/test thực cho API/web, job TN-02 và nghiệm thu stack. Kết quả CI cần chạy trên GitHub sau push.
- W3-01/02/09: máy trạng thái ticket 8 trạng thái với `PATCH /api/tickets/:id/status`, Poka-yoke (Critical chỉ Manager, access vào pending_approval, trường bắt buộc theo danh mục, resolution note) ở cả API và DB; test RLS/máy trạng thái trong CI.
- W3-03: lưu `sla_due_at` lúc tạo, cộng dồn thời gian chờ người dùng, reopen giữ hạn gốc.
- W3-04/05: form tạo ticket có trường động theo danh mục và tệp đính kèm, màn chi tiết có dòng thời gian, kết quả xử lý và nút chuyển trạng thái theo vai trò.
- W3-06: đính kèm quét ClamAV trước khi lưu SeaweedFS, tải tệp bằng URL ký HMAC hạn 120 giây (ADR 0007, 0009); migration 004, 006, 007.
- W3-07: APISIX kiểm JWT RS256/issuer/audience bằng public key đồng bộ từ Keycloak, rate limit cho `/api` và `/rest`; realm OTP tùy chọn.
- W3-08: PoC TN-04 cho Wiki.js, Mattermost Team Edition và Metabase OSS (ADR 0008), có job CI runtime riêng.
- CI 12 job, gồm nghiệm thu stack thật với browser OTP, EICAR và khởi động lần hai bằng `make up`.
- W4: outbox sự kiện bền vững có lease, tối đa 8 lần thử rồi quarantine, replay bằng `scripts/replay-outbox.mjs`; workflow n8n `ticket-events`/`ticket-sla` (#12).
- W4: định tuyến tự động theo team, roster đồng bộ từ Keycloak, Agent nhận phiếu bằng `POST /tickets/:id/claim`, `expected_version` chống ghi đè; migration 008–011 (#12).
- W4: nhắc SLA ở 80% và đánh dấu `sla_breached`, thông báo vào kênh Mattermost riêng của nhóm hỗ trợ (#12).
- W4: bảng việc Agent `/work-queue` và hàng đợi phê duyệt Manager `/approvals`; endpoint service `/system/*` dùng client `dxdesk-automation` và guard riêng (#12).
- W4: seed dữ liệu tổng hợp `scripts/seed-synthetic.mjs` (mặc định dry-run) và đo tài nguyên `scripts/benchmark-stack.mjs`; kiểm thử `week4-stack`/`week4-browser` (#12).
- Giao diện web mới: header/sidebar, trang danh sách và chi tiết phiếu, chủ đề sáng/tối tùy chỉnh.

### Sửa
- Sau review: bảo vệ trạng thái khởi tạo, trường động, SLA và kết quả xử lý trên cả API/PostgREST; giữ note từng lần resolve và hiển thị dữ liệu trên chi tiết.
- Sửa Filer listener, ghi intent upload trước PUT và DELETE bù trừ khi lỗi; thêm nghiệm thu ClamAV/SeaweedFS thật trong stack test.
- Dùng chung runner cho Make/Node, sửa mount OTP và dữ liệu kiểm thử native SSO.
- Vá body-parser/multer bằng override có lockfile; thêm audit production trong CI. Xem docs/sec-dev-fixes.md.
- Lấy JWKS trước khi bật PostgREST; quoting thông tin role/database bằng biến psql.
- Kiểm issuer/exp ở pre-request PostgREST để đồng nhất với API.
- Restart APISIX sau mỗi lần `up` để cổng không giữ IP cũ của container api (flake CI #10).
- Giữ mã lỗi 4xx của client thay vì trả 500, chặn tệp vượt giới hạn kích thước ở cả cổng và API (#12).
- Gateway chỉ công khai webhook hello PoC; webhook nghiệp vụ chỉ gọi trong mạng Compose và kiểm secret (#12).
- Chủ đề, bố cục responsive và điều khiển truy cập được (aria) trên web (#12).
- Browser smoke khớp giao diện mới: trường động theo danh mục, nút gửi, chọn loại thiết bị (#13).

### Nền tảng có sẵn
- Khung kho mã: giấy phép Apache-2.0, REUSE, README, CONTRIBUTING, mẫu Issue và pull request.
- Docker Compose Tầng 1: Keycloak, APISIX (standalone), PostgreSQL, PostgREST, SeaweedFS, ClamAV, n8n; `Makefile` với `make up`, `down`, `reset`.
- Realm Keycloak `dxdesk` với ba vai trò Employee/Agent/Manager, người dùng mẫu và ba client.
- Nạp tự động workflow n8n mẫu khi khởi chạy.
- GitHub Actions: `reuse lint` và kiểm tra Docker Compose.
- `scripts/check-apisix.sh` và job CI `kiểm tra apisix.yaml`: nạp `apisix.yaml` bằng image APISIX, báo lỗi nếu thiếu `#END`, sai cú pháp, sai schema route hoặc route không được nạp.
- ADR 0001 (APISIX standalone).

[Chưa phát hành]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/compare/v0.1.0...v0.5.0
[0.1.0]: https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.1.0
