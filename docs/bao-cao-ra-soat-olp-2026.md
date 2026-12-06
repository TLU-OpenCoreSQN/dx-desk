<!--
SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
SPDX-License-Identifier: Apache-2.0
-->

# DX-Desk: Báo cáo rà soát hồ sơ dự thi OLP 2026

> **Lưu ý về phạm vi lịch sử:** báo cáo dưới đây ghi nhận source `98d590f`, không phải checklist nghiệm thu
> hiện tại. README Anh/Việt, mục lục, `COPYRIGHT.txt` và giấy phép nhóm trong image đã được bổ sung sau đó.
> Source hiện tại còn sinh notices runtime cho API, kèm MIT bổ sung cho fontkit/dfa/brotli và notice Apache
> của Google; xem [hồ sơ API](../apps/api/legal/README.md). README và [kiến trúc](kien-truc.md) đã sửa ánh xạ
> ba tầng và nêu rõ giới hạn dữ liệu/GitOps. Những ghi nhận cũ tương ứng không còn là lỗi đang mở.
> Các bổ sung này không tạo release mới hoặc chứng minh đã triển khai lakehouse, IT/OT hay lineage đầy đủ.

> **Cập nhật v1.0.0:** quyền phân phối Core14 và giấy phép nhúng trong chữ ký ClamAV đã có
> [bằng chứng riêng](legal/data-licensing.md); xem [audit hiện hành](ra-soat-giay-phep.md) và
> [checklist phát hành](phat-hanh-v1.0.0.md). Kết luận cũ bên dưới được giữ làm lịch sử, không thay hồ sơ 1.0.0.

**Ngày kiểm tra:** 03/12/2026, múi giờ Việt Nam.  
**Phiên bản đối chiếu:** `98d590f4029ff4ebbaa17f5d4d7f174d7edc9345` trên `origin/main`.  
**Đội:** TLU-OpenCoreSQN, Trường Đại học Thủy lợi.  
**Phạm vi:** giấy phép, bản quyền, README, mức đáp ứng đề thi và bài học từ SmartAir-City (LVQ).

> **Kết luận:** DX-Desk có nền tảng kỹ thuật và hồ sơ nguồn mở khá đầy đủ, nhưng chưa nên tuyên bố đã hoàn tất toàn bộ hồ sơ dự thi. Header SPDX đã đạt; còn thiếu `COPYRIGHT.txt`, README tiếng Anh và mục lục đánh số. Cần làm rõ n8n, bổ sung notices khi phân phối, sửa cách mô tả ba tầng và chốt một release chứa đúng phần sẽ trình diễn.

## Mục lục

