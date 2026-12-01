# 0011. Mô hình AI qua API bên thứ ba thay cho Ollama cục bộ

- Trạng thái: **Đã chốt** 23/11/2026 (quyết định của nhóm)
- Ngày: 23/11/2026
- Người ghi: TV1 (Nguyên, nền tảng)
- Mã kế hoạch: QĐ-5, TN-05 vòng 2; thay phần mô hình của [ADR 0005](0005-tn05-tai-nguyen.md)

## Bối cảnh

Hồ sơ `full` chạy Ollama trong Compose cho ba việc: chat có gọi công cụ của trợ lý IT
(`qwen3:4b`), gợi ý phân loại phiếu ở API và nhúng bài Wiki vào Qdrant (`bge-m3:567m`).
Mô hình phải tải tay; khi chưa tải, trợ lý chỉ báo "Trợ lý chưa xử lý được yêu cầu" và
`wiki-index` lỗi HTTP 404 liên tục. Mô hình 1,5–4B còn cần thêm 2–4 GiB RAM và nhiều CPU
([ADR 0010](0010-noi-chay-ban-internet.md)), vượt khả năng của máy demo và VPS.

## Quyết định

- Bỏ dịch vụ `ollama`, volume `ollama-data` và `scripts/benchmark.mjs` (chỉ đo Ollama).
- Mọi lời gọi mô hình đi qua **API chuẩn OpenAI-compatible** (`chat/completions`, `embeddings`):
  - trợ lý: `apps/assistant/llm.mjs` (chat stream SSE có công cụ, embedding);
  - gợi ý phân loại phiếu: `apps/api/src/ticket-ai-suggestion.ts` (`response_format: json_object`,
    định dạng ghi trong prompt; `json_schema` của Gemini không ổn định khi thử 23/11/2026).
- Nhà cung cấp trước mắt là **Google Gemini** qua endpoint tương thích OpenAI
  `https://generativelanguage.googleapis.com/v1beta/openai/`; model mặc định `gemini-flash-latest`
  (chat) và `gemini-embedding-001` (nhúng).
- Cấu hình trong `.env`: `AI_API_BASE_URL`, `AI_API_KEY`, `ASSISTANT_CHAT_MODEL`,
  `ASSISTANT_EMBED_MODEL`. Đổi nhà cung cấp không cần sửa mã. Từ 30/11/2026, hỗ trợ
  `ASSISTANT_EMBED_API_BASE_URL` và `ASSISTANT_EMBED_API_KEY` để embeddings dùng nhà cung cấp riêng.
  Để trống hai biến mới thì giữ hành vi dùng chung endpoint/khóa chat; nếu endpoint khác thì
  bắt buộc khóa embeddings riêng, không chuyển tiếp khóa chat.
- Qdrant và `wiki-index` giữ nguyên. Tên collection băm theo endpoint và model nhúng, nên đổi
  nhà cung cấp embeddings hoặc model sẽ tự lập chỉ mục lại. Đổi chat hoặc xoay khóa không đổi
  collection nếu embeddings giữ nguyên. Khi nâng cấp từ cách băm cũ chỉ theo model, `wiki-index`
  tự tạo lại chỉ mục; collection cũ được giữ để có thể quay lại phiên bản trước.

## Phương án đã xem xét

| Phương án | Ưu điểm | Nhược điểm | Kết luận |
|---|---|---|---|
| Giữ Ollama cục bộ | Dữ liệu không rời hạ tầng | Tải model tay, +2–4 GiB RAM, chậm trên CPU | Bỏ |
| API Gemini gốc | Đủ chat và nhúng | Khóa chặt một nhà cung cấp | Không chọn |
| API OpenAI-compatible, mặc định Gemini | Đổi nhà cung cấp bằng `.env`, đủ chat + công cụ + nhúng | Phụ thuộc mạng và hạn mức của nhà cung cấp | **Chọn** |
| Bỏ tìm kiếm vector, tìm Wiki theo từ khóa | Không gửi nội dung Wiki ra ngoài | Kém chính xác với câu hỏi tự nhiên | Không chọn |

## Hệ quả

