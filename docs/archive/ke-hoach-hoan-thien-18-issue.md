<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# Kế hoạch hoàn thiện 18 issue mở và cài đặt E2E

Lập ngày 29/11/2026.

Cập nhật ngày 29/11/2026, sau khi [PR #101](https://github.com/TLU-OpenCoreSQN/dx-desk/pull/101) được gộp.

| Mốc đối chiếu | Giá trị |
|---|---|
| `origin/main` | `95861e2`, đã gồm PR #101 |
| Nhánh làm việc | `develop-quyennnv`, commit `496a1a4` (đã gộp `95861e2`) |
| Nhánh giao diện | `origin/feature/enterprise-ui-lockdown`, commit `4c81fdc` |
| Issue | Trong 18 issue: 10 đã đóng, **8 còn mở**: #79, #82, #83, #84, #85, #90, #92, #93 |

**Cách đọc.** [Mục 0](#0-trạng-thái-thực-hiện) là trạng thái mới nhất. Các mục 1–9 là kế hoạch lập **trước khi triển khai**: phần "hiện trạng", "nguyên nhân" và đoạn mã mẫu mô tả mã tại `496a1a4`, không phải mã bây giờ. Chỗ nào khác với mục 0 thì lấy mục 0. Số ngày công là ước lượng ban đầu.

## Mục lục

0. [Trạng thái thực hiện](#0-trạng-thái-thực-hiện)
1. [Tổng quan](#1-tổng-quan)
2. [Lộ trình và thứ tự phụ thuộc](#2-lộ-trình-và-thứ-tự-phụ-thuộc)
3. [Quy ước chung](#3-quy-ước-chung)
4. [Nhóm A: 10 issue đã đóng](#4-nhóm-a-10-issue-đã-đóng)
5. [Nhóm B: 4 lỗi chưa sửa](#5-nhóm-b-4-lỗi-chưa-sửa)
6. [Nhóm C: 4 việc còn lại](#6-nhóm-c-4-việc-còn-lại)
7. [Cài đặt môi trường test và E2E](#7-cài-đặt-môi-trường-test-và-e2e)
8. [Ma trận kiểm thử](#8-ma-trận-kiểm-thử)
9. [Rủi ro và quyết định cần chốt](#9-rủi-ro-và-quyết-định-cần-chốt)
10. [Checklist tổng](#10-checklist-tổng)

---

## 0. Trạng thái thực hiện

Cập nhật cuối ngày 29/11/2026. Mã ở `develop-quyennnv`, commit `5856c53` (trước commit cập nhật tài liệu này).
**Đã commit trên máy, chưa push, chưa có PR, chưa có CI trên GitHub, chưa nghiệm thu trên stack thật** (máy chưa có Docker).
Vì vậy **chưa issue nào trong 8 issue còn mở đủ điều kiện đóng**.

### 0.1. Theo issue

| Issue | Trạng thái | Đã làm | Còn lại |
|---|---|---|---|
| #79 | Xong ở local | Xác nhận lại trả kết quả cũ; web đồng bộ trạng thái; sửa lỗi mất thông báo khi đề xuất vẫn chờ | E2E trên stack, PR, review |
| #82 | Xong ở local | GET không khóa, không ghi | Index 032 (không bắt buộc) chưa làm vì chưa kiểm `EXPLAIN`; PR, review |
| #84 | Xong ở local | API, migration 031, test, tài liệu; sửa mã mong đợi trong spec E2E (400 cho rỗng, 422 cho thiếu hoặc ngắn) | E2E và n8n trên stack, PR, review |
| #85 | Xong ở local | API, migration 030, web, test | E2E trên stack, PR, review. Sau 409 web chưa tự tải lại phiếu |
| #90 | Phần lớn đã làm, **chưa nghiệm thu trên hạ tầng thật** | Chặn secret mẫu; header gateway; `/rest` bỏ `details`/`hint`; tạo realm công khai; mẫu proxy HTTPS; kiểm cổng và ảnh tự động | Chạy APISIX và Keycloak thật; quét cổng từ máy ngoài; chuyển CSP sang chặn; `up` vẫn từ chối `public`; nhóm chốt token và rủi ro `/rest` |
| #83 | Làm ở local, **làm riêng với nhánh của Enrique** | Token, bỏ trang trí, `DESIGN.md`, công cụ rà, sửa lỗi tương phản và cuộn ngang | Duyệt thiết kế; kiểm bàn phím; chụp lại ảnh hướng dẫn; browser trên stack; giải quyết xung đột (xem 0.3) |
| #92 | **Chưa chạy** | Thêm bài `e2e` vào `regression.mjs` | Toàn bộ hồi quy trên SHA phát hành và cài máy sạch |
| #93 | **Chưa phát hành** | [Bản nháp](../phat-hanh-v1.0.0.md) | Version, CHANGELOG, tag, Release, milestone, theo quyết định của đội |

Ngoài 8 issue trên:

- **Công cụ đánh giá W6** đã chuyển từ Ollama sang API tương thích OpenAI; ca test fail trước đây đã hết. Chưa chạy với API thật.
- **Hậu kiểm #81:** vòng hỏi lại giờ dừng khi gặp 401 hoặc 404 (test fail trước khi sửa, đạt sau khi sửa).
- **Hậu kiểm #80, #88:** thêm ca hai lượt dài tối đa (ngữ cảnh không quá khoảng 60.000 ký tự) và ca giải quyết lần hai. Cả hai đạt, không cần sửa mã.

### 0.2. Kết quả kiểm trên `5856c53`

| Bài | Kết quả |
|---|---|
| Unit API / web / thiết bị / trợ lý | 86/86, 272/272, 30/30, 35/35 |
| `node --test tests/*.test.mjs` | 166/166 |
| Integration (PostgreSQL 17 và PostgREST thật; ClamAV, SeaweedFS giả lập) | 49/49 |
| Migration runner | 6/6 |
| Trình duyệt với dữ liệu giả | 15/15 |
| `ui-audit` (dữ liệu giả) | 158 lượt: 0 lỗi tương phản chữ, 0 cuộn ngang trang, 0 nút không tên, 0 lỗi trang |
| Build web và thiết bị, `npm run check`, `config validate` | Đạt |
| REUSE | 396/396 file |
| `npm audit` mức high (api, web, device-request, tools/testing) | 0 lỗ hổng |
| E2E Playwright | **Chỉ liệt kê được 3 ca, chưa chạy** |
| `gateway-test`, `check-apisix.sh`, mọi script nghiệm thu stack | **Chưa chạy** (cần Docker) |

**Rủi ro lớn nhất khi push:** cấu hình `global_rules` của APISIX và các spec E2E chưa từng chạy trên dịch vụ thật. Nếu CI đỏ, xem hai chỗ này trước.

### 0.3. Việc cần người, hạ tầng hoặc quyết định

| # | Việc | Ai | Vì sao chưa làm được |
|---|---|---|---|
| 1 | Báo `Enrique-Nguyen` và chốt bản giao diện nào được giữ | Cả đội | Gộp thử với `origin/feature/enterprise-ui-lockdown` (`4c81fdc`) giờ cho **47 file xung đột** (riêng `main` với nhánh đó là 4). Theo lựa chọn ngày 29/11, #83 được làm trên nhánh hiện tại, không lấy mã của Enrique |
| 2 | Cài WSL2 và Docker Desktop (mục [7.4](#74-cài-docker-cho-tầng-3)), hoặc push để CI chạy | `itsthquyen` | Cần quyền quản trị; push chưa được yêu cầu |
| 3 | Push, mở PR, review, CI | `itsthquyen` | Việc công khai |
| 4 | Duyệt `DESIGN.md`; kiểm bàn phím và trình đọc màn hình; chụp lại ảnh trong `huong-dan-su-dung.md` trên stack thật | Nhóm | Cần người duyệt và stack |
| 5 | Chốt: token 900 giây; chấp nhận thông báo lỗi `/rest`; bản Internet có thuộc v1.0.0 | Cả đội | Quyết định của nhóm |
| 6 | Walkthrough tài liệu (#91) và thử giọng thật (#97) | Người không viết tài liệu, thiết bị thật | Không tự động được |
| 7 | Cài máy sạch độc lập (#92) | Thành viên khác, máy khác | Gate yêu cầu người và máy khác |
| 8 | Gắn thẻ và phát hành (#93) | Cả đội đồng ý | Công khai, khó hoàn tác |

---

## 1. Tổng quan

| Issue | Nội dung ngắn | Người được giao | Tình trạng | Còn lại | Đợt |
|---|---|---|---|---|---|
| #78 | Token hết hạn giữa lượt trợ lý | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #79 | Xác nhận lại đề xuất báo hết hạn | itsthquyen | Chưa sửa | 1 ngày | 2 |
| #80 | Tóm tắt lỗi làm hỏng hội thoại | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #81 | Trợ lý kẹt "đang trả lời" | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #82 | GET hội thoại lấy khóa ghi | itsthquyen | Chưa sửa | 1 ngày | 2 |
| #83 | Thiết kế lại giao diện | Enrique-Nguyen | Đang làm trên nhánh riêng | 3–5 ngày | 3 |
| #84 | API nhận lý do rỗng | itsthquyen | Chưa sửa | 1–1,5 ngày | 2 |
| #85 | Tải tệp vào phiếu đã đóng/hủy | itsthquyen | Chưa sửa | 1 ngày | 2 |
| #88 | Báo "chưa khắc phục" | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #90 | Siết cấu hình trước v1.0.0 | itsthquyen | Làm một phần | 3–4 ngày | 4 |
| #91 | Tài liệu | vansec0812 | Đã đóng (PR #101) | Xác nhận walkthrough | 1 |
| #92 | Hồi quy và cài máy sạch | vansec0812 | Mới nghiệm thu source PR | 1–2 ngày | 5 |
| #93 | Phát hành v1.0.0 | Enrique-Nguyen | Chưa làm | 1 ngày | 5 |
| #97 | Giọng nói và chủ đề IT | vansec0812 | Đã đóng (PR #101) | Xác nhận thử giọng thật | 1 |
| #98 | Cài mới thiếu gợi ý trường | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #99 | Cuộn ngang trên điện thoại | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #100 | Workflow khi up/reload, dọn fixture | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |
| #102 | APISIX giữ IP cũ sau backup | vansec0812 | Đã đóng (PR #101) | Hậu kiểm | 1 |

**Phân công.** `itsthquyen` phụ trách 5 issue: #79, #82, #84, #85, #90. Với issue của người khác, tài liệu này chỉ nêu cách kiểm và phần còn thiếu. Hãy hỏi người được giao trước khi sửa mã của họ.

---

## 2. Lộ trình và thứ tự phụ thuộc

```mermaid
flowchart TD
  P0[Đợt 0: môi trường và baseline] --> P1[Đợt 1: hậu kiểm PR 101 đã gộp]
  P1 --> P2[Đợt 2: sửa 85, 84, 82, 79]
  P2 --> P3[Đợt 3: giao diện 83]
  P3 --> P4[Đợt 4: hardening 90]
  P4 --> P92[Đợt 5: hồi quy 92 trên SHA phát hành]
  P92 --> P93[Phát hành 93]
```

Lý do của thứ tự này:

| Ràng buộc | Chi tiết |
|---|---|
| PR #101 đã gộp | Nhóm B làm trên `main` mới. Migration đã dùng đến **029**. |
| Nhóm B và #83 đụng nhau | Nhánh giao diện sửa `AttachmentPanel.tsx`, `TicketWorkflowActions.tsx`, `AssistantPage.tsx`, `AssistantTurn.tsx`, `TicketDetailPage.tsx`, `controllers.ts`, `dto.ts`, `integration.mjs`. |
| #83 đụng `main` | Gộp thử cho **4 file xung đột**: `TicketQueueView.tsx`, `AssistantPage.tsx`, `AssistantTurn.tsx`, `tools/testing/check-config.mjs`. |
| #92 chạy cuối | #92 yêu cầu chạy trên đúng SHA sẽ gắn thẻ. Đổi mã sau đó thì phải chạy lại. |

Đợt 1 không chặn đợt 2: hậu kiểm có thể làm song song.

Đề xuất làm nhóm B trước #83 vì các bản sửa nhỏ, dễ review. Nếu nhóm quyết định gộp #83 trước, người làm nhóm B phải rebase và cập nhật selector trong test. Cần báo `Enrique-Nguyen` để chốt thứ tự (mục [9](#9-rủi-ro-và-quyết-định-cần-chốt)).

**Ước lượng thô cho 8 issue còn mở:** #79, #82, #84, #85 khoảng 4–4,5 ngày; #90 3–4 ngày; #83 3–5 ngày; #92 và #93 2–3 ngày. Tổng khoảng 12–16,5 ngày công, chưa gồm hậu kiểm và cài môi trường. Số cho #83 được ước lượng trước khi chi tiết hóa mục #83, cần `Enrique-Nguyen` ước lượng lại. Phần của `itsthquyen` khoảng 7–8,5 ngày, cộng 1 ngày cài môi trường và E2E.

---

## 3. Quy ước chung

### 3.1. Nhánh

| Việc | Nhánh đề xuất | Tách từ |
|---|---|---|
| #85 | `fix/attachment-terminal-status` | `main` (`95861e2` trở đi) |
| #84 | `fix/status-reason-required` | như trên |
| #82 | `fix/assistant-read-no-lock` | như trên |
| #79 | `fix/assistant-confirm-retry` | sau #82 (cùng file) |
| #90 | `feature/w7-hardening` | `main` sau đợt 2 và 3 |
| E2E | `feature/w7-e2e-playwright` | `main` |

### 3.2. Số migration

Không sửa migration đã áp dụng. Script migration kiểm checksum và sẽ dừng nếu file cũ đổi. Mỗi file chạy trong một transaction (`--single-transaction`), nên **không dùng `CREATE INDEX CONCURRENTLY`**.

| Số | Dùng cho |
|---|---|
| 028, 029 | Đã có trên `main` (PR #101) |
| 030 | #85 |
| 031 | #84 |
| 032 | #82 |

Số cuối cùng theo thứ tự gộp. Nếu PR khác gộp trước, đổi số trước khi merge. Issue #82 đề xuất số 028 nhưng số này không còn trống.

### 3.3. Mã lỗi SQLSTATE

Đã dùng: 45001–45007 và 45011–45015. Đề xuất **45008** cho #84, **45009** cho #85. Mỗi mã mới phải có ánh xạ trong `workflowExceptionForCode` (`apps/api/src/controllers.ts`) để client không thấy thông báo PostgreSQL thô.

### 3.4. Định nghĩa "xong" cho mỗi issue

- [ ] Viết test tái hiện lỗi và thấy test **fail** trước khi sửa.
- [ ] Sửa xong, test mới và test cũ đều đạt.
- [ ] Quy tắc nghiệp vụ khớp ở API, CSDL (cả đường PostgREST) và web.
- [ ] Cập nhật `docs/api/contract.md`, `openapi.yaml`, `CHANGELOG.md` khi hành vi API đổi.
- [ ] File mới có header SPDX hoặc khai báo trong `REUSE.toml`.
- [ ] PR có `Closes #N`, CI xanh, được người khác duyệt.

---

## 4. Nhóm A: 10 issue đã đóng

### 4.0. Hậu kiểm sau khi gộp

PR #101 đã gộp vào `main` ngày 29/11 (`95861e2`) và 10 issue đã đóng. Phần dưới **không phải việc sửa mới**, mà là danh sách kiểm lại trước khi phát hành, dùng cho #92.

**Mức độ đã xem:** đã đọc phần mã chính của #78, #80, #81 và migration 028 của #88. Với #91, #97, #98, #99, #100, #102 mới dựa vào commit, danh sách file và mô tả PR.

**Cách làm:**

1. Chạy tầng 0–2 trên `main` (mục [7](#7-cài-đặt-môi-trường-test-và-e2e)).
2. Chạy tầng 3 khi đã có Docker.
3. Tick các mục bên dưới. Mục nào fail thì **tạo issue mới** hoặc mở lại issue cũ.
4. Hỏi nhóm về walkthrough của #91 và thử giọng thật của #97. Khi lập kế hoạch, hai việc này chưa làm; sau khi issue đóng **chưa kiểm lại**. Nếu vẫn thiếu, tạo issue theo dõi.

### #78 — Token hết hạn giữa lượt trả lời

- **Nguyên nhân:** `finishTurn` ghi kết quả bằng token của người dùng. Lượt trả lời có thể dài hơn thời hạn còn lại của token, nên nhận 401 và lượt kẹt ở `pending` tới khi hết lease 5 phút.
- **Cách đã sửa:** thêm `POST internal/assistant-sessions/:id/turns/:turnId/finish`. Endpoint không dùng JWT mà dùng HMAC gắn với chủ sở hữu, hội thoại, lượt và nội dung kết quả. RLS vẫn áp dụng. Commit `8704643`.
- **Cần kiểm lại:**
  - [ ] Gọi `/internal/...` qua gateway `localhost:9080` không tới được API. Route `/api/*` không khớp đường dẫn này, nên nó phải rơi xuống route `web`.
  - [ ] Container `api` không mở cổng ra máy chủ.
  - [ ] Sai owner, sai chữ ký hoặc sửa payload đều bị 403.
  - [ ] Gọi lại cùng kết quả thì thành công; kết quả khác cho lượt đã kết thúc thì 409.
  - [ ] HMAC không có thời hạn. Việc chỉ hoàn tất được lượt đang `pending` giới hạn khả năng phát lại; ghi nhận điều này khi hậu kiểm.
- **Nghiệm thu E2E:** tạm giảm `accessTokenLifespan` của realm thử xuống khoảng 60 giây, hỏi câu cần gọi công cụ, kiểm tra lượt thành `complete` và gửi tiếp được ngay. Trả lại giá trị 900 sau khi thử.

### #80 — Tóm tắt thất bại làm hỏng hội thoại

- **Nguyên nhân:** tóm tắt rỗng hoặc dài quá 12.000 ký tự thì ném lỗi, `summarized_through` không tăng, nên mọi lượt sau đều lỗi.
- **Cách đã sửa:** cắt bản tóm tắt ở 12.000 ký tự. Khi tóm tắt lỗi thì bỏ lượt cũ nhất, chỉ giữ cửa sổ gần đây, giữ checkpoint cũ để thử lại. Commit `ce8cc2b`.
- **Cần kiểm lại:**
  - [ ] Người dùng bấm dừng thì vẫn dừng, không rơi vào nhánh dự phòng.
  - [ ] Vòng cắt dừng khi còn 2 lượt. Thêm ca 2 lượt cuối rất dài (mỗi lượt gần 8.000 ký tự hỏi và 16.000 ký tự trả lời, cộng bản nhớ 12.000) để xem ngữ cảnh gửi đi lớn nhất là bao nhiêu và mô hình có nhận được không.
- **Test:** `node --test apps/assistant/context.test.mjs` với mock trả rỗng, trả 13.000 ký tự và ném lỗi. Gọi **hai lượt liên tiếp** để chắc chắn lượt sau không hỏng.

### #81 — Màn hình trợ lý kẹt "đang trả lời"

- **Nguyên nhân:** effect hỏi lại chỉ chạy lại khi `turns` đổi. Một lần lỗi mạng làm ngừng hỏi.
- **Cách đã sửa:** vòng lặp tự hẹn lần sau, backoff 1,5 → 3 → 6 → 12 giây, dừng khi rời trang. Commit `ce8cc2b`.
- **Cần kiểm lại:**
  - [ ] Với 404 (hội thoại bị xóa ở tab khác) vòng lặp vẫn hỏi mãi. Cân nhắc dừng khi gặp 404 hoặc 401; nếu cần, ghi thành issue phụ.
  - [ ] Thông báo lỗi tự mất khi hỏi lại thành công.
- **Nghiệm thu E2E:** mở hội thoại đang `pending`, chặn `GET /api/assistant-sessions/:id` vài lần bằng `page.route`, bỏ chặn, kiểm tra ô gửi mở lại.

### #88 — Người tạo phiếu báo "chưa khắc phục"

- **Quy tắc đã chốt 28/11:** trong 7 ngày kể từ lần giải quyết gần nhất, giữ kỹ thuật viên và hạn SLA, lý do 5–2000 ký tự, không mở lại phiếu đã đóng.
- **Cách đã sửa:** migration 028 bật `requester_allowed` cho cạnh `resolved → in_progress` và thêm trigger `guard_requester_reopen` (45006 thiếu lý do, 45007 quá hạn, 42501 nếu đổi phân công hoặc SLA). Commit `3b406e8`.
- **Cần kiểm lại:**
  - [ ] Ca biên: 6 ngày 23 giờ được, quá 7 ngày bị chặn, cả API lẫn PostgREST.
  - [ ] Giải quyết lần hai thì hạn 7 ngày tính từ lần mới nhất.
  - [ ] Người tạo đồng thời là Agent/Manager đi theo luật của staff (đúng với điều kiện `NOT private.is_staff()`).
  - [ ] SLA giữ hạn cũ nên phiếu mở lại có thể quá hạn ngay. Đây là hành vi đã chốt, cần có trong hướng dẫn.
- **E2E:** `node tools/testing/requester-reopen.mjs` (script có từ PR #101).

### #91 — Tài liệu sử dụng, vận hành, kiến trúc

- **Đã có từ PR #101:** `docs/huong-dan-su-dung.md`, `docs/van-hanh.md`, `docs/kien-truc.md`, 4 ảnh, cập nhật `docs/README.md`.
- **Còn thiếu trước khi gộp (chưa kiểm lại sau khi issue đóng):** tiêu chí "một thành viên khác làm theo được hết thao tác mà không phải hỏi".
- **Cách làm:**
  1. Người không viết tài liệu làm theo từng vai trò Employee, Agent, Manager.
  2. Ghi mỗi bước: đạt / vướng / sai, kèm ảnh.
  3. Sửa tài liệu và làm lại bước đã vướng.
  4. Đăng biên bản vào #91.
- **Sau đợt 2 và 3:** thêm quy tắc lý do bắt buộc (#84), không tải tệp vào phiếu đã đóng (#85), chụp lại ảnh nếu giao diện đổi (#83).

### #97 — Giọng nói và chủ đề hỗ trợ IT

- **Đã có từ PR #101:** cấu hình 6 chủ đề, bộ 24 câu đánh giá, nhập giọng nói và đọc câu trả lời. Commit `41743b1`, `48d196d`.
- **Theo mô tả issue:** Gemini thật đạt 24/24; micro/TTS mới kiểm bằng mock.
- **Còn thiếu trước khi gộp (chưa kiểm lại sau khi issue đóng):** thử trên thiết bị thật và reviewer độc lập.

| Ca thử tay | Chrome | Edge | Trình duyệt không hỗ trợ |
|---|---|---|---|
| Cấp quyền micro, nói tiếng Việt, chữ vào ô nhập | [ ] | [ ] | — |
| Từ chối quyền, có thông báo lỗi dễ hiểu | [ ] | [ ] | — |
| Tạm dừng, sửa chữ, nói tiếp, không mất chữ đã sửa | [ ] | [ ] | — |
| Đọc câu trả lời: tạm dừng, tiếp tục, dừng; có giọng tiếng Việt | [ ] | [ ] | — |
| Đang đọc thì micro không thu lại tiếng đọc | [ ] | [ ] | — |
| Đổi hội thoại hoặc rời trang thì mic và tiếng đọc tắt | [ ] | [ ] | — |
| Nút bị vô hiệu và có giải thích | — | — | [ ] |

Micro chỉ hoạt động trên `localhost` hoặc HTTPS. Khi làm #90, `Permissions-Policy` phải cho phép `microphone=(self)`. Nhận giọng nói của trình duyệt có thể gửi âm thanh tới dịch vụ trực tuyến, nên cần ghi vào ADR 0011 hoặc tài liệu riêng tư.

### #98 — Cài mới thiếu gợi ý trường

- **Cách đã sửa:** migration `029_category_field_help.sql`. Commit `50fbc1a`.
- **Kiểm:** `node tools/testing/migration-test.mjs` (cần `psql`) và `node tools/testing/enterprise-config.mjs`.
- [ ] Cài mới: form tạo phiếu có hint và placeholder.
- [ ] Nâng cấp từ CSDL có placeholder tùy chỉnh: giá trị được giữ.
- [ ] `config apply` lần hai không đổi dữ liệu.

### #99 — Cuộn ngang trên điện thoại

- **Cách đã sửa:** tạo containing block cho nhãn trình đọc màn hình trong `TicketQueueView.tsx`. Commit `7871ebc`.
- **Kiểm:** ở 375×812 và 812×375, sau khi số đếm tải xong, `document.documentElement.scrollWidth <= innerWidth`. Tab vẫn cuộn ngang bên trong và nút còn tên cho trình đọc màn hình.
- **Lưu ý:** file này xung đột với nhánh giao diện. Phải kiểm lại sau #83.

### #100 — Workflow khi up/reload và dọn fixture

- **Cách đã sửa:** dừng n8n trước khi import/publish; reload không chạy lại dependency; làm mới admin token trước khi xóa user OTP; ghi status và path khi phản hồi không phải JSON. Commit `e2746f2`, `ac0c3e9`.
- [ ] `up` hai lần liên tiếp: cả 4 workflow vẫn active khi `AUTOMATION_ENABLED=true`.
- [ ] `node scripts/dxdesk.mjs n8n-reload` rồi `node scripts/stack-test.mjs --restart-n8n`.
- [ ] Sau `stack-browser.mjs` không còn user `w3-otp-*` trong Keycloak.

### #102 — APISIX giữ IP cũ sau backup

- **Cách đã sửa:** phục hồi dịch vụ ghi trước, rồi làm mới gateway nếu gateway vốn đang chạy. Commit `1caf6ea`.
- [ ] `node --test tests/backup.test.mjs`.
- [ ] Trên stack thật: `node scripts/dxdesk.mjs backup` rồi `node scripts/dxdesk.mjs verify`, không có 502.
- [ ] Gateway đang tắt thì backup không tự bật.

---

## 5. Nhóm B: 4 lỗi chưa sửa

Thứ tự đề xuất: **#85 → #84 → #82 → #79**. Hai lỗi đầu là quy tắc dữ liệu, độc lập với trợ lý AI. #82 và #79 cùng sửa `assistant-sessions.ts` nên làm nối tiếp.

### #85 — Vẫn tải tệp được khi phiếu đã đóng hoặc hủy

#### Nguyên nhân

| Lớp | Vị trí | Thiếu gì |
|---|---|---|
| API | `apps/api/src/controllers.ts`, `uploadAttachment` | Chỉ `SELECT 1 FROM public.tickets` để kiểm quyền xem |
| CSDL | `private.record_attachment` (migration 004) | Chỉ kiểm chủ phiếu hoặc staff |
| CSDL | `private.begin_attachment` (migration 006) | Gọi lại `record_attachment` nên thiếu tương tự |
| Web | `TicketAttachmentSection.tsx`, `AttachmentPanel.tsx` | Chỉ truyền `ticketId`, vùng thả tệp luôn hiện |

#### Chọn hướng trước khi làm

Issue cho hai lối đi:

| Phương án | Việc phải làm | Đề xuất |
|---|---|---|
| A. Chặn tải lên | Các bước bên dưới | **Chọn**: hồ sơ phiếu đã nghiệm thu không nên đổi thêm |
| B. Đội chốt đây là chủ đích | Ghi lý do vào ADR mới theo `docs/adr/0000-mau.md`, nêu rủi ro (hồ sơ đổi sau nghiệm thu, tốn lượt quét và dung lượng), cập nhật hướng dẫn, đóng issue với nhãn `wontfix` | Chỉ khi có lý do nghiệp vụ |

#### Hướng làm (phương án A)

**Bước 1 — test fail trước.** Thêm vào `apps/api/test/integration.mjs`, cạnh test `W3-06`:

```js
test('#85: terminal tickets reject new attachments before scan and storage', async () => {
  const content = Buffer.from('benign').toString('base64');
  for (const status of ['closed', 'cancelled']) {
    const ticket = await seedState(status, 'a');
    const before = seaweedPuts.length;
    for (const who of ['a', 'agent']) {
      const result = await call(apiUrl, `/api/tickets/${ticket.id}/attachments`, who, uploadBody(content));
      assert.equal(result.status, 409, JSON.stringify(result.body));
    }
    assert.equal(seaweedPuts.length, before, 'không lưu object');
    await assert.rejects(
      db.asUser(claims('a'), c => c.query('SELECT * FROM private.begin_attachment($1,$2,$3,$4,$5)',
        [ticket.id, 'x.txt', `attachments/${ticket.id}/${randomUUID()}`, 'text/plain', 6])),
      error => error.code === '45009');
  }
});
```

Kiểm tra `seedState` tạo được phiếu `closed` (có thể cần `resolution_note`) trước khi dùng. Giữ một ca đối chứng: phiếu `resolved` **vẫn** tải được, vì issue chỉ yêu cầu chặn `closed` và `cancelled`.

**Bước 2 — migration `db/migrations/030_attachment_ticket_state.sql`:**

```sql
-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- #85: phiếu đã đóng hoặc đã hủy không nhận thêm tệp.
CREATE FUNCTION private.guard_attachment_ticket_state() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE current_status text;
BEGIN
  SELECT t.status INTO current_status FROM public.tickets t
   WHERE t.id = NEW.ticket_id FOR SHARE;
  IF current_status IN ('closed', 'cancelled') THEN
    RAISE sqlstate '45009' USING MESSAGE = 'Ticket no longer accepts attachments';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_attachment_ticket_state() FROM PUBLIC;
CREATE TRIGGER attachment_ticket_state_guard BEFORE INSERT ON public.attachments
FOR EACH ROW EXECUTE FUNCTION private.guard_attachment_ticket_state();
```

- Dùng trigger để không phải chép lại thân hai hàm cũ, và mọi đường `INSERT` đều bị chặn.
- `FOR SHARE` ngăn việc đóng phiếu xen giữa lúc kiểm và lúc ghi trong cùng transaction.
- Trước khi áp dụng, tìm xem seed hoặc test có `INSERT` tệp vào phiếu đã đóng/hủy không. Nếu có, trigger sẽ chặn cả chúng.

**Bước 3 — API.** Trong bước (2) của `uploadAttachment`:

```ts
await this.db.asUser(request.claims, async client => {
  const ticket = (await client.query('SELECT status FROM public.tickets WHERE id = $1', [id])).rows[0];
  if (!ticket) throw new NotFoundException('Không tìm thấy yêu cầu.');
  if (['closed', 'cancelled'].includes(ticket.status)) {
    throw new ConflictException('Phiếu đã đóng hoặc đã hủy nên không thêm tệp được.');
  }
});
```

Thêm vào `workflowExceptionForCode`:

```ts
if (code === '45009') return { status: 409, message: 'Phiếu đã đóng hoặc đã hủy nên không thêm tệp được.' };
```

Kiểm tra ở controller phải chạy **trước** ClamAV và SeaweedFS.

**Bước 4 — web.**

- `TicketDetailPage.tsx`: truyền `ticket.status` xuống `TicketAttachmentSection`.
- `AttachmentPanel`: thêm prop `canUpload`. Khi `false`, ẩn vùng thả và nút tải lên, hiện "Phiếu đã đóng hoặc đã hủy, không thêm tệp được."
- Danh sách tệp và **tải xuống vẫn hoạt động**.
- Nếu phiếu bị đóng khi trang đang mở, API trả 409; panel hiện thông báo và nên tải lại phiếu.
- Thêm ca vào `apps/web/src/test/attachments.test.tsx`.

**Bước 5 — tài liệu:** contract, OpenAPI (thêm 409), CHANGELOG, hướng dẫn sử dụng.

**Giới hạn còn lại:** nếu phiếu bị đóng sau `begin_attachment` nhưng trước `finish_attachment`, lượt tải đó vẫn hoàn tất vì được bắt đầu khi phiếu còn mở. Đề xuất chấp nhận và ghi trong PR.

#### Tiêu chí nghiệm thu

- [ ] `closed`/`cancelled`: API trả 409 cho cả Employee và Agent, không gọi lưu object.
- [ ] Gọi thẳng hàm CSDL cũng bị 45009.
- [ ] Trạng thái khác vẫn tải được; tệp cũ của phiếu đóng vẫn tải xuống được.
- [ ] Người không có quyền xem vẫn nhận 404, không lộ trạng thái phiếu.
- [ ] Web ẩn vùng tải lên.

### #84 — API nhận lý do rỗng khi hủy hoặc yêu cầu bổ sung

#### Nguyên nhân

- `dto.ts`: `note` là `@IsOptional()`, độ dài 1–2000.
- `state-machine.ts`: `validateTransition` chỉ bắt `resolution_note` khi sang `resolved`, và lý do khi người tạo mở lại phiếu (#88).
- Trigger `guard_ticket_update` (migration 009) chỉ bắt lý do ở `pending_approval → new`.
- Web **đã** bắt lý do cho từ chối, hủy và `waiting_user` (`noteRequired`, tối thiểu 5 ký tự), và ở form người tạo phiếu trả lời.

#### Quy tắc đề xuất

| Lượt chuyển | Ai | Lý do 5–2000 ký tự |
|---|---|---|
| bất kỳ → `cancelled` | mọi vai trò | Bắt buộc |
| `in_progress → waiting_user` | Agent, Manager | Bắt buộc |
| `waiting_user → in_progress` | người tạo phiếu, không phải staff | Bắt buộc |
| `waiting_user → in_progress` | staff bấm "Tiếp tục xử lý" | Không bắt buộc (khớp web hiện tại) |
| `pending_approval → new` | Manager | Đã có (45004), giữ nguyên |

Hàng thứ tư là chỗ issue không nói rõ. Issue ghi "Người tạo phiếu trả lời", nên đề xuất không ép staff. Cần chốt trước khi code.

#### Hướng làm

**Bước 1 — test.**

- `apps/api/test/workflow.test.mjs`: ca thiếu, 4 ký tự, toàn khoảng trắng, đúng 5, đúng 2000, 2001 cho từng hàng trong bảng.
- `integration.mjs`, kiểm cả API và PostgREST:

```js
test('#84: cancelling or asking for information requires a reason on API and REST', async () => {
  const ticket = await create('a', 'Reason is required');
  assert.equal((await patch(apiUrl, `/api/tickets/${ticket.id}/status`, 'a', { to: 'cancelled' })).status, 422);
  assert.equal((await patch(restUrl, `/tickets?id=eq.${ticket.id}`, 'a', { status: 'cancelled' })).status, 400);
  assert.equal((await patch(apiUrl, `/api/tickets/${ticket.id}/status`, 'a',
    { to: 'cancelled', note: 'Sự cố đã tự hết' })).status, 200);
});
```

PostgREST nhận lý do qua header `X-Status-Note` (xem `private.status_note()` trong migration 008). Test hiện tại dùng chuỗi ASCII cho header này; hãy kiểm riêng cách gửi tiếng Việt có dấu và ghi vào contract.

**Bước 2 — `state-machine.ts`.** `main` đã có `ctx.note` và loại lỗi `reopen_note`. Thêm `reason_note`:

```ts
const requesterReply = from === 'waiting_user' && to === 'in_progress'
  && ctx.isRequester && !actorRoles.some(r => r === 'Agent' || r === 'Manager');
if (to === 'cancelled' || to === 'waiting_user' || requesterReply) {
  const note = (ctx.note ?? '').trim();
  if (note.length < 5 || note.length > 2000) {
    return { ok: false, kind: 'reason_note', status: 422,
      message: 'Cần ghi lý do hoặc nội dung trao đổi từ 5 đến 2000 ký tự.' };
  }
}
```

**Bước 3 — migration `031_status_reason_required.sql`.** Thêm trigger riêng giống cách của 028:

```sql
-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
-- #84: bắt buộc lý do khi hủy, yêu cầu bổ sung và khi người tạo trả lời.
CREATE FUNCTION private.guard_status_reason() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND (
       NEW.status IN ('cancelled', 'waiting_user')
       OR (OLD.status = 'waiting_user' AND NEW.status = 'in_progress'
           AND private.user_id() = OLD.requester_id AND NOT private.is_staff()))
     AND length(private.status_note()) NOT BETWEEN 5 AND 2000
  THEN
    RAISE sqlstate '45008' USING MESSAGE = 'Status change reason required';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.guard_status_reason() FROM PUBLIC;
CREATE TRIGGER zz_ticket_status_reason_guard BEFORE UPDATE ON public.tickets
FOR EACH ROW EXECUTE FUNCTION private.guard_status_reason();
```

PostgreSQL chạy các trigger cùng loại theo thứ tự tên. Tiền tố `zz_` giúp lỗi sai cạnh (45001) và sai vai trò (45002) được báo trước lỗi thiếu lý do.

**Bước 4 — ánh xạ lỗi:**

```ts
if (code === '45008') return { status: 422, message: 'Cần ghi lý do hoặc nội dung trao đổi từ 5 đến 2000 ký tự.' };
```

**Bước 5 — sửa test cũ sẽ bị ảnh hưởng.**

| Chỗ | Vấn đề |
|---|---|
| `integration.mjs`, test "all 17 DB edges…" | Đường API chỉ gửi `note` cho từ chối; cần gửi thêm cho `cancelled`, `waiting_user`, trả lời |
| `integration.mjs`, test SLA chờ nhiều lần và hủy | Gọi `{to:'waiting_user'}` và `{to:'cancelled'}` không có `note` |
| `integration.mjs`, các chỗ khác gọi `cancelled` | Rà bằng cách tìm `to:'cancelled'` |
| `tools/testing/*.mjs`, `scripts/stack-test.mjs` | Rà mọi `PATCH .../status` |
| `scripts/seed-scenario.mjs`, `seed-synthetic.mjs` | Phần đã xem cho thấy lịch sử được dựng thành bản ghi, không thấy `UPDATE` trạng thái. Chạy lại test seed để xác nhận |

**Bước 6 — web và tài liệu.** Web gần như đã đúng; xác nhận thông báo 422 hiển thị được. Cập nhật `docs/api/contract.md`, `openapi.yaml`, CHANGELOG. Đây là thay đổi làm client cũ đang gửi `note` rỗng bị lỗi, cần ghi rõ.

#### Tiêu chí nghiệm thu

- [ ] Mỗi hàng "Bắt buộc" bị từ chối khi thiếu lý do: API 422, PostgREST 400.
- [ ] Khi bị từ chối, trạng thái, `ticket_version` và timeline không đổi.
- [ ] Lý do hợp lệ xuất hiện trong `ticket_events.payload.note`.
- [ ] Định tuyến tự động của n8n (`new → triaged → assigned`) không bị ảnh hưởng.
- [ ] Máy trạng thái ở API và CSDL cho cùng kết quả.

### #82 — Đọc hội thoại lấy khóa `FOR UPDATE` và ghi dữ liệu

#### Nguyên nhân

`read` trong `apps/api/src/assistant-sessions.ts` gọi `lockSession`. Hàm này chạy `SELECT … FOR UPDATE` rồi `UPDATE` lượt hết lease thành `interrupted`. Web hỏi lại định kỳ khi có lượt `pending`.

#### Hướng làm

**Bước 1 — test:**

```js
test('#82: reading a conversation neither locks nor writes', async () => {
  const id = (await sessionRequest('', 'POST', {})).body.id;
  const requestId = randomUUID();
  assert.equal((await sessionRequest(`/${id}/turns/start`, 'POST',
    { request_id: requestId, question: 'Lỗi VPN' }, 'a', 'start:' + id)).status, 200);
  await admin.query("UPDATE private.assistant_turns SET lease_until=now()-interval '1 second' WHERE id=$1", [requestId]);
  const holder = await admin.connect();
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM private.assistant_sessions WHERE id=$1 FOR UPDATE', [id]);
    const read = await sessionRequest('/' + id);   // lỗi hiện tại: chờ khóa tới khi timeout
    assert.equal(read.status, 200);
    assert.equal(read.body.turns.at(-1).status, 'interrupted');
  } finally { await holder.query('ROLLBACK'); holder.release(); }
  const stored = await admin.query('SELECT status FROM private.assistant_turns WHERE id=$1', [requestId]);
  assert.equal(stored.rows[0].status, 'pending', 'GET không sửa dữ liệu');
});
```

**Bước 2 — sửa `read`:**

```ts
const session = (await client.query(
  'SELECT id,title,created_at,updated_at FROM private.assistant_sessions WHERE id=$1', [id])).rows[0];
if (!session) throw new NotFoundException('Cuộc trò chuyện không tồn tại.');
const rows = (await client.query(
  `SELECT id,ordinal,question,answer,created_at,
     CASE WHEN status='pending' AND lease_until<=now() THEN 'interrupted' ELSE status END AS status,
     CASE WHEN status='pending' AND lease_until<=now()
       THEN jsonb_build_object('error',$3::text) ELSE metadata END AS metadata
   FROM private.assistant_turns
   WHERE session_id=$1 AND ($2::bigint IS NULL OR ordinal<$2) ORDER BY ordinal DESC LIMIT 41`,
  [id, before ?? null, EXPIRED_TURN_MESSAGE])).rows;
```

- Đưa câu "Phiên trả lời đã bị gián đoạn…" thành hằng `EXPIRED_TURN_MESSAGE`, dùng chung với `lockSession` (truyền bằng tham số).
- Giữ `lockSession` cho `begin`, `finish`, `cancel`. Đường tạo phiếu trong `assistant-tools.ts` tự khóa hàng hội thoại, giữ nguyên.
- `begin` vẫn gọi `lockSession` trước khi kiểm lượt `pending`, nên lượt hết lease không chặn tin nhắn mới.

**Bước 3 (nên làm) — migration `032_assistant_proposal_index.sql`:**

```sql
-- SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
-- SPDX-License-Identifier: Apache-2.0
CREATE INDEX assistant_turns_proposal_id
  ON private.assistant_turns ((metadata->'proposal'->>'id'))
  WHERE (metadata->'proposal'->>'id') IS NOT NULL;
```

Bảng bật `FORCE ROW LEVEL SECURITY`. Trình lập kế hoạch truy vấn có thể không dùng index nếu toán tử JSON không được đánh dấu leakproof. **Phải kiểm bằng `EXPLAIN` dưới role `authenticated`** với đủ dữ liệu. Nếu index không được dùng thì bỏ migration này và ghi lý do; phần này không bắt buộc để đóng lỗi chính.

#### Tiêu chí nghiệm thu

- [ ] GET trả về ngay khi transaction khác đang khóa hội thoại.
- [ ] GET không đổi dòng nào trong CSDL.
- [ ] Lượt hết lease hiển thị `interrupted` kèm thông báo như cũ.
- [ ] Sau đó gửi tin nhắn mới được.
- [ ] Người khác đọc vẫn nhận 404.

### #79 — Xác nhận lại đề xuất báo sai là đã hết hạn

#### Nguyên nhân (chuỗi lỗi)

1. Người dùng bấm "Xác nhận". API tạo phiếu và đặt đề xuất thành `applied`.
2. Phản hồi bị mất trên đường về.
3. Bấm lại: `/confirm` gọi `GET /api/assistant-sessions/proposals/:id`.
4. Endpoint chỉ trả đề xuất `pending` còn hạn, nên trả 404.
5. Web nhận 404, đánh dấu đề xuất hết hạn. Người dùng không thấy phiếu đã tạo.

`assistant-tools.ts` đã chấp nhận đề xuất `applied` và trả lại kết quả cũ theo mã hành động. Chỗ chặn là bước tra đề xuất. PR #101 đã gộp nhưng không sửa phần này.

#### Hướng làm

**Bước 1 — test.**

- Integration: tạo đề xuất, gọi công cụ một lần, gọi `GET proposals/:id` và mong đợi 200, `status:'applied'`, đúng `ticket_id`. Gọi công cụ lần hai trả cùng `ticket_id`, số phiếu không tăng.
- `apps/assistant/server.test.mjs`: `pendingProposal` giả trả `applied`, `/confirm` trả `result` và **không** gọi `invoke`. Với `approve:false` trả 409.
- `AssistantPage.test.tsx`: lần xác nhận đầu ném lỗi mạng, lần đọc lại hội thoại trả `applied`, giao diện hiện "Xem phiếu vừa tạo".

**Bước 2 — API** (`proposal()`):

```ts
const proposal = row?.proposal;
if (proposal?.status === 'applied') {
  return { id, session_id: row.session_id, tool: proposal.tool, args: proposal.fields,
    status: 'applied', result: proposal.result };
}
if (!proposal || proposal.status !== 'pending' || Date.parse(proposal.expires_at) <= Date.now()) {
  throw new NotFoundException('Đề xuất đã hết hạn hoặc đã được xử lý.');
}
```

Đề xuất đã áp dụng trả được cả sau khi quá hạn. RLS vẫn đảm bảo chỉ chủ hội thoại đọc được.

**Bước 3 — dịch vụ trợ lý** (`server.mjs`, ngay sau `if (!offer)`):

```js
if (offer.status === 'applied') {
  if (!body.approve) throw errorWith(409, 'Đề xuất đã được thực hiện nên không hủy được.');
  return json(response, 200, { status: 'applied', result: offer.result });
}
```

**Bước 4 — web** (`decide` trong `AssistantPage.tsx`). Hiện khi lỗi 404/409/410, web đặt `expires_at` về 0. Đổi thành: sau mọi lỗi xác nhận, **đọc lại hội thoại** bằng `getAssistantSession` và dùng trạng thái đề xuất từ server. Chỉ đánh dấu hết hạn khi server nói đề xuất không còn `applied`. Nếu đọc lại cũng lỗi thì giữ nguyên đề xuất để bấm lại.

Cách này xử lý cả trường hợp đề xuất quá 5 phút: `AssistantTurn` ẩn nút khi hết hạn, nên người dùng không bấm lại được nếu web không tự đồng bộ. Cần lưu ý lượt cũ hơn 40 lượt không nằm trong trang đầu của lịch sử.

**Ca đua cần test:** bấm lại khi lần đầu chưa commit. Lần hai thấy `pending`, gọi `invoke`, chờ khóa hội thoại, rồi nhận kết quả cũ nhờ `ON CONFLICT(id)`.

#### Tiêu chí nghiệm thu

- [ ] Xác nhận hai lần: cùng `ticket_id`, chỉ một phiếu, một thông báo tự động hóa.
- [ ] Hủy đề xuất đã áp dụng: 409, phiếu không bị ảnh hưởng.
- [ ] Đề xuất `pending` quá hạn vẫn bị từ chối.
- [ ] Đề xuất đã hủy không thực hiện được.
- [ ] Người khác không đọc được đề xuất.
- [ ] E2E mất phản hồi (mục [7.7](#77-ca-e2e-mẫu)) đạt.

---

## 6. Nhóm C: 4 việc còn lại

### #83 — Thiết kế lại giao diện

**Mục tiêu theo issue:** giao diện công cụ nội bộ gọn, dày thông tin vừa phải, nhất quán, đọc tốt cho người xử lý phiếu cả ngày. Bỏ gradient, bo góc lớn, kính mờ và icon "lấp lánh" dùng tràn lan. **Không đổi API hay luồng nghiệp vụ.** Phụ trách: `Enrique-Nguyen`.

#### Hiện trạng

Đếm số lần xuất hiện:

| Chỉ số (`apps/web/src`) | `496a1a4` | `enterprise-ui-lockdown` | Đích |
|---|---|---|---|
| `bg-gradient` / `linear-gradient` | 1 | 1 | 0 |
| `rounded-2xl/3xl/full` | 36 | 20 | Chỉ còn chỗ tài liệu thiết kế cho phép (ví dụ avatar, chấm trạng thái) |
| `backdrop-blur` | 9 | 0 | 0 |
| Chuỗi `[var(--` | 542 | 198 | 0 trong component |
| Lớp đổ bóng có sẵn (`shadow-2xs` … `shadow-2xl`) | 128 | 4 | Đi qua token |
| Đổ bóng viết tay (`shadow-[`) | 2 | 1 | 0 |
| File có `Sparkles` | 2 | 1 | 0 |
| `apps/device-request/src`: gradient / `[var(--` | 2 / 0 | 0 / 0 | 0 / 0 |

Số đếm bằng biểu thức chính quy chỉ để theo dõi tiến độ. Một dòng khớp chưa chắc là lỗi.

Nhánh giao diện đã có `docs/danh-gia-ui-toan-dien.md` và `docs/de-xuat-thiet-ke-toi-gian-doanh-nghiep.md`. Nhánh còn thêm tìm kiếm, lọc phiếu phía máy chủ (`8877824`); phần này vượt phạm vi "không đổi API", cần được nhóm đồng ý hoặc tách PR. Lúc kiểm tra không thấy PR của nhánh này trong danh sách đã tải.

#### Bước 1 — Rà soát và chụp màn hình ban đầu

Lấy giao diện trên `main` làm mốc "trước".

1. Hỏi `Enrique-Nguyen` phần nào đã rà trong hai tài liệu trên để không làm lại.
2. Chụp mỗi trang trong bảng ở bước 4: chế độ sáng và tối, rộng 1440 px và 375 px.
3. Chụp thêm các trạng thái: đang tải, rỗng, lỗi, form báo lỗi, hộp thoại, thông báo toast.
4. Dùng dữ liệu giả lập. Che lịch sử hội thoại và thông tin tài khoản.
5. Lập bảng liệt kê chỗ phải bỏ:

| Trang | Thành phần | Vấn đề | Cách thay | Ảnh | PR |
|---|---|---|---|---|---|
| | | | | | |

#### Bước 2 — Chốt tài liệu thiết kế

Viết `DESIGN.md` (hoặc ADR nếu thay đổi lớn), gồm ít nhất:

| Nhóm | Phải quy định |
|---|---|
| Màu | Token nền, bề mặt, chữ, viền, màu chủ đạo, trạng thái; giá trị sáng và tối; preset màu nhấn |
| Chữ | Họ phông, thang cỡ chữ, độ đậm, cỡ nhỏ nhất được dùng |
| Khoảng cách | Thang khoảng cách, mật độ bảng và form |
| Bo góc | Mỗi mức dùng cho thành phần nào; khi nào được bo tròn hoàn toàn |
| Đổ bóng | Số mức (đề xuất 2–3), nơi dùng, khi nào dùng viền thay đổ bóng |
| Icon | Chỉ dùng khi mang thông tin; nút chỉ có icon phải có tên truy cập |

- [ ] Nhóm duyệt tài liệu trước khi sửa hàng loạt.

#### Bước 3 — Token và thành phần dùng chung

**Hiện trạng trên `496a1a4`:** `apps/web/tailwind.config.js` đã có `colors`, `borderRadius`, `fontFamily`, chưa có `boxShadow`. `src/index.css` đã có `--space-*`, `--radius-*`, `--font-*`, khối `:root` và `.dark`; không thấy biến `--shadow-*`.

Biến xuất hiện nhiều nhất trong `[var(--...)]` ở file `.tsx`:

| Biến | Số lần | Cách thay |
|---|---|---|
| `--color-edge-subtle` | 79 | Lớp `edge-subtle` (đã có trong theme) |
| `--color-primary-ink` | 78 | **Chưa có trong theme**: thêm `primary.ink` |
| `--color-content-muted` | 76 | Lớp `content-muted` |
| `--color-content` | 71 | Lớp `content` |
| `--color-primary` | 50 | Lớp `primary` |
| `--color-surface-muted` | 30 | Lớp `surface-muted` |
| `--color-content-subtle` | 30 | Lớp `content-subtle` |
| `--color-primary-text` | 21 | Lớp `primary-text` |

Thứ tự làm:

1. Bổ sung token còn thiếu vào `index.css` (cả sáng và tối) và `tailwind.config.js`: `primary.ink`, `boxShadow`, thang chữ và khoảng cách theo `DESIGN.md`.
2. Thay `[var(--...)]` theo từng biến. Soát diff từng đợt, không thay mù: cùng một biến có thể dùng cho chữ, nền hoặc viền.
3. Chú ý lớp có độ trong suốt (`/80`, `/60`). Màu khai bằng `var()` trong cấu hình Tailwind có thể không nhận cú pháp này; phải kiểm CSS sinh ra.
4. Sửa thành phần chung trước: `Button`, `Toast`, `Skeleton`, `EmptyState`, `Modal`, `LoadingSpinner`, `RouteErrorBoundary`.
5. Cho `apps/device-request` dùng cùng bộ token.
6. Sau khi dọn xong, thêm bước kiểm trong CI để không phát sinh lại `[var(--`, gradient, `backdrop-blur`.

#### Bước 4 — Áp dụng theo từng nhóm trang

Cột đếm là số trong **file chính** trên `496a1a4`, theo thứ tự `[var(--` / bo góc lớn / blur và gradient. Không gồm thành phần con.

| Phạm vi | Đường dẫn | File chính | Đếm | Cần chú ý |
|---|---|---|---|---|
| Layout | mọi trang | `Header.tsx` | 3 / 3 / 1 | Menu theo vai trò, menu trên điện thoại |
| Layout | mọi trang | `Sidebar.tsx` | 3 / 1 / 1 | Mục đang chọn, bàn phím |
| Layout | mọi trang | `Layout.tsx` | 0 / 0 / 0 | Khung, vùng cuộn |
| Trang chủ | `/` | `HomePage.tsx` | 78 / 4 / 2 | Cả trạng thái chưa đăng nhập |
| Danh sách phiếu | `/tickets` | `TicketListPage.tsx` | 86 / 0 / 0 | Bộ lọc, đồng bộ URL, bảng trên điện thoại |
| Chi tiết phiếu | `/tickets/:id` | `TicketDetailPage.tsx` | 40 / 0 / 0 | Cùng `TicketDetailHeader` (31), `TicketWorkflowActions` (21), `TicketTimeline` (13), `AttachmentPanel` (13); giữ #84, #85, #88 |
| Tạo phiếu | `/tickets/new` | `CreateTicketPage.tsx` | 32 / 2 / 1 | Bản nháp, trường động, gợi ý trường (#98), tải tệp |
| Hàng đợi, phê duyệt | `/work-queue`, `/approvals` | `TicketQueueView.tsx` | 3 / 1 / 0 | Cùng `WorkQueuePage`, `ManagerApprovalsPage`; kiểm lại #99 |
| Trợ lý AI | `/tro-ly` | `AssistantPage.tsx` | 3 / 2 / 0 | Giữ giọng nói, Thinking, hỏi lại (#81, #97) |
| Trợ lý AI | `/tro-ly` | `AssistantTurn.tsx` | 3 / 1 / 0 | Giữ thẻ đề xuất (#79) |
| Tri thức | thành phần gợi ý bài | `KnowledgeSuggestions.tsx` | 8 / 0 / 0 | Liên kết sang Wiki.js |
| Thiết bị | `/device-requests` | `DeviceRequestPage.tsx` | 86 / 1 / 2 | Cùng `DeviceWorkflowStepper` |
| Ứng dụng thiết bị | `/thiet-bi/` | `apps/device-request/src/App.tsx` | xem bảng hiện trạng | `RequestForm`, `RequestCard`, stepper; chế độ tối |
| Dữ liệu liên kết | `/du-lieu` | `DataCatalogPage.tsx` | 7 / 1 / 0 | Trang công khai |
| Báo cáo | `/bao-cao` | `ManagerAnalyticsPage.tsx` | 0 / 0 / 0 | Khung dashboard nhúng |
| Không tìm thấy | đường dẫn lạ | `NotFoundPage.tsx` | 6 / 0 / 0 | |

Issue không nêu tên hàng đợi, phê duyệt, báo cáo và trang không tìm thấy, nhưng nên làm cùng để giao diện nhất quán.

**Chia PR** (mỗi nhóm một PR nhỏ như issue đề xuất):

| PR | Nội dung | Điều kiện gộp |
|---|---|---|
| UI-1 | `DESIGN.md`, token, cấu hình Tailwind | Tài liệu được duyệt |
| UI-2 | Thành phần chung và layout | Test web đạt |
| UI-3 | Danh sách, tạo, chi tiết phiếu | `stack-browser` đạt |
| UI-4 | Hàng đợi, phê duyệt | `week4-browser` đạt |
| UI-5 | Trợ lý và tri thức | `assistant-conversations` đạt, thử giọng nói |
| UI-6 | Thiết bị (hai ứng dụng), dữ liệu, báo cáo, trang chủ | Test `device-request` đạt |
| Riêng | API tìm kiếm, lọc phiếu | Review API và RLS |

Nếu nhánh hiện tại đã gộp nhiều bước trong cùng commit, nhóm quyết định tách lại hay review một PR theo thứ tự commit.

#### Bước 5 — Đưa `main` vào nhánh giao diện

Gộp thử `origin/main` (`95861e2`) với nhánh giao diện cho 4 xung đột: `TicketQueueView.tsx`, `AssistantPage.tsx`, `AssistantTurn.tsx`, `tools/testing/check-config.mjs`.

Ở hai file trợ lý phải giữ đủ: nút giọng nói, trạng thái Thinking, vòng hỏi lại của #81. Ở `TicketQueueView.tsx` phải giữ bản sửa #99.

#### Bước 6 — Khả năng tiếp cận

- [ ] Tương phản đạt WCAG 2.1 AA ở sáng và tối, mọi preset màu nhấn: chữ thường 4,5:1; chữ lớn và thành phần giao diện 3:1.
- [ ] Đi hết các luồng bằng bàn phím; focus nhìn thấy rõ; hộp thoại giữ và trả focus đúng.
- [ ] Trạng thái không chỉ phân biệt bằng màu.
- [ ] Nút chỉ có icon có tên truy cập.
- [ ] Không cuộn ngang toàn trang ở 375×812 và 812×375.

Lịch sử nhánh có commit khóa giao diện sáng và commit khôi phục chế độ tối (`9a8e7e3`, `4c81fdc`), nên cần kiểm chế độ tối kỹ.

#### Tiêu chí xong (đối chiếu issue)

- [ ] Có tài liệu hướng thiết kế (token, kiểu chữ, quy tắc màu và bo góc) được nhóm duyệt. *Đã viết [DESIGN.md](../../DESIGN.md), chờ duyệt.*
- [x] Không còn gradient, kính mờ hay icon trang trí không mang thông tin; bo góc và đổ bóng theo token. *`npm run check` chặn tái phát.*
- [x] Màu đi qua token trong theme Tailwind, không còn `[var(--color-...)]` trong component.
- [ ] Đạt WCAG 2.1 AA ở cả hai chế độ; giữ nguyên điều hướng bằng bàn phím. *Mới đo tự động tương phản chữ (dữ liệu giả, 10 preset trên 4 trang). Chưa kiểm viền, icon, hover, focus, bàn phím, trình đọc màn hình.*
- [ ] Test và browser xanh. *Web 272/272, thiết bị 30/30, `browser-smoke` 15/15. `stack-browser`, `week4-browser` chưa chạy.*
- [ ] Gộp vào `main` qua pull request được duyệt, CI xanh.
- [x] File mới có header SPDX (REUSE 396/396). Ảnh chụp để trong `.local/`, không commit.
- [ ] README, `docs/`, CHANGELOG được cập nhật. *README và CHANGELOG đã cập nhật; ảnh trong `huong-dan-su-dung.md` chưa chụp lại.*
- [ ] Có ảnh trước và sau của từng trang. *Có ở `.local/reports/ui-before` và `ui-after`, chỉ trên máy này; ảnh "trước" không có ứng dụng thiết bị và cỡ ngang 812×375.*

Khác với kế hoạch: không chia PR UI-1 đến UI-6 (hiện là một commit chính và một commit sửa), chưa gộp phần lọc phiếu phía máy chủ.

### #90 — Siết cấu hình trước v1.0.0

Mỗi mục phải ghi kết quả: **đạt / đã sửa / chấp nhận rủi ro kèm lý do**. Không nới RLS, không bỏ quét ClamAV, không bỏ audit.

#### Bảng hiện trạng

| Mục | Đã thấy | Còn thiếu hoặc chưa kiểm | Đánh giá sơ bộ |
|---|---|---|---|
| Secret | `.env.example` ghi rõ là giá trị dev; một số secret để trống được runner sinh | Phần `dxdesk.mjs` đã đọc không có bước chặn secret mặc định | Cần làm |
| Cổng | Trong `docker-compose.yml`, các cổng công bố đã thấy (Keycloak, APISIX, Mattermost, Wiki, Metabase) đều gắn `127.0.0.1` | Reverse proxy bản Internet, đường dẫn admin Keycloak, tường lửa VPS, file compose phụ | Đạt một phần |
| APISIX | `limit-req` trên `/rest`, `/api`, webhook | Không có header bảo mật trong `apisix.yaml`; nginx của web đặt `nosniff`, `X-Frame-Options`, `Referrer-Policy` ở `location /`; chưa thấy CSP, HSTS | Cần làm |
| Keycloak | `registrationAllowed=false`, token 900 giây | Không có `passwordPolicy`; `sslRequired=none`; realm chứa 4 tài khoản demo; client `dxdesk-web` bật password grant | Cần làm |
| Ảnh Docker | Không thấy `:latest`; CI có bước kiểm `.env.example` | — | Đạt, ghi bằng chứng |
| `npm audit` | Ngày 29/11 trên `fafadd0`: `api`, `web`, `device-request` đều 0 lỗ hổng | `apps/assistant` không có `package.json` trong thư mục. Chạy lại trên SHA phát hành | Đạt tại thời điểm kiểm |
| Lỗi trả client | Bộ lọc trong `app.ts` trả thông báo cố định, mặc định 500 chung | Mã 45006–45009; đường `/rest` trả lỗi PostgREST trực tiếp, chưa rà | Cần rà |
| ADR 0011 | Đã ghi dữ liệu gửi ra ngoài | Bổ sung dịch vụ nhận giọng nói của trình duyệt (#97) và lịch sử, bản tóm tắt hội thoại nếu chưa đủ | Bổ sung nhỏ |

#### Bước 1 — Chặn secret mặc định

- Thêm biến `DXDESK_DEPLOYMENT=local|public`, mặc định `local` để `cp .env.example .env && up` vẫn chạy.
- Tạo `scripts/check-secrets.mjs`: khi `public`, từ chối nếu
  - biến chứa `PASSWORD`, `SECRET`, `KEY`, `TOKEN` trùng giá trị trong `.env.example`, hoặc chứa `_dev_`, `change_me`, `change_before_deploy`;
  - `POSTGRES_PASSWORD=postgres_dev_password` hay mật khẩu admin Keycloak mẫu;
  - URL công khai dùng `http://` với host khác `localhost`.
- Phát hiện thêm trường hợp `DXDESK_DEPLOYMENT=local` nhưng URL công khai không phải localhost, và từ chối.
- Chỉ in **tên biến**, không in giá trị.
- Gọi từ `dxdesk.mjs up` **trước** mọi lệnh Docker. `make up` đã đi qua script này.
- Test `tests/check-secrets.test.mjs` và thêm vào CI.

Đổi mật khẩu trong `.env` **không tự đổi** mật khẩu đã lưu trong volume PostgreSQL, Keycloak. Tài liệu vận hành phải hướng dẫn cài mới hoặc xoay khóa từng dịch vụ.

#### Bước 2 — Cổng

- [ ] Chạy `docker compose ... --profile full config` và liệt kê mọi `ports`.
- [ ] Kiểm cả `compose-otp.yml`.
- [ ] Trên máy bản Internet, quét từ **máy ngoài**: chỉ 443 (và 80 để chuyển hướng).
- [ ] Reverse proxy chặn `/admin` và realm `master` của Keycloak từ Internet.

#### Bước 3 — APISIX và header

- Thêm header bằng plugin `response-rewrite` hoặc cấu hình tại lớp HTTPS. Phải qua `scripts/check-apisix.sh`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options` hoặc CSP `frame-ancestors`.
- HSTS **chỉ** bật ở bản HTTPS.
- CSP: bắt đầu bằng `Content-Security-Policy-Report-Only`. Kiểm đăng nhập Keycloak (`connect-src`, `frame-src`), dashboard Metabase nhúng (`frame-src`), ứng dụng `/thiet-bi/`, phông chữ, tải tệp. Sạch lỗi mới chuyển sang chặn thật.
- `Permissions-Policy: microphone=(self)` để không làm hỏng #97.
- Khi đứng sau reverse proxy, `limit-req` theo `remote_addr` có thể gộp mọi người dùng thành một IP. Cấu hình `real-ip` chỉ tin proxy của mình.
- Mở rộng `tools/testing/gateway-test.mjs` để kiểm header và 429.
- Lưu ý nginx: `location` nào có `add_header` riêng sẽ không nhận header khai ở cấp ngoài. Kiểm cả `/assets/` và `apps/device-request/nginx.conf`.

#### Bước 4 — Keycloak

- Bản Internet: realm không nhập tài khoản demo, hoặc script triển khai vô hiệu hóa chúng.
- Thêm `passwordPolicy`, ví dụ độ dài tối thiểu 12, không trùng username. Mật khẩu demo phải thỏa chính sách, hoặc chính sách chỉ áp cho bản công khai.
- Bật `sslRequired=external`.
- Bật chống dò mật khẩu (`bruteForceProtected`).
- Tắt `directAccessGrantsEnabled` của `dxdesk-web` ở bản công khai. **Giữ ở bản local/CI** vì script nghiệm thu (`week4-stack`, `requester-reopen`) lấy token bằng password grant.
- Thu hẹp `redirectUris` và `webOrigins` về domain thật, bỏ `localhost`.
- Realm đã có volume không nhập lại JSON, nên phải cập nhật qua Admin API.

#### Đánh giá thời hạn token

Hai file realm đặt `accessTokenLifespan=900` (15 phút). Không thấy khai báo thời hạn phiên SSO trong `realm-dxdesk.json`, nên hãy xem giá trị thực trong trang quản trị.

| Yếu tố | Ý nghĩa |
|---|---|
| Gateway kiểm JWT bằng khóa công khai, PostgREST dùng JWKS | Khóa tài khoản hoặc gỡ vai trò thì token đã cấp vẫn có thể dùng tới khi hết hạn |
| Web giới hạn một lượt trợ lý ở 240 giây | Công cụ trong lượt gọi API bằng token người dùng. #78 sửa bước lưu kết quả, không làm mới token giữa lượt |
| Web gọi `ensureFreshToken(30)` | Chỉ bảo đảm token còn ít nhất 30 giây khi bắt đầu request |

**Đề xuất:** giữ 900 giây cho v1.0.0 và ghi là "chấp nhận rủi ro: quyền bị thu hồi có thể có hiệu lực chậm tới bằng thời hạn token". Không giảm xuống 300 giây nếu chưa cho `/assistant/chat` làm mới token với `minValidity` đủ cho cả lượt. Đặt rõ thời hạn nhàn rỗi và tối đa của phiên SSO cho bản Internet. Nhóm quyết định cuối cùng.

#### Bước 5 — Phần còn lại

- [ ] Chạy lại `npm audit --omit=dev --audit-level=high` trên SHA phát hành.
- [ ] Test gây lỗi SQL trên `/api` và `/rest`, kiểm phản hồi không có tên bảng, câu SQL hay stack.
- [ ] Ảnh Docker: kiểm `image:` trong các file compose và `FROM` trong Dockerfile. Các dòng đã xem đều ghi phiên bản hoặc lấy từ biến; `FROM` dùng `node:22.22.0-alpine` và `nginx:1.28.0-alpine`. Ghi kết quả vào biên bản.
- [ ] Cập nhật **README** (cách chạy bản công khai, biến `DXDESK_DEPLOYMENT`), `van-hanh.md`, ADR 0011, CHANGELOG, và OpenAPI nếu mã phản hồi đổi.

#### Checklist nghiệm thu #90

Mỗi dòng ghi một trong ba kết quả vào PR hoặc tài liệu: **đạt / đã sửa / chấp nhận rủi ro kèm lý do**.

| # | Mục | Bằng chứng cần có | Kết quả 29/11 |
|---|---|---|---|
| 1 | Không dùng secret mặc định trên bản Internet; `up` từ chối hồ sơ công khai còn secret mặc định | Test `check-secrets` và log `up` bị từ chối | **Đã sửa** (local, 43 test, Docker giả). `up` hiện từ chối mọi trường hợp `public` |
| 2 | Chỉ APISIX và HTTPS mở ra ngoài; PostgreSQL, PostgREST, n8n, SeaweedFS, ClamAV, Keycloak admin không phơi trực tiếp | Danh sách `ports`, kết quả quét từ máy ngoài | **Một phần:** mọi cổng Compose gắn loopback (kiểm tự động); mẫu proxy chặn `/admin`. Chưa quét từ máy ngoài |
| 3 | Giới hạn tần suất cho `/api`, `/rest`, `/webhook` | `gateway-test` nhận 429 | **Có sẵn**, chưa chạy lại (cần Docker). `real-ip` sau proxy chưa cấu hình |
| 4 | Header CSP, HSTS, `X-Content-Type-Options`, `frame-ancestors` | Header trả về qua HTTPS, không còn vi phạm CSP | **Đã viết, chưa chạy trên APISIX thật.** CSP còn report-only; HSTS chỉ ở mẫu proxy |
| 5 | Tắt tự đăng ký, có chính sách mật khẩu, thời hạn token hợp lý | Xuất cấu hình realm, quyết định về token | **Đã viết** công cụ tạo realm công khai (có test), chưa nhập vào Keycloak thật. Giữ token 900 giây: **chờ nhóm** |
| 6 | Tài khoản demo tách khỏi tài khoản thật | Danh sách user bản công khai | Realm công khai không có user nào. Chưa có bản công khai để đối chiếu |
| 7 | Mọi ảnh Docker ghim phiên bản, không `latest` | Kết quả tìm kiếm, CI | **Đạt** ở local (`npm run check`) |
| 8 | `npm audit` mức high sạch cho `api`, `web`, `device-request`, `assistant` | Log trên SHA phát hành; ghi rõ `assistant` không có `package.json` | **Đạt trên `5856c53`** (thêm `tools/testing`); `assistant` không có `package.json`. Chạy lại trên SHA phát hành |
| 9 | Lỗi trả client không lộ thông báo PostgreSQL hay SQL | Test gồm cả mã 45006–45009 | `/api` **đạt** (integration). `/rest` đã bỏ `details`/`hint`; `message` gốc vẫn nêu tên cột, bảng: **đề xuất chấp nhận rủi ro, chờ nhóm** |
| 10 | ADR 0011 và tài liệu ghi rõ dữ liệu phiếu gửi ra API bên thứ ba | Link tới đoạn tài liệu | **Đã sửa**: [ADR 0011](../adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md) |

**Tiêu chí xong:**

- [ ] Mã gộp vào `main` qua pull request được duyệt, CI xanh.
- [ ] Header SPDX hoặc `REUSE.toml`.
- [ ] Máy sạch: `cp .env.example .env && make up` vẫn chạy được.
- [ ] Có kiểm thử tự động cho quy tắc mới.
- [ ] README, `docs/`, OpenAPI và CHANGELOG được cập nhật nếu cần.

Phối hợp với `Enrique-Nguyen` cho phần APISIX và máy chạy bản Internet.


### #92 — Hồi quy toàn bộ và cài máy sạch

**Đã có:** biên bản ngày 28/11 cho mã của PR #101, gồm cài mới `full` và `demo-light` trên VM CI. Phạm vi lúc đó là nghiệm thu source, chưa gắn thẻ. Biên bản này **không thay thế** lần chạy trên SHA phát hành.

#### Điều kiện bắt đầu

- [x] PR #76, #77, #101 đã gộp.
- [ ] Đã gộp đợt 2, #83 và #90 (hoặc dời có lý do bằng văn bản). Lỗi #78–#88 đã sửa hoặc dời có lý do.
- [ ] Đóng băng mã, ghi SHA và tree.
- [ ] Bổ sung kịch bản cho #79, #82, #84, #85.

#### Chạy

Hồ sơ mặc định trong `.env.example` là `full`. Các script dưới đây nằm trong `tools/testing/` nếu không ghi khác.

| # | Bài | Lệnh | Cần |
|---|---|---|---|
| 1 | Cài máy sạch: hồ sơ mặc định (`full`) và `demo-light` | `cp .env.example .env`, rồi `node scripts/dxdesk.mjs up` | Máy sạch |
| 2 | Stack-test | `node scripts/dxdesk.mjs verify` | Stack |
| 3 | Hồi quy tuần 4: stack | `node tools/testing/week4-stack.mjs` | Tự động hóa bật |
| 4 | Hồi quy tuần 4: trình duyệt | `node tools/testing/week4-browser.mjs` | Tự động hóa bật |
| 5 | Nghiệm thu tuần 5: Wiki.js | `node tools/testing/week5-wiki.mjs` | Wiki.js |
| 6 | Nghiệm thu tuần 5: Metabase | `node tools/testing/week5-metabase.mjs` | Xem yêu cầu trong script |
| 7 | Trình duyệt OTP, tệp, EICAR | `node tools/testing/stack-browser.mjs` | ClamAV sẵn sàng |
| 8 | Thiết bị và PDF | `node tools/testing/week5-device.mjs` | Tự động hóa bật |
| 9 | Integration | `npm run integration --prefix tools/testing` | Không cần Docker |
| 10 | Migration | `node tools/testing/migration-test.mjs` | `psql` |
| 11 | Nhập CSV trên stack | `node tools/testing/csv-import-live.mjs` | Stack demo |
| 12 | Trợ lý | `assistant-conversations.mjs`, `week6-assistant.mjs`, `assistant-topics.mjs` | `full`, khóa AI |
| 13 | Mở lại phiếu | `node tools/testing/requester-reopen.mjs` | Stack demo |
| 14 | SSO, cấu hình, gateway | `native-sso.mjs`, `enterprise-config.mjs`, `gateway-test.mjs` | Xem yêu cầu trong từng script |
| 15 | E2E mới | mục [7](#7-cài-đặt-môi-trường-test-và-e2e) | Stack |

`node tools/testing/regression.mjs --allow-demo-writes` chạy tuần tự các bài 2–8 và 11–13; nó yêu cầu cây Git sạch. Chọn từng bài bằng `--only=week4-stack,week4-browser`. Bài 1, 9, 10, 14, 15 chạy riêng.

**Không chạy hai bài nghiệm thu cùng lúc trên một stack.**

#### Hồi quy tối thiểu (mục 9 của kế hoạch 17/11)

Cột "Bài" là số thứ tự ở bảng trên. Đây là ánh xạ đề xuất, cần xác nhận từng script thực sự kiểm hạng mục đó.

| Hạng mục | Bài | Kết quả |
|---|---|---|
| Employee A/B qua API và PostgREST | 2, 9 | |
| Xác nhận đề xuất AI | 12, E2E #79 | |
| n8n khởi động lại và chống trùng | 3, `node scripts/stack-test.mjs --restart-n8n` | |
| SLA | 3, 9 | |
| OTP, tệp, EICAR | 7 | |
| Thiết bị, PDF, JSON-LD | 8, 9 | |
| `config apply` | 14 | |
| Nhập CSV | 11 | |
| SSO bản Internet | Thử trên bản Internet | |
| Khôi phục bản sao lưu | Sao lưu rồi khôi phục trên project thử | |

Lệnh khôi phục **xóa dữ liệu hiện tại**. Chỉ chạy trên project thử tách biệt.

Phạm vi chốt ngày 28/11: có CI trên runner Ubuntu mới cho cả `full` và `demo-light`, ghi SHA, tree, hệ điều hành, phiên bản Docker, thời gian. Localhost đã có volume không được coi là máy sạch. Máy độc lập do người khác chạy, SSO bản Internet và quyết định phát hành là các gate riêng.

#### Máy sạch độc lập

Người chạy không phải người viết Compose, trên máy chưa từng chạy DX-Desk. Ghi: hệ điều hành, RAM, phiên bản Docker/Compose/Node, SHA, thời gian cài, mọi lỗi. VM CI và máy dev đã có volume không tính cho gate này.

- [ ] Biên bản ghi cả lượt fail và lượt chạy lại.
- [ ] Mỗi lỗi mới có issue riêng.
- [ ] Mục máy sạch còn treo trong `docs/phat-hanh-v0.5.0.md` được cập nhật.

### #93 — Phát hành v1.0.0

**Phụ thuộc:** #89 (W7-01, mã ở PR #96 đã gộp), #90, #91, #92; PR #76, #77 (đã gộp); lỗi #78–#88 đã sửa hoặc dời có lý do. Người phụ trách: `Enrique-Nguyen`. Người duyệt PR phát hành: `itsthquyen`.

| Bước | Việc |
|---|---|
| 1 | Tạo `docs/phat-hanh-v1.0.0.md` với bảng mốc M5–M6 và checklist. **Mỗi dòng bị dời phải ghi lý do** |
| 2 | CHANGELOG: mục `[1.0.0] - <ngày>` |
| 3 | Nâng version `0.5.0 → 1.0.0` ở `package.json` và lockfile của `api`, `web`, `device-request`; chuỗi trong `/api/health` (`controllers.ts`) và `openapi.yaml`; tìm toàn kho chuỗi `0.5.0` để rà |
| 4 | `THIRD-PARTY-NOTICES.md`: rà dependency mới (gồm `@playwright/test` nếu thêm), ghi việc trợ lý gọi Gemini; `reuse lint` |
| 5 | Gộp PR phát hành, CI xanh trên `main`, **chạy lại #92 trên SHA này** |
| 6 | Rà commit và tarball không có `.env`, credentials, token, `.local`, `work` |
| 7 | `git tag -a v1.0.0`, đẩy tag, `make release VERSION=1.0.0` |
| 8 | GitHub Release kèm `dx-desk-1.0.0.tar.gz`, **release notes theo mục `[1.0.0]` của CHANGELOG**, đóng milestone M6, chuyển mục dời sang M7 |
| 9 | Báo thầy kèm link release và bảng mốc, gồm cả mục còn treo của v0.5.0 |

Bảng mục dời trong `phat-hanh-v1.0.0.md`:

| Mục | Lý do dời | Rủi ro còn lại | Người nhận | Issue ở M7 |
|---|---|---|---|---|
| | | | | |

**Tiêu chí xong:**

- [ ] Release v1.0.0 có tarball `dx-desk-1.0.0.tar.gz`, release notes theo CHANGELOG.
- [ ] Milestone M6 đóng, các mục dời đã chuyển sang M7.
- [ ] `itsthquyen` đã duyệt PR phát hành.

**Chỉ gắn thẻ khi cả đội đồng ý.** Đẩy tag và tạo Release là thao tác công khai.

---

## 7. Cài đặt môi trường test và E2E

### 7.1. Máy hiện tại (kiểm ngày 29/11)

| Thành phần | Tình trạng |
|---|---|
| Hệ điều hành | Windows 11 Home |
| Phần cứng | 39,7 GB RAM, 20 luồng CPU; trống C: 75,5 GB, D: 289,3 GB |
| Node.js | v24.11.1 (dự án yêu cầu ≥ 22.12; CI dùng 22) |
| Git, GitHub CLI | Có; `gh` chưa đăng nhập |
| WSL | **Chưa cài** |
| Docker | **Không thấy** lệnh `docker` hay thư mục cài |
| GNU Make | Không thấy; dùng `node scripts/dxdesk.mjs` |
| Playwright | Đã có thư mục trình duyệt Chromium; vẫn chạy lệnh cài để đúng phiên bản |

RAM đủ cho hồ sơ `full` (`.env.example` khuyên khoảng 16 GB).

### 7.2. Bốn tầng kiểm thử

| Tầng | Nội dung | Cần Docker | Khi nào chạy |
|---|---|---|---|
| 0 | Unit: API, web, thiết bị, trợ lý, script | Không | Mỗi lần sửa |
| 1 | Integration: PostgreSQL 17 + PostgREST thật chạy cục bộ | Không | Khi đụng API hoặc CSDL |
| 2 | Trình duyệt với dữ liệu giả (fixture) | Không | Khi đụng giao diện |
| 3 | E2E trên stack thật: Keycloak, APISIX, API, n8n, ClamAV… | **Có** | Trước khi gộp và trước phát hành |

Có thể sửa và kiểm phần lớn #82, #84, #85 bằng tầng 0–1 trong lúc chưa có Docker.

### 7.3. Tầng 0–2

Chạy từ thư mục gốc. Cài một lần:

```powershell
npm ci --prefix apps/api
```

```powershell
npm ci --prefix apps/web
```

```powershell
npm ci --prefix apps/device-request
```

```powershell
npm ci --prefix tools/testing
```

Tầng 0:

```powershell
npm test --prefix apps/api
```

```powershell
npm test --prefix apps/web
```

```powershell
npm test --prefix apps/device-request
```

```powershell
node --test (Get-ChildItem apps/assistant/*.test.mjs).FullName
```

```powershell
node --test tests/seed-synthetic.test.mjs tests/setup-wiki.test.mjs tests/setup-directory.test.mjs tests/import-nhan-vien.test.mjs tests/backup.test.mjs
```

Tầng 1 (lần đầu tải PostgREST v16.4, có kiểm SHA-256):

```powershell
npm run integration --prefix tools/testing
```

Báo cáo ở `.local/reports/integration.json` và `integration.tap`. Bộ này dùng CSDL tạm riêng, không đụng dữ liệu của stack.

Tầng 2:

```powershell
Push-Location tools/testing; npx playwright install chromium; Pop-Location
```

```powershell
npm run browser --prefix tools/testing
```

**Làm ngay:** chạy tầng 0–2 trên `496a1a4` và ghi kết quả làm **baseline** trước khi sửa. Test nào fail sẵn trên Windows phải được ghi lại để không nhầm với lỗi do bản sửa.

### 7.4. Cài Docker cho tầng 3

Các bước này đổi cấu hình hệ thống, cần quyền quản trị và khởi động lại, nên **bạn tự thực hiện**.

1. Bật ảo hóa trong BIOS (Task Manager → Performance → CPU → *Virtualization: Enabled*).
2. Mở PowerShell **Run as administrator**:

```powershell
wsl --install
```

3. Khởi động lại máy, tạo tài khoản Linux nếu được hỏi.
4. Cài Docker Desktop từ trang chính thức `https://www.docker.com/products/docker-desktop/`, chọn backend WSL2. Đọc điều khoản giấy phép của Docker Desktop trước khi cài.
5. Nên chuyển vị trí đĩa Docker sang ổ D (Settings → Resources → Advanced) vì ổ C còn ít hơn.
6. Kiểm tra:

```powershell
docker version
```

```powershell
docker compose version
```

```powershell
docker run --rm hello-world
```

Nếu cần giới hạn RAM của WSL, tạo `%UserProfile%\.wslconfig` với `[wsl2]` và `memory=20GB`, rồi chạy `wsl --shutdown`.

### 7.5. Khởi chạy stack

**Cẩn thận:** máy đã có file `.env`. Đừng chép đè. So sánh với mẫu và tự thêm biến còn thiếu.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

| Hồ sơ | Có gì | Dùng cho |
|---|---|---|
| `demo-light` | Phiếu, n8n, Mattermost, Wiki.js | #84, #85, #88, #99, #100 |
| `full` | Thêm trợ lý AI, Qdrant, chỉ mục Wiki, Metabase | #78–#82, #97 |

- Đặt `COMPOSE_PROFILES` trong `.env` theo hồ sơ cần chạy.
- Chat thật cần `AI_API_KEY`. **Chỉ đặt trong `.env`**, không commit, không dán vào chat hay log.
- `.env.example` ghi Free Tier khoảng 20 request/ngày mỗi model, mỗi câu có công cụ tốn 2–3 request. Bộ 24 chủ đề có thể vượt hạn mức này.
- Hành vi của `full` khi để trống khóa AI **chưa được kiểm**.

```powershell
node scripts/dxdesk.mjs up
```

```powershell
node scripts/dxdesk.mjs verify
```

| Dịch vụ | Địa chỉ |
|---|---|
| Web | `http://localhost:9080` |
| Ứng dụng thiết bị | `http://localhost:9080/thiet-bi/` |
| Keycloak | `http://localhost:8080` |
| Mattermost / Wiki / Metabase | cổng 18065 / 18030 / 18031 |

Tài khoản demo (chỉ dùng cục bộ): `employee.a`, `employee.b`, `agent.1`, `manager.1`; mật khẩu xem `docs/cai-dat.md`.

Dừng và giữ dữ liệu:

```powershell
node scripts/dxdesk.mjs down
```

> `make reset` và `docker compose down -v` **xóa toàn bộ dữ liệu**. Chỉ dùng với stack thử.

| Sự cố | Cách xử lý |
|---|---|
| 502 sau khi build lại | `up` đã khởi động lại APISIX; nếu còn, khởi động lại service `apisix` |
| ClamAV chưa sẵn sàng, tải tệp báo 503 | Chờ tải xong cơ sở dữ liệu virus, xem `docker compose logs clamav` |
| Trùng cổng | Đổi `*_PORT` trong `.env`; lưu ý `redirectUris` trong realm đang ghi cổng 9080 |
| Script `.sh` lỗi `\r` trong container | Kiểm tra kết thúc dòng LF của file trong `infra/` và `scripts/` |

### 7.6. Bộ E2E

**Đã có sẵn** trong `tools/testing/` (dùng thư viện `playwright`, mỗi script tự kiểm bằng `assert`): `stack-browser`, `week4-stack`, `week4-browser`, `week5-wiki`, `week5-device`, `week5-metabase`, `assistant-conversations`, `week6-assistant`. Từ PR #101 có thêm `requester-reopen`, `assistant-topics`, `csv-import-live`, `clean-install`, `regression`.

**Đề xuất:** giữ nguyên các script đó làm gate. Thêm **Playwright Test** cho các ca mới của #79, #84, #85 để chạy riêng từng ca, có trace, ảnh và video khi fail.

> Đây là dependency phát triển mới (`@playwright/test`, giấy phép Apache-2.0). Cần cập nhật `THIRD-PARTY-NOTICES.md` và được nhóm đồng ý. Nếu không muốn thêm, viết theo kiểu script hiện có; các ca ở 7.7 chuyển đổi được.

Cài, đúng phiên bản `playwright` đang ghim:

```powershell
npm install --save-dev --save-exact @playwright/test@1.62.1 --prefix tools/testing
```

```powershell
Push-Location tools/testing; npx playwright install chromium; Pop-Location
```

Cấu trúc:

```
tools/testing/
  playwright.config.mjs
  e2e/
    helpers.mjs
    attachment-terminal.spec.mjs    # 85
    status-reason.spec.mjs          # 84
    assistant-confirm.spec.mjs      # 79
```

`playwright.config.mjs`:

```js
// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  workers: 1,                 // dùng chung một stack, không chạy song song
  retries: 0,                 // không che lỗi chập chờn
  timeout: 120_000,
  expect: { timeout: 30_000 },
  outputDir: '../../.local/reports/e2e-artifacts',
  reporter: [['list'], ['html', { outputFolder: '../../.local/reports/e2e-html', open: 'never' }]],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure', video: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

> Trace và ảnh có thể chứa token và mật khẩu demo. Giữ trong `.local/` (đã bị Git bỏ qua). Không tải lên nơi công khai và không chạy bộ này trên hệ thống thật.

`e2e/helpers.mjs`:

```js
// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { createHmac } from 'node:crypto';

const root = new URL('../../../', import.meta.url);
export const env = { ...parseEnv(await readFile(new URL('.env', root), 'utf8')), ...process.env };
export const base = `http://localhost:${env.APISIX_PORT}`;
const password = env.DEMO_USER_PASSWORD;   // đặt trong môi trường; xem docs/cai-dat.md

export async function token(username) {
  const response = await fetch(`${env.KEYCLOAK_PUBLIC_URL}/realms/${env.KEYCLOAK_REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'password', client_id: 'dxdesk-web', username, password }),
  });
  expect(response.status).toBe(200);
  return (await response.json()).access_token;
}

export async function api(identity, path, body, method = body === undefined ? 'GET' : 'POST', headers = {}) {
  const response = await fetch(base + '/api' + path, {
    method,
    headers: { Authorization: 'Bearer ' + identity, ...headers,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: await response.json().catch(() => null) };
}

export async function createVpnTicket(identity, title) {
  const created = await api(identity, '/tickets', {
    category_id: '10000000-0000-4000-8000-000000000001',
    title: `[SYNTHETIC E2E] ${title} ${Date.now()}`,
    description: 'Dữ liệu giả lập cho kiểm thử E2E.',
    fields: { client_version: 'OpenVPN Connect 4.2', error_message: 'Connection timeout' },
  });
  expect(created.status).toBe(201);
  return created.data;
}

export async function login(page, username) {
  await page.goto(base);
  await page.getByRole('button', { name: 'Đăng nhập hệ thống (SSO)', exact: true }).click();
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();
  await expect(page.getByRole('button', { name: /Đăng xuất/ })).toBeVisible();
}

export const subject = jwt => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')).sub;
export const proof = (owner, scope, body) => createHmac('sha256', env.ASSISTANT_ACTION_KEY)
  .update(JSON.stringify([owner, scope, body])).digest('hex');
```

Đăng nhập lại trong mỗi ca là cách đơn giản, đủ cho số ca ít. Giới hạn tần suất của gateway có thể trả 429 nếu gọi dồn; giữ `workers: 1`.

Thêm vào `scripts` của `tools/testing/package.json`: `"e2e": "playwright test"`.

`DEMO_USER_PASSWORD` không có trong `.env.example`. Trước khi chạy, đặt biến này cho phiên PowerShell, thay phần trong ngoặc nhọn bằng mật khẩu demo ghi ở `docs/cai-dat.md`:

```powershell
$env:DEMO_USER_PASSWORD = '<mật-khẩu-demo>'
```

```powershell
npm run e2e --prefix tools/testing
```

```powershell
Push-Location tools/testing; npx playwright test e2e/assistant-confirm.spec.mjs --headed; Pop-Location
```

```powershell
Push-Location tools/testing; npx playwright show-report ../../.local/reports/e2e-html; Pop-Location
```

### 7.7. Ca E2E mẫu

**#85:**

```js
import { test, expect } from '@playwright/test';
import { token, api, createVpnTicket, login, base } from './helpers.mjs';

test('#85: cancelled ticket rejects uploads and hides the drop zone', async ({ page }) => {
  const employee = await token('employee.a');
  const ticket = await createVpnTicket(employee, 'attachment guard');
  await expect.poll(async () => (await api(employee, `/tickets/${ticket.id}`)).data.status,
    { timeout: 60_000 }).not.toBe('new');          // chờ n8n định tuyến khi bật tự động hóa
  const cancelled = await api(employee, `/tickets/${ticket.id}/status`,
    { to: 'cancelled', note: 'Hủy dữ liệu kiểm thử' }, 'PATCH');
  expect(cancelled.status).toBe(200);
  const upload = await api(employee, `/tickets/${ticket.id}/attachments`,
    { file_name: 'a.txt', content_type: 'text/plain', content_base64: Buffer.from('x').toString('base64') });
  expect(upload.status).toBe(409);
  await login(page, 'employee.a');
  await page.goto(`${base}/tickets/${ticket.id}`);
  await expect(page.getByText('không thêm tệp được')).toBeVisible();
  await expect(page.locator('#attachment-upload')).toHaveCount(0);
});
```

Nếu `AUTOMATION_ENABLED=false`, bỏ đoạn `expect.poll` vì phiếu giữ `new`.

**#84:**

```js
import { test, expect } from '@playwright/test';
import { token, api, createVpnTicket, login, base } from './helpers.mjs';

test('#84: cancellation needs a reason on API and in the browser', async ({ page }) => {
  const employee = await token('employee.a');
  const ticket = await createVpnTicket(employee, 'reason required');
  const rejected = await api(employee, `/tickets/${ticket.id}/status`, { to: 'cancelled' }, 'PATCH');
  expect(rejected.status).toBe(422);

  await login(page, 'employee.a');
  await page.goto(`${base}/tickets/${ticket.id}`);
  await page.getByRole('button', { name: 'Hủy phiếu', exact: true }).click();
  const submit = page.locator('form[aria-labelledby="transition-dialog-title"] button[type="submit"]');
  await submit.click();
  await expect(page.locator('#transition-note-error')).toBeVisible();
  await page.locator('#transition-note').fill('Sự cố đã tự hết sau khi khởi động lại');
  await submit.click();
  await expect.poll(async () => (await api(employee, `/tickets/${ticket.id}`)).data.status).toBe('cancelled');
});
```

Khi n8n đổi phiếu trong lúc trang đang mở, thao tác có thể nhận 409 do `expected_version`. Chờ phiếu tới `assigned` rồi mới mở trang.

**#79 — dựng đề xuất không cần gọi mô hình.** Ca này tạo đề xuất qua API hội thoại bằng chữ ký HMAC, nên kết quả ổn định và không tốn hạn mức AI. Vẫn cần hồ sơ `full` vì `/api/assistant/confirm` do dịch vụ trợ lý phục vụ.

```js
import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { token, api, login, base, subject, proof } from './helpers.mjs';

test('#79: retry after a lost confirm response shows the created ticket once', async ({ page }) => {
  const employee = await token('employee.a'); const owner = subject(employee);
  const signed = (path, scope, body) => api(employee, path, body, 'POST',
    { 'X-DXDesk-Assistant-Proof': proof(owner, scope, body) });

  const session = (await api(employee, '/assistant-sessions', {})).data.id;
  const turn = randomUUID(), proposalId = randomUUID(), title = `[SYNTHETIC E2E] confirm ${Date.now()}`;
  expect((await signed(`/assistant-sessions/${session}/turns/start`, `start:${session}`,
    { request_id: turn, question: 'Tạo phiếu lỗi VPN' })).status).toBe(200);
  expect((await signed(`/assistant-sessions/${session}/turns/${turn}/finish`, `finish:${session}:${turn}`, {
    answer: 'Đề xuất tạo phiếu.', status: 'complete',
    metadata: { steps: [], sources: [], proposal: {
      id: proposalId, label: 'Tạo phiếu hỗ trợ', tool: 'create_ticket', status: 'pending',
      expires_at: new Date(Date.now() + 300_000).toISOString(),
      fields: { title, description: 'Phiếu giả lập cho kiểm thử E2E.', category: 'vpn' } } },
  })).status).toBe(200);

  await login(page, 'employee.a');
  await page.goto(`${base}/tro-ly?chat=${session}`);
  let dropped = false;
  await page.route('**/api/assistant/confirm', async route => {
    if (dropped) return route.continue();
    dropped = true;
    const response = await route.fetch();       // server đã tạo phiếu
    expect(response.status()).toBe(200);
    await route.abort('connectionreset');       // trình duyệt không nhận được
  });
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();

  // Sau bản sửa: web đồng bộ lại hội thoại, hoặc người dùng bấm lại.
  const link = page.getByRole('link', { name: 'Xem phiếu vừa tạo' });
  const retry = page.getByRole('button', { name: 'Xác nhận', exact: true });
  await expect(link.or(retry).first()).toBeVisible();
  if (!(await link.isVisible())) await retry.click();
  await expect(link).toBeVisible();
  await expect(page.getByText('Đề xuất đã hết hạn.')).toHaveCount(0);

  const found = await api(employee, '/assistant-tools/similar_tickets', { query: title });
  expect(found.data.data).toHaveLength(1);
});
```

Điều kiện: `ASSISTANT_ACTION_KEY` trong `.env` phải trùng khóa stack đang dùng. Trên mã hiện tại ca này **phải fail**; hãy chạy trước khi sửa để xác nhận nó tái hiện đúng lỗi.

**#82** không có hành vi nhìn thấy trên giao diện, kiểm ở tầng 1.

### 7.8. Đưa E2E vào CI

Thêm bước vào job `stack` trong `.github/workflows/ci.yml`, sau khi stack đã chạy:

```yaml
      - name: E2E cho quy tắc phiếu (#84, #85)
        run: npm run e2e --prefix tools/testing -- attachment-terminal status-reason
        env:
          DEMO_USER_PASSWORD: ${{ env.DEMO_USER_PASSWORD }}
```

- Khai báo mật khẩu demo trong `env` của job, giống nguồn mà các script hiện có dùng.
- Artifact của job đã gồm `.local/reports/`. Trace có thể chứa token ngắn hạn của stack CI; cân nhắc loại `e2e-artifacts` khỏi upload.
- Ca #79 cần hồ sơ `full` có dịch vụ trợ lý. Xác nhận hồ sơ của job trước khi thêm.
- Không đưa `AI_API_KEY` vào CI.

---

## 8. Ma trận kiểm thử

Ký hiệu: ● bắt buộc, ○ nên có, — không áp dụng.

| Issue | Tầng 0 | Tầng 1 | Tầng 2 | Tầng 3 | Thử tay |
|---|---|---|---|---|---|
| #78 | ● trợ lý | ● | — | ● token ngắn | — |
| #79 | ● trợ lý, web | ● | — | ● `assistant-confirm.spec` | ○ |
| #80 | ● `context.test` | — | — | ○ | — |
| #81 | ● web | — | — | ○ chặn mạng | ○ |
| #82 | ○ | ● khóa và không ghi | — | ○ `assistant-conversations` | — |
| #83 | ● web, thiết bị | — | ● | ● browser tuần 3, 4 | ● tương phản, bàn phím |
| #84 | ● `workflow.test` | ● API và REST | — | ● `status-reason.spec` | — |
| #85 | ● web | ● | — | ● `attachment-terminal.spec` | ○ |
| #88 | ● | ● | — | ● `requester-reopen` | — |
| #90 | ● `check-secrets` | ○ lỗi SQL | — | ● header, 429, cổng | ● quét từ máy ngoài |
| #91 | — | — | — | — | ● walkthrough |
| #92 | ● | ● | ● | ● toàn bộ | ● máy sạch |
| #93 | ● | ● | ● | ● trên SHA gắn thẻ | ● rà tarball |
| #97 | ● mock giọng nói | — | — | ● `assistant-topics` | ● thiết bị thật |
| #98 | — | ● migration, config | — | ● cài mới | — |
| #99 | ● | — | ○ | ● `week4-browser` | ○ |
| #100 | ○ | — | — | ● up hai lần, restart | — |
| #102 | ● `backup.test` | — | — | ● backup rồi verify | — |

---

## 9. Rủi ro và quyết định cần chốt

### Cần chốt trước khi làm

| # | Câu hỏi | Đề xuất | Người quyết |
|---|---|---|---|
| 1 | #83 trước hay sau nhóm B? | Sau, trừ khi #83 đã sẵn sàng | `Enrique-Nguyen` |
| 2 | Staff bấm "Tiếp tục xử lý" có cần lý do? (#84) | Không | Cả đội |
| 3 | Chặn tải tệp, hay ghi ADR và đóng `wontfix`? Phiếu `resolved` có được thêm tệp? (#85) | Chặn; `resolved` vẫn được | Cả đội |
| 4 | API lọc phiếu trong nhánh giao diện có thuộc #83? | Tách PR | `Enrique-Nguyen` |
| 5 | Thêm `@playwright/test`? | Có | Cả đội |
| 6 | Giữ token 900 giây? (#90) | Giữ, ghi chấp nhận rủi ro | Cả đội |
| 7 | Bản Internet có là điều kiện của v1.0.0? | Chốt trước đợt 4 | Cả đội |

### Rủi ro

| Rủi ro | Ảnh hưởng | Giảm thiểu |
|---|---|---|
| PR #101 thay đổi lớn (61 file) mới gộp | Lỗi chưa phát hiện đi vào bản phát hành | Hậu kiểm theo mục 4, chạy lại ở #92 |
| #91, #97 đã đóng, chưa kiểm lại phần còn thiếu | Mất dấu walkthrough và thử giọng thật | Hỏi nhóm; tạo issue theo dõi nếu thiếu |
| Xung đột giữa #83 và các bản sửa | Mất tính năng khi giải xung đột | Gộp theo thứ tự, chạy lại test sau mỗi lần |
| Trùng số migration | Sai thứ tự migration | Chốt số ngay trước khi merge |
| #84 đổi hợp đồng API | Client hoặc script cũ lỗi 422 | Rà mọi nơi gọi, ghi CHANGELOG |
| CSP làm hỏng đăng nhập hoặc dashboard | Không dùng được | Chạy Report-Only trước |
| Hạn mức Gemini | Bài chat fail không do mã | Ca E2E không phụ thuộc mô hình; ghi rõ lỗi do hạn mức |
| Không có máy sạch thứ hai | Chặn #92, #93 | Hẹn người và máy sớm |
| Máy này chưa có Docker | Chưa chạy được tầng 3 | Cài ở đợt 0; tầng 0–2 làm song song |

---

## 10. Checklist tổng

Dấu `[x]` ở danh sách này nghĩa là **xong ở local**, chưa phải đã gộp hay đã đóng issue.

- [x] #85, #84, #82, #79: mã, test, tài liệu
- [ ] #85, #84, #82, #79: E2E trên stack, PR, review, CI
- [x] #90: secret, header gateway, lỗi `/rest`, realm công khai, mẫu proxy, kiểm cổng và ảnh, audit, ADR 0011
- [ ] #90: nghiệm thu trên APISIX, Keycloak, máy chủ thật; các quyết định của nhóm
- [x] #83: token, bỏ trang trí, `DESIGN.md`, đo tương phản chữ tự động
- [ ] #83: duyệt thiết kế, bàn phím, ảnh hướng dẫn, browser trên stack, xử lý nhánh của Enrique
- [x] Hậu kiểm phần local của #78, #80, #81, #88, #98 (migration), #99 (bố cục 812×375), #102 (`backup.test`)
- [ ] Hậu kiểm trên stack: #78, #81, #88, #98, #99, #100, #102
- [ ] Walkthrough #91 và thử giọng thật #97
- [x] Công cụ đánh giá W6 chuyển sang API tương thích OpenAI
- [ ] #92: hồi quy trên SHA phát hành, máy sạch, biên bản
- [x] #93: bản nháp tài liệu phát hành
- [ ] #93: version, CHANGELOG, tag, Release, đóng milestone

### Nhật ký trong ngày

Phần dưới giữ nguyên làm lịch sử; số liệu và trạng thái trong đó là tại thời điểm ghi. Trạng thái mới nhất ở [mục 0](#0-trạng-thái-thực-hiện).

### Đợt 0 — Môi trường và baseline

**Nhật ký thực hiện 29/11/2026 (local, chưa commit):** cây làm việc ban đầu chỉ có file kế hoạch chưa được Git theo dõi; giữ nhánh `develop-quyennnv`. Chưa sửa mã ứng dụng. Không tự thực hiện commit/push/PR/tag/release, cài WSL/Docker hay thao tác dữ liệu stack.

- [x] Baseline API: `npm test --prefix apps/api` — build đạt, 81/81 test đạt.
- [x] Baseline web: `npm test --prefix apps/web` — 22 file, 254/254 test đạt. Có cảnh báo React `act(...)` ở test AssistantPage; chưa sửa ngoài phạm vi.
- [x] Baseline trợ lý và script: `node --test apps/assistant/*.test.mjs tests/seed-synthetic.test.mjs tests/setup-wiki.test.mjs tests/setup-directory.test.mjs tests/import-nhan-vien.test.mjs tests/backup.test.mjs` — 74/74 test đạt; không thay thế hậu kiểm stack thật.
- [x] Kiểm tra shell hiện tại: Node v24.11.1, npm 11.2.0; không tìm thấy `docker`/`psql` trong PATH. API, web, tools/testing có node_modules; device-request chưa có.
- [x] Baseline device-request: `npm ci --prefix apps/device-request`, sau đó `npm test --prefix apps/device-request` — 5 file, 30/30 test đạt.
- [x] Baseline integration: `npm run integration --prefix tools/testing` — PostgreSQL 17.10 + PostgREST 16.4, 39/39 test đạt trên CSDL tạm biệt lập; đã dừng CSDL. Báo cáo `.local/reports/integration.json` và `integration.tap`.
- [ ] Baseline trình duyệt fixture: đã chạy `npm run browser --prefix tools/testing`, FAIL có sẵn trước khi sửa mã: `browser-smoke.mjs:44` hết 30 giây chờ thông báo “Dịch vụ đăng nhập hiện không thể kết nối.”. Bằng chứng `.local/reports/browser.json` và `web-*.png`; cần điều tra, không tính tầng 2 đạt.
- [x] Người dùng chốt trong phiên 29/11: áp dụng quy tắc đề xuất #84/#85; làm phần `itsthquyen` trước (#85, #84, #82, #79, #90), #83 chỉ rà soát chưa sửa nhánh người khác; đồng ý thêm `@playwright/test` ghim phiên bản cùng lockfile và thông báo giấy phép. Các quyết định bản Internet/token và gate phát hành vẫn chưa chốt.
- [ ] Cài dependency, chạy tầng 0–2 trên `496a1a4`, ghi kết quả
- [ ] Cài WSL2 và Docker Desktop
- [ ] Chạy stack `demo-light`, `verify` đạt
- [ ] Chạy stack `full` khi cần trợ lý
- [ ] Chốt các câu hỏi ở mục 9

### Đợt 1 — PR #101
- [x] Gộp vào `main`, 10 issue đã đóng
- [ ] Hậu kiểm #78, #80, #81, #88
- [ ] Hậu kiểm #98, #99, #100, #102
- [ ] Xác nhận walkthrough tài liệu #91
- [ ] Xác nhận thử giọng thật #97

### Đợt 2 — 4 lỗi

**Nhật ký triển khai local 29/11/2026:** chưa commit/PR/CI, chưa nghiệm thu stack thật; các checkbox issue tổng vẫn để mở.

- [x] #85: đã thêm kiểm tra API trước scan/storage, migration 030 chặn INSERT, web nhận trạng thái để ẩn upload và giữ download; cập nhật contract/OpenAPI/CHANGELOG/hướng dẫn. Agent ghi nhận test fail trước sửa (unit 3 fail, integration 2 fail, web 4 fail); phiên chính đã đọc diff và chạy lại API 85/85, integration 42/42 đạt. Web chạy lại lần đầu 265/266 (lỗi tìm nhãn form từ chối), lần sau 266/266 đạt; không xóa dấu vết lượt fail.
- [ ] #85: kiểm trình duyệt riêng cho closed/cancelled/resolved, stack thật và review/CI.
- [x] Đã khắc phục dependency local thiếu `@fontsource/be-vietnam-pro` bằng `npm ci --prefix apps/web`, không đổi manifest/lockfile; chạy lại browser-smoke đạt 12/12. Đây là kết quả sau sửa local, không thay lịch sử baseline fail.
- [ ] #84: đã triển khai máy trạng thái, ánh xạ 45008, migration 031 null-safe, test và tài liệu; agent báo API 86/86, integration 46/46, seed 10/10. Chờ phiên chính rà diff và chạy lại. DTO hiện chặn note trắng/quá 2000 bằng 400, thiếu/ngắn 1–4 bằng 422; tài liệu đã nêu khác biệt so với đề xuất ban đầu. Fetch không gửi trực tiếp header tiếng Việt ngoài ByteString; API JSON hỗ trợ UTF-8, header percent-encoded không được giải mã.
- [ ] #82: đã đổi GET thành SELECT không khóa/ghi, chiếu lượt hết lease thành interrupted; agent báo test trước sửa timeout có giới hạn, sau sửa đạt. Không tạo index 032 khi chưa có EXPLAIN dưới role authenticated. Chờ phiên chính nghiệm thu.
- [ ] #79: đã sửa lookup applied, trả kết quả cũ khi confirm lại, web đồng bộ lịch sử và tra trang cũ; agent báo test fail trước sửa và API 86/86, integration 47/47, assistant 34/34, web 269/269/build đạt. Chờ phiên chính rà diff, chạy lại và kiểm browser.

- [ ] #85
- [ ] #84
- [ ] #82
- [ ] #79
- [x] Cài Playwright Test 1.62.1 và 3 file spec; `npm run e2e --prefix tools/testing -- --list` nhận đủ 3 ca. Đã cập nhật lockfile và THIRD-PARTY-NOTICES. Đây chỉ là discovery, **chưa chạy E2E stack**.

**Xác minh cuối nhóm B tại phiên chính:**
- [x] Đọc diff logic #84/#82/#79, kiểm API/CSDL và rà chéo độc lập; sửa mô tả ranh giới upload: phải `begin_attachment` commit, không phải chỉ qua SELECT đầu tiên.
- [x] `npm test --prefix apps/api`: 86/86; `npm run integration --prefix tools/testing`: 47/47; `node --test apps/assistant/*.test.mjs`: 34/34. Integration chạy PostgreSQL/PostgREST thật biệt lập; ClamAV/SeaweedFS là mock.
- [x] `npm run build --prefix apps/web` và `npm test --prefix apps/web`: build đạt, 269/269. Một lượt build trước đó lỗi Windows libuv `UV_HANDLE_CLOSING` sau Vite; lượt cuối hoàn tất cả build/license/test. Cảnh báo React act vẫn còn.
- [x] `npm run browser --prefix tools/testing`: 15/15, gồm #85 đóng/hủy/giải quyết + download, #84 validation lý do, #79 mất phản hồi rồi đồng bộ applied. Dev server Vite và Chromium được harness khởi động/dừng; dữ liệu và SSO fixture, không dùng tài khoản thật.
- [x] Đã xem ảnh `.local/reports/web-85-closed.png` và `web-79-confirm-reconciled.png`; báo cáo `.local/reports/browser.json` ghi 15 ca. Có thêm ảnh cancelled/resolved.
- [x] `npm run check --prefix tools/testing`, `node scripts/dxdesk.mjs config validate`, `git diff --check` đạt; numstat thường và ignore-cr-at-eol khớp.
- [ ] Migration runner riêng: lượt trước chưa chạy vì thiếu PATH; phiên tiếp 29/11 tìm thấy `.local/bin/psql-17.10/pgsql/bin/psql.exe`. Lượt đầu đã chạy CSDL tạm: áp 34 SQL, rerun giữ dữ liệu/timestamp, chặn checksum đổi, rollback DDL/ledger và upgrade tuần 2 đều qua; FAIL assertion cuối `/\nt\n/` vì psql Windows trả CRLF. Đã sửa assertion nhận LF/CRLF; chạy lại toàn bộ đạt 6/6, gồm giữ placeholder tùy chỉnh. Báo cáo `.local/reports/migrations.json` có `passed: true`; CSDL tạm đã dừng, không sửa migration đã áp dụng và không đụng CSDL stack thật.
- [x] Migration runner local đã nghiệm thu đầy đủ với `PATH="/d/MaNguonMo/.local/bin/psql-17.10/pgsql/bin:$PATH" node tools/testing/migration-test.mjs`; không thay PATH hệ thống.
- [x] REUSE local 29/11: tìm thấy REUSE 6.2.0 ở `.local/python-tools`, nhưng Python launcher trỏ `D:\python.exe` không tồn tại. Đã tải Python 3.12.10 embedded từ python.org vào `.local/bin`, xác minh Authenticode Valid / Python Software Foundation; bổ sung wheel `charset-normalizer==3.4.4` từ PyPI, đối chiếu SHA-256 metadata, không đổi dependency ứng dụng/PATH hệ thống. Chạy `reuse lint` qua Python portable đạt REUSE Specification 3.3: 390/390 file đủ copyright và license, 0 missing/bad/read errors. Bằng chứng `.local/reports/reuse-lint.txt`.
- [ ] E2E stack chưa chạy: thiếu Docker/stack local. Các spec yêu cầu `E2E_ALLOW_DEMO_WRITES=true`, `E2E_BASE_URL`, `KEYCLOAK_PUBLIC_URL`, `KEYCLOAK_REALM`, `DEMO_USER_PASSWORD`; #79 thêm `ASSISTANT_ACTION_KEY`. Chỉ nhận origin loopback; không tự đọc `.env`, không dùng mật khẩu mặc định; không đăng secret vào chat/log. Giữ artefact dưới `.local/`, không upload công khai.
- [ ] Chưa commit/push/PR và chưa chạy CI từ xa; workflow đã được bổ sung local theo xác nhận sau đó của người dùng. Các issue tổng và tiêu chí phát hành vẫn chưa hoàn tất.

**Trạng thái bàn giao local:** #84/#82/#79 đã được phiên chính xác minh bằng các kết quả ở trên (không còn chỉ dựa báo cáo agent). Các dòng nhật ký trước đó giữ nguyên để thể hiện tiến trình. Phiên tiếp 29/11 đã hoàn tất migration runner/REUSE. Còn E2E stack thật, CI trên SHA được push và review; #83 chưa sửa theo phạm vi đã chốt. Không tự cài WSL/Docker hoặc thay `.env` thật.

**Hậu kiểm local bổ sung 29/11 (chưa commit/push):**
- [x] `npm run build --prefix apps/device-request` đạt, có bundle license; `npm test --prefix apps/device-request` đạt 30/30.
- [x] `npm run check --prefix tools/testing` và `git diff --check` đạt sau sửa assertion migration. Công cụ Python/encoding và báo cáo nằm trong `.local/`, xác nhận bằng `git check-ignore`.
- [ ] `node --test tests/*.test.mjs`: 163/164 đạt, một ca FAIL tại `tests/week6-evaluate.test.mjs:115`, vẫn kỳ vọng `temperature: 0, num_predict: 120`. Đã chạy lại và lưu `.local/reports/local-script-tests.tap`; không bỏ test hoặc đổi assertion để che lỗi.
- [ ] Công cụ đánh giá W6 cần chuyển đồng bộ từ Ollama sang OpenAI-compatible: `tools/testing/week6-evaluate.mjs` vẫn dùng `/api/tags`, `/api/chat`, options/done/message.content/model digest của Ollama; API hiện dùng chat/completions và choices. ADR 0011 đã ghi khoản này. Sửa một assertion không đủ; cần cập nhật request/parser/provenance/scoring và mock tests cùng nhau, không tự gọi AI thật hoặc dùng endpoint ghi gợi ý vào DB.

Lệnh tái chạy REUSE tại Git Bash (Python portable, không cần sửa PATH):
```sh
.local/bin/python-3.12.10/python.exe -c "import sys,runpy; sys.path.insert(0,r'D:\MaNguonMo\.local\python-tools'); sys.argv=['reuse','lint']; runpy.run_module('reuse',run_name='__main__')"
```

### Đợt 3 — Giao diện
- [ ] #83: giải xung đột, tách PR, tài liệu thiết kế, kiểm tương phản

### Đợt 4 — Hardening

**Tiến độ local 29/11:**
- [x] Thêm `DXDESK_DEPLOYMENT=local|public`, guard trước mọi ghi bootstrap/lệnh Docker; phát hiện secret mẫu, URL sai chế độ, ưu tiên biến shell như Compose; không in giá trị. Test biệt lập chứng minh không gọi Docker/không sửa file khi bị từ chối.
- [x] Rà chéo và sửa hai lỗi: chặn biến shell rỗng ghi đè secret tự sinh; chặn `COMPOSE_PROFILES=*` vì bootstrap chưa hỗ trợ đồng nhất. Phiên chính chạy `node --test tests/check-secrets.test.mjs`: 43/43 đạt.
- [x] Cập nhật README, vận hành, CHANGELOG; bổ sung ADR 0011 về lịch sử/tóm tắt và dịch vụ nhận/đọc giọng nói.
- [x] `npm audit --omit=dev --audit-level=high` tại api, web, device-request, tools/testing: cả bốn 0 lỗ hổng. Assistant không có package.json riêng. Đây là working tree local, chưa phải SHA phát hành.
- [ ] Public deployment: chủ động dừng trước bootstrap ngay cả khi secret hợp lệ; luồng hiện tại vẫn dựa vào localDemo, chưa được phép coi guard là hỗ trợ triển khai Internet. Chờ chốt domain/reverse proxy/chính sách realm và nghiệm thu thật.
- [x] Người dùng chốt làm local trước, giữ bản Internet là gate riêng; cho phép sửa CI trong working tree, không push/kích hoạt từ xa.
- [x] Đã thêm test secret và 3 E2E vào `.github/workflows/ci.yml`; E2E chạy sau stack full bật automation, khóa đọc từ `.env` trong runner không in ra log, không cần AI_API_KEY. Loại e2e-artifacts/e2e-html khỏi upload artifact. Phiên chính đã đọc diff, chạy check-config/YAML và git diff --check đạt.
- [ ] Chưa chạy workflow trên GitHub; chưa sửa APISIX/header, Keycloak runtime, firewall hoặc máy ngoài. Không có Docker để nghiệm thu. Không được ghi CI xanh hoặc public-ready.
- [ ] #90: secret
- [ ] #90: cổng
- [ ] #90: APISIX và header
- [ ] #90: Keycloak
- [ ] #90: ảnh Docker, audit, lỗi trả client, ADR 0011

### Đợt 5 — Phát hành
- [ ] #92: đóng băng SHA, hồi quy toàn bộ, máy sạch, biên bản
- [ ] #93: version, CHANGELOG, tag, release, đóng milestone