1. [Kết quả theo năm yêu cầu](#1-kết-quả-theo-năm-yêu-cầu)
2. [Phạm vi và bằng chứng kiểm tra](#2-phạm-vi-và-bằng-chứng-kiểm-tra)
3. [Đối chiếu thể lệ và hồ sơ nguồn mở](#3-đối-chiếu-thể-lệ-và-hồ-sơ-nguồn-mở)
4. [Đối chiếu đề thi kỹ thuật DX-OS](#4-đối-chiếu-đề-thi-kỹ-thuật-dx-os)
5. [Header giấy phép và COPYRIGHT.txt](#5-header-giấy-phép-và-copyrighttxt)
6. [Thư viện npm và nội dung đóng gói](#6-thư-viện-npm-và-nội-dung-đóng-gói)
7. [Dịch vụ Docker, phông chữ và AI](#7-dịch-vụ-docker-phông-chữ-và-ai)
8. [README song ngữ và cách trình bày](#8-readme-song-ngữ-và-cách-trình-bày)
9. [Bài học từ SmartAir-City](#9-bài-học-từ-smartair-city)
10. [Thứ tự hoàn thiện trước khi nộp](#10-thứ-tự-hoàn-thiện-trước-khi-nộp)
11. [Nguồn và cách kiểm tra lại](#11-nguồn-và-cách-kiểm-tra-lại)

## 1. Kết quả theo năm yêu cầu

| Yêu cầu | Kết quả | Việc cần làm |
|---|---|---|
| Ghi giấy phép đầu file code | **Đạt trong phạm vi quét** | 294/294 file mã nguồn và cấu hình có hỗ trợ chú thích đều có hai dòng SPDX trong 12 dòng đầu. Giữ CI REUSE. |
| Có `COPYRIGHT.txt` | **Chưa đạt** | Chưa có trong cây mã đã đồng bộ. Thêm thông báo bản quyền và phạm vi các giấy phép, theo mẫu ở mục 5. |
| README có tiếng Anh, mục lục đánh số | **Chưa đạt phần bổ sung** | README tiếng Việt đã có hướng dẫn chạy; chưa có `README.en.md`, chưa có mục lục và hệ thống số mục thống nhất. |
| Ngắn gọn, đúng điều giám khảo cần xem | **Đạt một phần** | Giảm thuật ngữ tiến độ nội bộ; sửa ánh xạ Tầng 2/Tầng 3; nêu bài toán, bằng chứng và giới hạn ngay đầu tài liệu. |
| Thư viện/package phù hợp giấy phép | **Có điều kiện** | Chưa thấy xung đột rõ trong metadata npm; còn rủi ro n8n và thiếu notices của một số gói khi phân phối. Không đồng nhất kết quả REUSE với việc đã kiểm hết giấy phép dependency. |

**Ba việc ưu tiên cao nhất:** làm rõ phạm vi sử dụng n8n; bổ sung hồ sơ bản quyền/giấy phép của sản phẩm phân phối; sửa tài liệu và release để giám khảo thấy đúng tính năng ở đúng phiên bản.

`COPYRIGHT.txt`, README tiếng Anh và đánh số mục lục là yêu cầu cụ thể của nhóm/thầy được đưa vào lần rà soát này. Hai bài VFOSSA được đối chiếu không quy định riêng tên file `COPYRIGHT.txt` hoặc bắt buộc README song ngữ; không nên gán các chi tiết đó thành điều khoản nguyên văn của BTC.

## 2. Phạm vi và bằng chứng kiểm tra

### 2.1. Mã nguồn đã dùng

Đã chạy `git fetch --all --tags`, sau đó đồng bộ fast-forward từ `origin/main`. Nhánh local đang là `merge/all-into-main`; upstream cũ đã không còn trên remote nên lệnh pull thông thường không dùng được. `git pull --ff-only origin main` hoàn tất, lấy thêm 5 commit và cập nhật 35 file.

Bản sao kiểm tra chứa **416 file được Git quản lý**, gồm 63 file Markdown; 294 file thuộc nhóm code/cấu hình có thể ghi chú thích; bốn manifest npm và bốn lockfile. Rà toàn bộ danh mục, header, khai báo dependency, Dockerfile, Compose và metadata giấy phép; đọc chi tiết các luồng định danh, API/RLS, tệp, workflow, báo cáo, dữ liệu liên kết, AI và tài liệu vận hành/phát hành. Đây là rà soát theo các yêu cầu nêu trên, không phải chứng nhận mọi nhánh logic đều không có lỗi.

Các thay đổi local có sẵn được giữ lại: `.github/workflows/ci.yml`, `scripts/setup-automation.mjs`, cùng hai file mới `docs/ke-hoach-kiem-thu-toan-dien.md` và `tests/setup-automation.test.mjs`. CI remote chỉ chứng minh commit đã công bố, không chứng minh các thay đổi local này.

### 2.2. Kết quả thực tế

| Kiểm tra | Bằng chứng/kết quả |
|---|---|
| Kho công khai | GitHub API trả `visibility: public`, nhánh mặc định `main`, giấy phép Apache-2.0. |
| Release | Xác nhận `v0.1.0` ngày 02/11 và `v0.5.0` ngày 17/11/2026, đều có asset `.tar.gz`. Chưa có release `v1.0.0`. |
| CI đúng commit | Run **46692698215**, SHA `98d590f`, **16/16 job success**; gồm REUSE, build/test ba app, RLS, gateway, stack, cài mới hai profile và TN-04. [S3] |
| REUSE local | REUSE 6.3.0: **404/404 file thuộc phạm vi công cụ có thông tin bản quyền/giấy phép**, không thiếu license text, không SPDX expression lỗi. Tổng này khác số file Git do quy tắc quét/bỏ qua của REUSE. |
| Build local | API biên dịch TypeScript thành công; web và device-request hoàn tất TypeScript, Vite và sinh notices. |
| Notices frontend | Web sinh notices cho **112 gói**; device-request **6 gói**. Web đã dùng React Router **7.18.7**. Đây là cây dependency mà script duyệt, không phải số package trong lockfile. |
| Dependency | Đọc **838 mục** trong lockfile, tương ứng **578 cặp tên@version phân biệt**, có tính cả dev và các binary tùy chọn theo nền tảng. |

**Giới hạn kiểm chứng:** cài mới `npm ci` trong bản sao vượt thời hạn 180 giây ở cả ba app. Đã bổ sung bốn gói còn thiếu từ cây cài sẵn cùng phiên bản; các package manifest hiện diện khớp lockfile trước khi build. Vì vậy kết quả build local không được gọi là một lần cài sạch thành công. Docker daemon không hoạt động nên không chạy lại stack local; không gọi API AI thật và không nghiệm thu lại chất lượng mô hình. Đã kiểm tra CI công khai làm bằng chứng bổ sung, không chỉ đọc các báo cáo cũ.

## 3. Đối chiếu thể lệ và hồ sơ nguồn mở

Theo thể lệ [S1], điều kiện đầu vào là mã nguồn truy cập công khai và giấy phép OSI-approved. Có hai nhóm chấm, PoF 50 điểm và sản phẩm 50 điểm. **Báo cáo không tự quy đổi thành điểm thi**, vì còn cách đánh giá của BTC và phần demo trực tiếp.

| Nhóm PoF | Điểm tối đa | Đánh giá DX-Desk |
|---|---:|---|
| Quản lý mã nguồn | 5 | Có GitHub công khai, lịch sử commit, PR và Issues đang được sử dụng. |
| Cấp phép | 10 | Apache-2.0, bản toàn văn và SPDX có sẵn. Còn cần xử lý những điều kiện ở mục 5-7. |
| Phát hành | 5 | Đã có hai release. Cần chọn release chứa tính năng dự định demo; bản nháp v1.0.0 chưa phải release. |
| Biên dịch/cài đặt | 10 | Có Dockerfile, lockfile, runner và tài liệu. CI có kiểm cài mới; lần cài local của đợt rà soát chưa hoàn tất. |
| Thư viện/gói kèm | 10 | Có notices, không commit `node_modules`. Còn thiếu bằng chứng notices đầy đủ cho một số dependency API. |
| Tài liệu/giao tiếp | 10 | Có README, CONTRIBUTING, CHANGELOG, issue templates, OpenAPI, ADR. Cần thống nhất nội dung hiện hành và bổ sung tiếng Anh. |

Thể lệ có mức trừ cho header, tính tương thích và thông báo/toàn văn giấy phép. Đội nên giữ SPDX và giải thích quyền sử dụng trong hồ sơ chung.

**Mốc cần nhớ:** hạn gửi bài **17:00 Chủ nhật 06/12/2026** [S2]; chấm kho mã **07-09/12**, chung kết **10/12**, trao giải **11/12** [S1]. Bài gửi cần thông tin đội/người hướng dẫn, kho mã và cam kết bản quyền; địa chỉ tiếp nhận là `olpvietnam@vaip.vn`, `thuky@vfossa.vn` [S2].

Tiếp tục dùng `.tar.gz` và checksum; thể lệ liệt kê `.zip` trong nhóm ví dụ có thể bị trừ điểm.

## 4. Đối chiếu đề thi kỹ thuật DX-OS

### 4.1. Phần cốt lõi đã có bằng chứng

Đề [S2] yêu cầu nền tảng headless Tầng 1 và ít nhất một giao diện minh họa H-P-D-I ở Tầng 2. Các công nghệ trong bảng bảy lớp là ví dụ tham chiếu, không phải danh sách bắt buộc cài toàn bộ.

| Năng lực | Hiện thực trong project | Nhận định |
|---|---|---|
| Identity/SSO | Keycloak; `apps/api/src/auth.ts`; client PKCE; realm OTP | Có hiện thực và CI. Không quảng bá SSO cho tất cả dịch vụ: Mattermost/Metabase có giới hạn edition. |
| API Gateway | APISIX, kiểm JWT, rate/body limit; `infra/apisix/` | Có hiện thực, route và kiểm thử gateway. |
| Dữ liệu cấu trúc | PostgreSQL/PostgREST, RLS, transaction claims; `db/policies/`, `apps/api/src/database.ts` | Có ranh giới quyền ở DB; khác việc chỉ ẩn nút trong UI. |
| Dữ liệu phi cấu trúc | SeaweedFS, ClamAV, URL tải ký; `downloads.ts`, `handover.ts` | Có luồng quét, lưu, tải và PDF bàn giao. |
| Workflow | n8n, state machine, transactional outbox, retry/idempotency | Có hiện thực. Giấy phép n8n còn cần làm rõ với BTC. |
| Giao diện H-P-D-I | Service Desk, xin thiết bị, tri thức, thông báo, báo cáo, RAG | Có nhiều minh họa; cần gắn mỗi tính năng với bằng chứng demo. |

Đăng nhập Keycloak và màn hình quản trị kỹ thuật không tự làm mất tính headless của dịch vụ lõi. Cần trình bày rằng người dùng thao tác qua ứng dụng, còn các năng lực lõi cung cấp API/giao thức dùng chung.

### 4.2. Sửa ngay cách gọi ba tầng

`docs/kien-truc.md:12` đang đặt NestJS/RLS vào Tầng 2 và gom DX-Desk, Wiki.js, Mattermost, Metabase vào Tầng 3. Cách gom theo “backend/frontend” này chưa khớp phân tầng năng lực của đề. Riêng Wiki, giao tiếp và BI được đề mô tả trong Tầng 2.

**Cách trình bày đề xuất:**

- **Tầng 1:** định danh, gateway, DB/API dữ liệu, object storage, quét tệp và engine workflow dùng chung.
- **Tầng 2:** cổng làm việc H; dịch vụ/quy trình hỗ trợ P; danh mục và BI D; trợ lý tri thức I. Wiki, thông báo và BI đặt tại đây theo năng lực mà chúng cung cấp.
- **Tầng 3:** nghiệp vụ chuyên biệt khai thác nền tảng, nếu đội lựa chọn minh họa ở tầng này. Phân biệt phần quy tắc nghiệp vụ của Service Desk/xin thiết bị với các năng lực dùng chung. Không gán mọi giao diện người dùng vào Tầng 3.

Đây chủ yếu là sửa tài liệu/sơ đồ và ranh giới trách nhiệm; chưa có cơ sở yêu cầu viết lại toàn bộ hệ thống.

### 4.3. Các nguyên lý cần trình bày trung thực

Đề còn nêu vòng đời dữ liệu, IT/OT, quản trị dòng dữ liệu và Zero-Trust/GitOps [S2]. Những khoảng trống sau là đánh giá từ code đã đọc:

- **Vòng đời dữ liệu:** có view báo cáo trên PostgreSQL; chưa thấy luồng tách dữ liệu lịch sử sang kho phân tích/lakehouse. View tổng hợp không tự chứng minh phân tải OLTP/OLAP.
- **IT/OT:** demo tập trung IT service desk. Chưa thấy ingestion cảm biến hoặc digital twin. JSON-LD/DCAT hiện tại là danh mục dữ liệu; không đồng nghĩa đã triển khai NGSI-LD context broker.
- **Nguồn gốc/chất lượng dữ liệu:** có audit sự kiện, migration checksum và schema; chưa thấy hệ thống lineage đầy đủ. Nêu phạm vi đạt được và hướng mở rộng, không ghi “đã đáp ứng toàn diện”.
- **Zero-Trust/vận hành:** có JWT, RLS, ClamAV, CI, cấu hình versioned và backup/restore. Compose một máy chưa chứng minh GitOps có reconciliation, HA hoặc tự phục hồi toàn hệ thống.

Đội nên bổ sung một đoạn giải trình phạm vi cho từng nguyên lý, ưu tiên bằng chứng hiện có. Không nên vội lắp thêm nhiều dịch vụ chỉ để giống bảng tham chiếu trước hạn nộp.

### 4.4. Demo và giới hạn AI

Nêu rõ AI mặc định dùng API bên ngoài, cần mạng, khóa và hạn mức. Adapter tương thích OpenAI và Qdrant nguồn mở không biến mô hình Gemini thành mô hình nguồn mở. ADR 0011 đã ghi dữ liệu gửi ra ngoài và hỗ trợ tách provider chat/embedding; giữ thông tin này trong tài liệu phát hành.

Triển khai Internet là phần được khuyến khích trong đề; chưa có demo Internet không tự động đồng nghĩa bị loại. Runner hiện chặn `public`, vì vậy không quảng bá production-ready. Demo chính cần chạy ổn định tại chỗ và có phương án khi API AI không đáp ứng.

## 5. Header giấy phép và COPYRIGHT.txt

### 5.1. Header: giữ cách làm hiện tại

Mẫu đang dùng phù hợp để nhận diện giấy phép từng file:

```typescript
// SPDX-FileCopyrightText: 2026 TLU-OpenCoreSQN
// SPDX-License-Identifier: Apache-2.0
```

Áp dụng cú pháp tương ứng `#` cho shell/YAML/Dockerfile, `--` cho SQL, `/* ... */` cho CSS và `<!-- ... -->` cho HTML. Giữ shebang của shell ở dòng đầu. Không cần chép toàn văn Apache-2.0 lên hàng trăm file.

JSON, CSV, ảnh và phông không thể chèn comment tùy ý: giữ khai báo trong `REUSE.toml`, sidecar `.license` khi cần và bản giấy phép trong `LICENSES/`. Nếu muốn giám khảo thấy rõ quyền dùng workflow JSON ngay bên cạnh file, thêm sidecar; không phá cú pháp JSON và không gắn Apache-2.0 đè lên tài sản bên thứ ba.

### 5.2. Nội dung đề xuất cho COPYRIGHT.txt

Đây là **mẫu để đội bổ sung**, chưa phải file đã tồn tại trong project. Tên chủ thể bám theo header/REUSE hiện có; cần thống nhất với các thành viên trước khi phát hành.

```text
DX-Desk
Copyright (c) 2026 TLU-OpenCoreSQN and contributors.
Project: https://github.com/TLU-OpenCoreSQN/dx-desk

Original project code is licensed under the Apache License, Version 2.0.
You may use, modify and redistribute it under the terms of that license.
See LICENSE for the complete terms, including the warranty disclaimer.

Exceptions and separately licensed material:
- Knowledge articles in docs/wiki/: CC-BY-4.0.
- Designated synthetic datasets and employee CSV samples: CC0-1.0.
- Noto Sans and Be Vietnam Pro fonts: SIL Open Font License 1.1.
- Third-party libraries and services retain their own copyrights and licenses.

See REUSE.toml for file-level scope, LICENSES/ for license texts,
and THIRD-PARTY-NOTICES.md for dependency versions and attribution.
The project license does not relicense third-party software or API services.
```

Giữ `LICENSE` Apache-2.0 hiện tại. Không đổi sang MIT chỉ vì repo tham khảo dùng MIT. `COPYRIGHT.txt`, `LICENSE`, `THIRD-PARTY-NOTICES.md` có vai trò khác nhau và nên liên kết qua lại. Nếu thêm `NOTICE`, bảo đảm nó là thông tin ghi nhận, không tự tạo điều khoản hạn chế mới.

### 5.3. Phạm vi giấy phép cần ghi rõ

- Mã do đội viết và phần lớn tài liệu: Apache-2.0 theo REUSE hiện hành.
- Bảy file tri thức `docs/wiki/`: CC-BY-4.0; giữ ghi nhận tác giả và giấy phép khi hiển thị/xuất bản.
- JSON mẫu ở `apps/web/public/data/synthetic/` và CSV nhân viên được chỉ định: CC0-1.0, không suy rộng thành giấy phép cho dữ liệu người dùng thật.
- Hai TTF Noto Sans: OFL-1.1, có `OFL.txt`; Be Vietnam Pro được lấy qua npm và có notice trong bundle.

## 6. Thư viện npm và nội dung đóng gói

### 6.1. Kiểm kê lockfile

| Lockfile | Tổng mục dependency | Không gắn cờ dev | Thiếu trường license |
|---|---:|---:|---:|
| `apps/api/package-lock.json` | 159 | 136 | 3 |
| `apps/web/package-lock.json` | 375 | 115 | 0 |
| `apps/device-request/package-lock.json` | 270 | 6 | 0 |
| `tools/testing/package-lock.json` | 34 | 30 | 0 |
| **Tổng lượt xuất hiện** | **838** | **287** | **3** |

“Không gắn cờ dev” là cách lockfile phân loại trong từng package. Ba mươi mục của `tools/testing` vẫn là công cụ kiểm thử của sản phẩm, không phải runtime API. Số 838 có trùng lặp giữa các app và có binary nền tảng tùy chọn; không phải 838 thư viện độc lập được tải vào trình duyệt.

Metadata có MIT, ISC, Apache-2.0, BSD-2/3-Clause, 0BSD, MIT-0, MPL-2.0, BlueOak-1.0.0, OFL-1.1 và CC-BY-4.0. Không thấy GPL/AGPL hoặc giấy phép phi thương mại trong metadata của bốn lockfile; điều này không loại trừ license nhúng bên trong package, như trường hợp Brotli dưới đây.

### 6.2. Dependency runtime trực tiếp

| Nhóm/gói | Phiên bản khóa | Giấy phép đã đối chiếu |
|---|---|---|
| React, React DOM | 18.3.1 | MIT |
| react-router-dom; react-router bắc cầu | 7.18.7 | MIT |
| keycloak-js | 26.2.4 | Apache-2.0 |
| lucide-react | 0.453.0 | ISC theo metadata; giữ đầy đủ LICENSE đi kèm |
| react-markdown / remark-gfm | 10.1.0 / 4.0.1 | MIT |
| @fontsource/be-vietnam-pro | 5.3.0 | OFL-1.1 |
| @nestjs/common, core, platform-express | 11.2.7 | MIT |
| class-transformer / class-validator | 0.5.1 / 0.14.2 | MIT |
| jose / pg / reflect-metadata | 6.1.0 / 8.16.3 / 0.2.2 | MIT |
| rxjs | 7.8.2 | Apache-2.0 |
| pdfkit | 0.20.2 | MIT; phải kiểm thêm dependency của font/PDF |

Device-request chỉ có React, React DOM và keycloak-js ở runtime. `apps/assistant` dùng module chuẩn Node.js và HTTP API; không thấy manifest npm riêng. Thư viện MIT/ISC/BSD/Apache trong cấu trúc này có thể dùng cùng mã đội Apache-2.0 nếu giữ đúng notices; không có yêu cầu mọi dependency phải đổi về cùng một giấy phép.

### 6.3. Những trường hợp cần xử lý cụ thể

**A. Ba mục thiếu metadata đã xác minh được.** `busboy@1.6.0`, `streamsearch@1.1.0`, `png-js@2.0.0` đều chứa LICENSE MIT. Hai gói đầu dùng trường `licenses` kiểu cũ. Đây là thiếu metadata trong lockfile, không phải bằng chứng chúng không có giấy phép. Ghi kết quả xác minh trong manifest kiểm kê, không tự sửa lockfile để che cảnh báo.

**B. Notices API còn thiếu - ưu tiên trước khi phân phối.** `fontkit@2.0.4`, `dfa@1.2.0`, `brotli@1.3.3` nằm trong cây PDFKit. Đã tải tarball đúng phiên bản và kiểm SHA-512 khớp lockfile: không thấy file LICENSE/NOTICE/COPYING riêng; README chỉ ghi MIT. Riêng `brotli/dec/*.js` còn mang header Apache-2.0 của Google. Cách giữ LICENSE trong node_modules được mô tả tại `THIRD-PARTY-NOTICES.md:82` vì thế chưa chứng minh rằng thông báo của mọi gói đã đầy đủ.

Việc cần làm: lấy toàn văn và attribution từ upstream tương ứng với bản phát hành; ghi rõ MIT và phần Apache của Brotli; tạo notices cho API và đưa vào image/tarball. Không thay tác giả bằng tên đội, không suy “MIT ở package.json” là toàn bộ điều kiện của mọi file.

**C. Đừng báo thiếu oan khi giấy phép nằm trong README.** `@tokenizer/token@0.3.0`, `pg-types@2.2.0`, `pgpass@1.0.5` không có file LICENSE riêng nhưng README chứa thông báo và toàn văn MIT. Bộ kiểm tra nên nhận diện trường hợp này hoặc có ngoại lệ được ghi bằng chứng.

**D. Công cụ build có giấy phép khác vẫn có thể phù hợp.** Lightning CSS 1.32.0 và các binary tùy chọn: MPL-2.0, nằm ở dev; `caniuse-lite`: CC-BY-4.0 cho dữ liệu trình duyệt; `graceful-fs@4.2.12`: BlueOak-1.0.0; `@csstools/color-helpers@5.1.0`: MIT-0. Không tự động coi output CSS của công cụ MPL là MPL. Nếu phân phối chính công cụ, bản sửa đổi hoặc dữ liệu của chúng thì phải giữ nghĩa vụ tương ứng.

**E. Công cụ test:** TypeScript Apache-2.0; Vite/Vitest/Tailwind/PostCSS và Testing Library MIT; Playwright/@playwright/test 1.62.1 Apache-2.0; jsonld 9.0.0 BSD-3-Clause; Ajv 8.20.0 và yaml 2.9.1 MIT. `embedded-postgres@17.10.0-beta.17` có metadata MIT cho wrapper; binary PostgreSQL và thành phần đi kèm có giấy phép riêng. Không phát hành cả cache test/browser/database như mã do đội sở hữu.

### 6.4. Đồng bộ notices với bản phân phối

`THIRD-PARTY-NOTICES.md:57` còn ghi React Router **7.18.4**, trong khi code mới khóa **7.18.7**. Cập nhật phiên bản và ngày xác minh; đổi tiêu đề “Thư viện ứng dụng tuần 2” thành mục đang được duy trì.

Hai script frontend đã sinh được notices, nhưng hiện chỉ duyệt `dependencies`, không duyệt toàn bộ peer/optional graph hay mọi mã được công cụ build đưa vào bundle. **112 gói notices không tự chứng minh toàn bộ bundle đã được kiểm hết**. Cần đối chiếu bundle thực tế, phông/icon, các peer dependency được bundle và bản dựng phát hành.

Dockerfile API/web/device-request dùng build context từng app, chưa có bước đưa bộ `LICENSE`/`COPYRIGHT.txt` của chính DX-Desk từ gốc repo vào image. Nên tạo thư mục legal trong từng artifact, gồm bản quyền dự án, Apache-2.0 và notices bên thứ ba. Đây là khoảng trống đóng gói cần xác minh; không khẳng định image hoàn toàn không có văn bản Apache, vì một số dependency cũng mang văn bản này.

## 7. Dịch vụ Docker, phông chữ và AI

### 7.1. Dịch vụ hạ tầng đã ghim

Đã đọc license upstream theo tag cho 11 dịch vụ sau; chưa kiểm kê từng package hệ điều hành trong image vì Docker không chạy.

| Dịch vụ | Phiên bản | Giấy phép/phạm vi | Đánh giá |
|---|---|---|---|
| Keycloak | 26.8.1 | Apache-2.0 | Phù hợp; giữ notices. |
| Apache APISIX | 3.19.0 | Apache-2.0 | Phù hợp; có dependency của image cần giữ nguyên. |
| PostgreSQL | 17.11 | PostgreSQL License | Phù hợp. |
| PostgREST | 16.4 | MIT | Phù hợp. |
| SeaweedFS | 3.99 | Apache-2.0 | Phù hợp. |
| Qdrant | 1.20.1 | Apache-2.0 | Phù hợp. |
| ClamAV | 1.5.4 | GPL v2; rà thêm phạm vi từng thành phần | Không thấy liên kết thư viện ClamAV vào API; xem nghĩa vụ phân phối bên dưới. |
| Wiki.js | 2.5.315 | AGPL-3.0 | Dùng dịch vụ riêng; lưu nguồn/license đúng phiên bản. |
| Metabase OSS | 0.64.3 | AGPL cho image OSS | Đúng dòng OSS; không đánh đồng Enterprise. |
| Mattermost Team Edition | 12.0.1 | MIT Compiled License cho binary chính thức; source có AGPL/Apache và ngoại lệ | Ghi rõ edition và nguồn binary. |
| n8n | 2.44.4 | Sustainable Use License; phần Enterprise có license khác | **Cần làm rõ với BTC**, không OSI-approved. |

### 7.2. n8n: điểm cần ưu tiên

License tag 2.44.4 cho phép sử dụng nội bộ và một số phạm vi phi thương mại, đồng thời có hạn chế sử dụng/phân phối [S6]. Đây không phải Apache-2.0 và không đáp ứng định nghĩa nguồn mở OSI theo cách một giấy phép permissive đáp ứng.

Có một điểm cần diễn giải: **đề kỹ thuật nêu n8n trong công nghệ tham khảo**, còn thể lệ yêu cầu sản phẩm nguồn mở. Điều đó không đủ để kết luận đội bị loại, cũng không phải văn bản miễn trừ mọi nghĩa vụ của n8n. Repo đã thừa nhận chưa lưu xác nhận BTC tại `THIRD-PARTY-NOTICES.md:41`.

Đề xuất đội làm rõ bằng văn bản: đội phát hành mã Apache-2.0, workflow do đội viết, n8n chạy image nguyên bản và không tái cấp phép n8n; hỏi phạm vi này có được chấp nhận trong bài dự thi. Lưu câu trả lời cùng hồ sơ. Phương án dự phòng là workflow engine có bản OSI-approved như Node-RED/Flowable/Kestra phù hợp phạm vi; chọn đúng edition và kiểm thử lại trước khi thay.

**Tắt n8n đơn thuần không giải quyết bài toán**, vì cần giữ năng lực workflow. Không chuyển engine vội nếu làm hỏng luồng demo sát hạn; ưu tiên chốt cách sử dụng và phương án được chấp nhận.

### 7.3. GPL/AGPL và edition

- **ClamAV:** API sử dụng giao thức dịch vụ (`apps/api/src/clamd.ts`), không thấy link libclamav. Điều này khác việc đưa GPLv2 vào cùng chương trình Apache. Nếu giao image/binary cho người khác, vẫn cần thực hiện nghĩa vụ license và corresponding source theo GPL.
- **Wiki.js/Metabase:** giao tiếp qua API hoặc iframe với bản nguyên gốc không tự động đổi license của mã độc lập DX-Desk sang AGPL. Nếu sửa phần AGPL rồi cho người dùng tương tác qua mạng, hoặc phân phối binary/image, phải xem nghĩa vụ cung cấp nguồn tương ứng. Không dùng lập luận “container riêng nên không có nghĩa vụ”.
- **Mattermost:** policy v12.0.1 và `server/build/MIT-COMPILED-LICENSE.md` xác nhận binary do hãng phát hành theo MIT Compiled License. Không gắn nhãn MIT cho toàn bộ source repository; nếu tự build/sửa, rà lại AGPL, Apache và ngoại lệ [S7].
- **Metabase embedding:** hiện dùng iframe ký và tham số `titled=true`; không thấy cơ chế gỡ branding trong code đã đọc. Giữ thông báo/branding đi kèm bản OSS; tính năng SSO hoặc bỏ branding của gói trả phí không nên được quảng bá là có sẵn.

### 7.4. Tài sản và dịch vụ ngoài npm

Noto Sans và Be Vietnam Pro dùng OFL-1.1; được dùng/nhúng cùng ứng dụng theo điều kiện OFL, cần giữ notices và chú ý reserved font names nếu sửa phông. Có TTF được vendor vào repo nên câu mở đầu notices “không chứa mã/tài sản bên thứ ba” phải giới hạn rõ cho **các dịch vụ container**, không suy rộng cho toàn project.

Node `22.22.0-alpine`, Nginx `1.28.0-alpine` và PostgreSQL Alpine là image nhiều thành phần. License của chương trình chính không thay giấy phép OpenSSL, thư viện hệ thống hoặc tiện ích đi kèm. Nếu cung cấp image/offline bundle, xuất SBOM theo image digest và lưu notices/nguồn cần thiết; việc này chưa được chứng minh trong đợt rà soát.

API Gemini/provider chat/embedding và Web Speech là dịch vụ chịu điều khoản nhà cung cấp, không phải dependency Apache của đội. Ghi rõ luồng dữ liệu gửi ra ngoài, điều kiện sử dụng, nhu cầu mạng/khóa; giữ demo bằng dữ liệu giả. Không có bằng chứng rằng dùng API như hiện tại làm mã đội mất Apache-2.0, nhưng không thể mô tả cả hệ thống là “100% nguồn mở, chạy hoàn toàn offline”.

## 8. README song ngữ và cách trình bày

### 8.1. Những điểm cần chỉnh

README hiện có hướng dẫn hữu ích nhưng mở đầu bằng mốc v0.5.0/tuần 3-4, tiếp theo là nhiều chi tiết vận hành. Giám khảo khó nhận ra ngay giá trị ứng dụng, ánh xạ H-P-D-I và đường đi demo. Chuyển lịch sử W/M/TN sang CHANGELOG, ADR hoặc kế hoạch; README chỉ dẫn tới các tài liệu này.

Một tài liệu dễ gây hiểu nhầm khác là `docs/du-lieu.md:11`: còn ghi “chưa có timer n8n”, trong khi source có workflow SLA. File này trộn mô tả tuần 2 với phần cập nhật về sau. Cần gắn nhãn lịch sử rõ hoặc cập nhật thành mô tả hiện hành; không lấy câu cũ làm bằng chứng rằng tính năng đang thiếu.

### 8.2. Bố cục đề xuất

Giữ `README.md` tiếng Việt và thêm `README.en.md`, liên kết chuyển ngôn ngữ ở đầu cả hai. Dùng cùng số mục và cập nhật cùng phiên bản. Mục lục có anchor bấm được.

| Số | Tiêu đề tiếng Việt / English | Nội dung tối thiểu |
|---|---|---|
| 1 | Giới thiệu / Overview | Bài toán doanh nghiệp, người dùng, kết quả kỳ vọng; 4-6 câu. |
| 2 | Tính năng / Features | Một điểm tiêu biểu cho H, P, D, I; phân biệt tính năng có thật và dự định. |
| 3 | Kiến trúc / Architecture | Một sơ đồ ba tầng, liên kết giải thích chi tiết. |
| 4 | Cài đặt nhanh / Quick Start | Yêu cầu máy, Linux/Windows, profile, lệnh chạy, URL, tài khoản demo. |
| 5 | Trình diễn / Demo | Luồng 3 vai trò, ảnh thật, release/commit và giới hạn AI. |
| 6 | Cấu trúc / Repository Layout | Chỉ thư mục chính, khoảng 8-10 dòng. |
| 7 | Kiểm thử / Testing | Lệnh kiểm tra, CI đúng commit; tách fixture và stack thật. |
| 8 | Giấy phép / Licensing | Apache-2.0, COPYRIGHT, notices và ngoại lệ dữ liệu/phông. |
| 9 | Đóng góp / Contributing | Issues, cách tái hiện lỗi, PR, quy ước và CHANGELOG. |
| 10 | Nhóm / Team | Thành viên, người hướng dẫn, trường và kênh liên hệ đã thống nhất. |

Đặt trước mục lục: liên kết release, CI và license; ghi “release ổn định v0.5.0, nhánh main có thay đổi mới” cho tới khi phát hành bản mới. Không dùng nhãn v1.0.0 trước khi có tag/release thực tế.

### 8.3. Đoạn giới thiệu có thể dùng

**Tiếng Việt:** DX-Desk giúp doanh nghiệp tiếp nhận, phân công và theo dõi yêu cầu IT trên một nền tảng dùng chung. Nhân viên gửi yêu cầu; bộ phận hỗ trợ xử lý theo SLA; quản lý duyệt đề nghị thiết bị và xem báo cáo. Hệ thống tích hợp đăng nhập tập trung, phân quyền dữ liệu, xử lý tệp an toàn và tự động hóa workflow. Các năng lực tri thức, dữ liệu và trợ lý AI minh họa mô hình H-P-D-I của DX-OS. Phần AI sử dụng API bên ngoài và cần cấu hình riêng.

**English:** DX-Desk helps organizations receive, route and track internal IT requests on a shared platform. Employees submit requests, support agents work against service-level targets, and managers approve device requests and review reports. The platform combines centralized identity, data access controls, safe attachment handling and workflow automation. Knowledge, reporting and AI assistance demonstrate the H-P-D-I capabilities of DX-OS. AI features require a separately configured external API provider.

Quick Start phải phân biệt `demo-light` không có trợ lý với `full` cần cấu hình chat/embedding. Sau lệnh chạy, cho người đọc một hành động kiểm chứng cụ thể: đăng nhập, tạo phiếu và nhìn thấy sự kiện/notification; chi tiết vận hành dài dẫn sang `docs/cai-dat.md` và `docs/van-hanh.md`.

## 9. Bài học từ SmartAir-City

Đã đối chiếu README, COPYRIGHT, CONTRIBUTING, Docker Compose, cây repo và header mẫu C#/JavaScript của SmartAir-City [S5]. Dùng repo này làm tham khảo trình bày; không dùng danh hiệu giải thưởng như một chứng nhận rằng mọi chi tiết pháp lý/kỹ thuật đều nên sao chép.

| Điều quan sát được | Cách áp dụng cho DX-Desk |
|---|---|
| README tiếng Anh, có features, cách chạy và API ví dụ | Bổ sung tiếng Anh; mở đầu bằng bài toán và thao tác trải nghiệm. |
| COPYRIGHT gom quyền sử dụng và danh sách thư viện/phiên bản/license | Thêm COPYRIGHT ngắn; giữ inventory chi tiết ở THIRD-PARTY-NOTICES để tránh trùng dữ liệu khó duy trì. |
| Header mẫu có SPDX, tác giả, mục đích và liên kết LICENSE | DX-Desk đã có SPDX đồng nhất; chỉ thêm mô tả module khi hữu ích, không cần chép header dài. |
| Có hướng dẫn đóng góp, ghi nhận tác giả và liên hệ | Đưa liên kết Issues/PR và nhóm vào README rõ hơn. |
| README có ví dụ API dữ liệu mở | DX-Desk trình bày `/ld/catalog` và ứng dụng xin thiết bị dùng chung nền tảng. |

**Những điểm không nên bê nguyên:** README tham khảo chưa có mục lục toàn tài liệu đánh số; cây thư mục quá dài, có cả đường dẫn output/cache, và ghi nhầm `COPPYRIGHT.txt`. Học ý tưởng tổ chức, làm gọn và chính xác hơn. Không đổi license DX-Desk sang MIT, không chép copyright/tác giả của họ và không suy license driver MongoDB chính là license server MongoDB.

## 10. Thứ tự hoàn thiện trước khi nộp

### 10.1. Checklist thực hiện

**Ưu tiên A - hoàn tất trước khi chốt bài:**

- [ ] Thêm `COPYRIGHT.txt`, liên kết README/NOTICE và giữ Apache-2.0 nhất quán.
- [ ] Làm rõ n8n với BTC, lưu căn cứ áp dụng và phương án thay thế có kiểm thử nếu cần.
- [ ] Bổ sung toàn văn/attribution cho `fontkit`, `dfa`, `brotli`; sửa React Router trong notices thành 7.18.7.
- [ ] Đưa bộ legal của DX-Desk và dependency vào đúng artifact/image được phân phối.
- [ ] Viết README tiếng Anh, mục lục đánh số; sửa ánh xạ ba tầng và các đoạn tài liệu hiện hành còn lẫn trạng thái lịch sử.
- [ ] Chọn commit dự thi, xử lý các thay đổi local cần đưa vào, chạy CI và phát hành tag chứa đúng tính năng demo; chưa coi v1.0.0 nháp là hoàn tất.

**Ưu tiên B - củng cố bằng chứng:**

- [ ] Ghi biên bản cài mới bởi người khác trên máy sạch, gồm OS, RAM, thời gian, SHA và kết quả.
- [ ] Đối chiếu SBOM/notices của bundle và image; phân biệt dependency chạy thực tế với công cụ build/test.
- [ ] Giải trình bốn nguyên lý thiết kế; ghi đúng giới hạn IT/OT, vòng đời dữ liệu, lineage và GitOps.
- [ ] Chạy thử demo AI với provider/model sẽ dùng; chuẩn bị tình huống mất mạng/hết hạn mức.
- [ ] Kiểm tarball không chứa `.env`, token, cache, database dump hoặc dữ liệu cá nhân thật; giữ license/phông hợp lệ.

### 10.2. Kịch bản 15 phút đề xuất

Đề dành 15 phút trình bày/demo [S2]. Phân bổ đề xuất của báo cáo:

| Thời lượng | Nội dung và điều cần chứng minh |
|---|---|
| 0-2 phút | Bài toán hỗ trợ IT và sơ đồ ba tầng; chỉ rõ phần đội tự xây dựng. |
| 2-7 phút | Nhân viên tạo yêu cầu; kiểm phân quyền/tệp; Agent nhận việc; workflow/SLA gửi thông báo. |
| 7-10 phút | Xin thiết bị dùng lại SSO, dữ liệu và workflow; Manager duyệt; sinh PDF bàn giao. |
| 10-12 phút | Báo cáo và danh mục dữ liệu; giải thích dữ liệu giả và ý nghĩa chỉ số. |
| 12-14 phút | Trợ lý tìm tri thức/trả lời có nguồn; thao tác ghi cần người dùng xác nhận. |
| 14-15 phút | Release, giấy phép, CI và giới hạn/hướng phát triển. |

Không gọi tỷ lệ bước tự động hóa là tỷ lệ tiết kiệm nhân sự/thời gian nếu chưa đo. Không dùng ảnh fixture để khẳng định đã chạy thành công trên stack thật. Đưa log/ID yêu cầu và kết quả có thể kiểm tra lên trước các tuyên bố chung.

## 11. Nguồn và cách kiểm tra lại

### 11.1. Nguồn chính thức và repo tham khảo

- **[S1] Thể lệ OLP PMNM 2026:** [VFOSSA, 09/06/2026](https://vfossa.vn/tin-tuc/the-le-olp-phan-mem-nguon-mo-nam-2026-760.html).
- **[S2] Đề thi DX-OS Open-Core 2026:** [VFOSSA, 30/09/2026](https://vfossa.vn/tin-tuc/de-thi-phan-mem-nguon-mo-olp-2026-798.html). Dùng nội dung đề chi tiết để xác định hạn nộp và phạm vi kỹ thuật.
- **[S3] CI đúng SHA:** [run 46692698215](https://github.com/TLU-OpenCoreSQN/dx-desk/actions/runs/46692698215).
- **[S4] Bản phát hành:** [v0.5.0](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.5.0), [v0.1.0](https://github.com/TLU-OpenCoreSQN/dx-desk/releases/tag/v0.1.0).
- **[S5] SmartAir-City:** [repo](https://github.com/lequang2009k4/SmartAir-City), [README](https://github.com/lequang2009k4/SmartAir-City/blob/main/README.md), [COPYRIGHT](https://github.com/lequang2009k4/SmartAir-City/blob/main/COPYRIGHT.txt), [CONTRIBUTING](https://github.com/lequang2009k4/SmartAir-City/blob/main/CONTRIBUTING.md).
- **[S6] n8n 2.44.4:** [LICENSE tại tag](https://github.com/n8n-io/n8n/blob/n8n%402.44.4/LICENSE.md).
- **[S7] Mattermost 12.0.1:** [policy source](https://github.com/mattermost/mattermost/blob/v12.0.1/LICENSE.txt), [MIT Compiled License](https://github.com/mattermost/mattermost/blob/v12.0.1/server/build/MIT-COMPILED-LICENSE.md).
- **[S8] AGPL:** [Wiki.js 2.5.315](https://github.com/requarks/wiki/blob/v2.5.315/LICENSE), [Metabase 0.64.3](https://github.com/metabase/metabase/blob/v0.64.3/LICENSE.txt).
- **[S9] Các license upstream còn lại:** [Keycloak](https://github.com/keycloak/keycloak/blob/26.8.1/LICENSE.txt), [APISIX](https://github.com/apache/apisix/blob/3.19.0/LICENSE), [PostgreSQL](https://github.com/postgres/postgres/blob/REL_17_11/COPYRIGHT), [PostgREST](https://github.com/PostgREST/postgrest/blob/v16.4/LICENSE), [SeaweedFS](https://github.com/seaweedfs/seaweedfs/blob/3.99/LICENSE), [Qdrant](https://github.com/qdrant/qdrant/blob/v1.20.1/LICENSE), [ClamAV](https://github.com/Cisco-Talos/clamav/blob/clamav-1.5.4/COPYING.txt).
- **[S10] Quy ước:** [OSI licenses](https://opensource.org/licenses), [REUSE](https://reuse.software/), [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

Các nguồn được truy cập trong phiên rà soát ngày 03/12/2026. Những nhận định “chưa thấy” chỉ áp dụng cho cây mã và bằng chứng đã nêu, không thay kết luận của BTC về điều kiện dự thi.

### 11.2. Điểm tra cứu trong project

- `README.md:149`, `LICENSE`, `REUSE.toml:13`: giấy phép mã đội và phạm vi annotation.
- `THIRD-PARTY-NOTICES.md:37`, `THIRD-PARTY-NOTICES.md:57`: n8n và phiên bản React Router cũ.
- `docs/kien-truc.md:12`, `docs/du-lieu.md:11`: cách gọi tầng và mô tả lịch sử cần sửa.
- `docs/phat-hanh-v1.0.0.md:9`: bản nháp chưa phát hành.
- `apps/api/Dockerfile:13`, `apps/web/scripts/licenses.mjs:31`, `apps/device-request/scripts/licenses.mjs:31`: nơi kiểm việc đóng gói giấy phép.
- Bốn `package-lock.json`, `apps/api/node_modules/{fontkit,dfa,brotli}`, `apps/api/assets/fonts/OFL.txt`: bằng chứng dependency/phông.
- `docs/adr/0008-sso-keycloak-cho-ung-dung-co-san.md`, `docs/adr/0011-mo-hinh-ai-qua-api-ben-thu-ba.md`: edition/SSO và phạm vi API AI.

### 11.3. Kiểm tra lại trước khi phát hành

```bash
reuse lint
npm ci --prefix apps/api
npm run build --prefix apps/api
npm ci --prefix apps/web
npm run build --prefix apps/web
npm ci --prefix apps/device-request
npm run build --prefix apps/device-request
```

Sau đó chạy bộ kiểm thử và nghiệm thu stack theo CI của **chính commit sẽ gắn tag**, mở các tệp `THIRD-PARTY-LICENSES.txt`, kiểm bộ legal trong artifact, và đối chiếu release với demo. `npm audit` kiểm lỗ hổng bảo mật, **không** thay kiểm tra license; `reuse lint` kiểm hồ sơ file của repo, **không** tự chứng nhận mọi npm package, image Docker hoặc điều khoản API.

**Tài liệu bàn giao của lần rà soát:** báo cáo Markdown này và bản PDF cùng nội dung. Các sửa đổi sản phẩm được đề xuất trong checklist, chưa được áp dụng bởi việc tạo báo cáo.