- **Gateway chat và định hướng theo chủ đề (30/11/2026).** Trước khi đổi provider, lấy `/models`
  rồi thử chat stream, tool calls và JSON phân loại: một ID được liệt kê vẫn có thể bị vô hiệu
  hóa. Không suy giá/khả năng fine-tune từ tên model hay việc có API key. Nếu gateway hỗ trợ
  OpenAI-compatible trực tiếp thì không cần thêm 9router; router chỉ cần khi phải đổi giao thức
  hoặc quản lý nhiều provider. Few-shot trong `config/doanh-nghiep/assistant.json`, đánh giá
  độc lập trong `assistant-evaluation.json` và RAG Wiki là lớp định hướng lúc suy luận, không
  thay đổi trọng số model. Fine-tune thực sự cần model/provider cho phép, dữ liệu đã duyệt,
  tập đánh giá tách riêng và ngân sách được chốt. Dịch vụ/model bên ngoài không được gọi là
  model nguồn mở chỉ vì adapter/router có license mở.

- **Dữ liệu ra ngoài.** Câu hỏi trợ lý, đoạn bài Wiki liên quan, kết quả công cụ (thống kê,
  phiếu tương tự) và tiêu đề/mô tả phiếu khi gợi ý phân loại được gửi tới nhà cung cấp.
  Chỉ dùng dữ liệu tổng hợp/synthetic khi demo; xem lại điều khoản dữ liệu của gói API trước
  khi dùng dữ liệu thật.
- **Bổ sung 29/11/2026 — hội thoại và giọng nói.** Lịch sử các lượt gần đây và bản tóm tắt hội thoại được đưa vào ngữ cảnh gửi tới nhà cung cấp mô hình; yêu cầu tạo bản tóm tắt cũng gửi nội dung hội thoại ra ngoài. Nhập giọng nói dùng SpeechRecognition của trình duyệt, có thể chuyển âm thanh tới dịch vụ trực tuyến do trình duyệt cung cấp; không đồng nghĩa xử lý âm thanh hoàn toàn cục bộ. Đọc câu trả lời dùng speechSynthesis, việc xử lý cục bộ hay trực tuyến tùy giọng và trình duyệt. Không đọc/nói dữ liệu nhạy cảm khi chưa được tổ chức cho phép; kiểm điều khoản của cả nhà cung cấp mô hình lẫn dịch vụ giọng nói trước khi dùng dữ liệu thật.
- **Bí mật.** `AI_API_KEY` chỉ đặt trong `.env` (đã ignore). Lỗi từ nhà cung cấp chỉ ghi mã HTTP,
  không ghi nội dung phản hồi.
- **Thiếu khóa hoặc hết hạn mức**: trợ lý và gợi ý AI báo lỗi chung; phần còn lại của DX-Desk
  chạy bình thường. Log `assistant`/`wiki-index` ghi nguyên nhân.
- **RAM** hồ sơ `full` giảm phần Ollama; không còn bước tải mô hình.
- **Hạn mức Gemini Free Tier** (đo 23/11/2026): mỗi model chat chỉ **20 request/ngày/dự án**
  (`gemini-flash-latest` đang trỏ tới `gemini-3.8-flash`); một câu hỏi có gọi công cụ tốn 2–3 request.
  Model mới thường báo 503 "high demand" vào giờ cao điểm; `gemini-2.5-flash` không còn mở cho dự án
  mới (404). Client tự thử lại 2 lần với 429/503. Trước buổi demo cần bật thanh toán cho dự án
  Google AI Studio hoặc chọn model có hạn mức phù hợp.
- **Gemini 3 bắt buộc thought signature**: tool call trả về có `extra_content.google.thought_signature`
  và phải gửi lại nguyên vẹn ở lượt sau, nếu không API trả 400; `llm.mjs`/`chat.mjs` giữ trường này.
- **Công cụ đánh giá W6** (`tools/testing/week6-evaluate.mjs`) đã chuyển sang API tương thích OpenAI
  (`/models`, `/chat/completions`). Nhà cung cấp không công bố digest trọng số nên báo cáo chỉ ghi tên
  model và không loại trừ được việc model đổi ngầm. Chưa chạy lại đánh giá với API thật.
