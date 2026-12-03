# Hướng dẫn sử dụng DX-Desk

Tài liệu cho giao diện doanh nghiệp ([ADR 0012](adr/0012-he-token-giao-dien-doanh-nghiep.md)), có hội thoại AI và mở lại phiếu trong 7 ngày.
Ảnh minh họa dùng tài khoản demo và phiếu có nhãn `[SYNTHETIC]`, không phải dữ liệu vận hành.
Địa chỉ mặc định là `http://localhost:9080`; quản trị viên cung cấp địa chỉ thật khi triển khai.
Mật khẩu nhận riêng từ quản trị viên, không gửi vào phiếu hoặc Trợ lý AI.

## Đăng nhập và chọn công việc

1. Mở DX-Desk, chọn **Đăng nhập hệ thống (SSO)**. Trang chuyển sang Keycloak.
2. Nhập tài khoản của bạn; nếu được yêu cầu, thiết lập/nhập mã OTP từ ứng dụng xác thực.
3. Sau khi quay lại, menu chỉ hiện chức năng được cấp. Trang chủ hiện lối tắt theo vai trò của bạn
   (gửi sự cố, theo dõi phiếu, bảng việc, phê duyệt, báo cáo). **Đăng xuất** khi dùng xong máy chung.

Nút **Chế độ tối** trên thanh đầu trang chuyển giữa nền sáng và nền tối. Mặc định theo cài đặt của
hệ điều hành; lựa chọn được nhớ trên trình duyệt và dùng chung cho ứng dụng xin cấp thiết bị.
Giao diện không còn chọn màu nhấn hay kiểu giao diện.

| Vai trò | Công việc chính | Nơi mở |
|---|---|---|
| Employee | Gửi và theo dõi phiếu của mình, yêu cầu thiết bị, hỏi trợ lý | Danh sách phiếu, Tạo phiếu hỗ trợ, Yêu cầu cấp thiết bị, Trợ lý AI |
| Agent | Nhận phiếu theo nhóm, yêu cầu bổ sung, xử lý và ghi kết quả | Bảng việc kỹ thuật viên |
| Manager | Duyệt yêu cầu, theo dõi thiết bị đúng đơn vị và báo cáo | Phê duyệt phiếu hỗ trợ, Yêu cầu cấp thiết bị, Báo cáo vận hành |

Một người có thể có nhiều vai trò. Vai trò không thay quyền sở hữu/đơn vị ở dữ liệu;
không thấy phiếu của người khác là hành vi dự kiến. Trang báo 404 cũng có thể vì không có quyền đọc.

## Employee: gửi phiếu và theo dõi đến khi xong

1. Chọn **Tạo phiếu hỗ trợ** (`/tickets/new`). Chọn đúng danh mục trước, vì mỗi danh mục có trường bắt buộc riêng.
   Ví dụ VPN cần phiên bản ứng dụng và thông báo lỗi. Mô tả điều đã thử, thời điểm lỗi và kết quả mong muốn.
2. Đọc bài tri thức được gợi ý. Nếu đã tự xử lý được, chọn hành động hoàn tất tự phục vụ;
   nếu chưa được, tiếp tục gửi phiếu. Bản nháp được giữ khi chọn giữ nháp, có thể xóa khi rời trang.
3. Chọn mức ưu tiên phù hợp; **Critical** cần quyền Manager. Thêm tệp nếu cần, tối đa 10 MiB/tệp;
   hệ thống chỉ nhận loại được phép và quét ClamAV. Tệp bị chặn/quét lỗi chưa được coi là đã gửi thành công.
4. Bấm **Gửi phiếu hỗ trợ**. Nếu còn thiếu trường bắt buộc, đầu biểu mẫu hiện tóm tắt lỗi;
   chọn từng lỗi để tới ô cần sửa rồi gửi lại. Chờ thông báo thành công, rồi chọn **Xem chi tiết phiếu**.
   Tránh gửi lại chỉ vì hàng đợi chưa xử lý ngay. Phiếu VPN được n8n chuyển đến nhóm Network khi tự động hóa bật.
5. Theo dõi trạng thái, người phụ trách, hạn SLA và lịch sử tại `/tickets/<id>`.
   Lịch sử xếp được **Cũ nhất trước** hoặc **Mới nhất trước**.
   Tải tệp từ chính trang phiếu; liên kết tải có hạn, hết hạn thì bấm tải lại để lấy liên kết mới.

**Tệp đính kèm:** phiếu **Đã đóng** (`closed`) hoặc **Đã hủy** (`cancelled`) không nhận tệp mới;
khung chọn/kéo thả và nút tải lên được ẩn. Phiếu **Đã giải quyết** (`resolved`) vẫn cho bổ sung tệp.
Tệp an toàn đã có vẫn tải xuống được nếu bạn còn quyền đọc phiếu. Nếu phiếu vừa khép lại ở nơi khác,
API có thể trả **HTTP 409** khi tải lên: tải lại chi tiết phiếu để xem trạng thái mới, không bấm gửi lặp.
Upload đã được máy chủ ghi nhận metadata thành công trước khi đóng/hủy có thể hoàn tất sau đó; nếu phiếu đóng trong lúc quét mà chưa ghi nhận metadata, upload vẫn bị chặn.

Khi phiếu **Chờ người dùng**, khung phản hồi trích câu hỏi của kỹ thuật viên.
Nhập câu trả lời rõ ràng (ít nhất 5 ký tự), chọn **Gửi phản hồi** để trả lại bước xử lý.
Khi **Đã giải quyết**, đọc kết quả, thử lại trên máy của bạn:

- Đã ổn: chọn **Xác nhận đã hài lòng, đóng phiếu** và xác nhận đóng.
- Chưa ổn: trong **7 ngày kể từ lần giải quyết gần nhất**, chọn **Chưa khắc phục được**,
  ghi lý do 5–2.000 ký tự rồi **Gửi lại để xử lý**. Phiếu trở lại **Đang xử lý**, giữ kỹ thuật viên,
  nhóm và hạn SLA cũ. Đây không phải một phiếu mới và không cấp lại thời gian SLA.
- Quá 7 ngày hoặc đã đóng: tạo phiếu mới và ghi mã phiếu cũ. Nếu không có thời điểm giải quyết
  hợp lệ trong lịch sử, nút mở lại không xuất hiện. Không sửa đồng hồ/trạng thái bằng cách khác.

![Người tạo phiếu nhập lý do chưa khắc phục](images/guide-employee-reopen.png)

Hủy phiếu chỉ khi giao diện còn cho phép và phải nêu lý do dài **5–2000 ký tự sau khi bỏ khoảng trắng đầu/cuối**.
Cùng giới hạn này áp dụng khi kỹ thuật viên yêu cầu bổ sung và khi người tạo không phải
Agent/Manager trả lời để chuyển từ chờ người dùng sang đang xử lý. Staff bấm tiếp tục xử lý
không bắt buộc ghi lý do, kể cả khi chính họ tạo phiếu. Yêu cầu không hợp lệ không đổi
trạng thái hoặc lịch sử; nội dung hợp lệ được lưu trên timeline.
Client tích hợp cũ phải gửi thêm `note`: API từ chối thiếu lý do bằng 422; rỗng/quá dài
bị DTO chặn bằng 400. Với tiếng Việt có dấu hãy gửi JSON `note` qua API, không đưa vào
header `X-Status-Note` của PostgREST bằng Fetch; header không tự giải mã URL/Base64. Nếu báo phiếu đã thay đổi,
tải lại, đọc lịch sử rồi quyết định lại; không bấm lặp để ghi đè thao tác của người khác.

## Agent: nhận, xử lý và giải quyết

1. Mở **Bảng việc kỹ thuật viên** (`/work-queue`), chọn nhóm và hàng đợi **Nhóm của tôi · Chưa nhận**.
   Nhận phiếu bằng **Nhận xử lý** trên dòng phiếu hoặc trong khung xem nhanh. Nếu người khác nhận trước,
   tải lại để xem người phụ trách thực tế. Manager không tự có quyền nhận phiếu chỉ vì là Manager.
2. Chọn **Đang phụ trách**, bấm tiêu đề phiếu để mở khung xem nhanh (mô tả, trường bổ sung, SLA),
   rồi **Mở chi tiết và lịch sử**. Đọc mô tả, trường danh mục, tệp đã quét, lịch sử và hạn SLA trước khi hành động.
   Ô **Tìm trong hàng đợi**, bộ lọc SLA và sắp xếp chạy trên toàn hàng đợi, không chỉ trang đang xem;
   mặc định phiếu quá hạn và sắp quá hạn xếp lên đầu. **Kanban luồng việc** xem cùng phiếu theo cột trạng thái,
   **Tách làn khẩn cấp** gom phiếu khẩn cấp hoặc quá hạn lên một làn riêng.
   SLA trên giao diện giúp ưu tiên; lịch sử là căn cứ thao tác.
3. Chọn **Bắt đầu xử lý**. Khi cần thêm dữ liệu, chọn **Chờ người dùng phản hồi**, ghi rõ cần gì
   rồi **Gửi yêu cầu bổ sung**. Người dùng trả lời ngay trên phiếu; mở lại chi tiết để đọc.
4. Khi đã xử lý, chọn **Đánh dấu đã giải quyết**, nhập kết quả thực tế 5–2.000 ký tự và xác nhận.
   Nêu cách khắc phục và cách người dùng kiểm tra lại. Người tạo xác nhận đóng sau đó.

![Kỹ thuật viên xem phiếu thử nghiệm và các thao tác theo trạng thái](images/guide-agent-ticket.png)

Đề xuất phân loại của AI chỉ là gợi ý: kiểm tra danh mục, ưu tiên, nhóm và nội dung;
chỉnh lại nếu cần rồi chủ động áp dụng. Không tự xem gợi ý là thao tác đã thành công.
Phiếu mở lại bởi người tạo giữ nguyên phụ trách/SLA, vì vậy kiểm tra lại trong hàng việc của mình.

## Manager: duyệt và theo dõi

Mở **Phê duyệt phiếu hỗ trợ** (`/approvals`). Danh sách là bảng các yêu cầu đang chờ, tìm được theo
tiêu đề và lọc theo SLA. Bấm tiêu đề phiếu để mở khung xem nhanh, đối chiếu hệ thống, mức quyền, hạn dùng
và lý do, rồi chọn **Duyệt phiếu** hoặc **Từ chối phiếu**, nhập **Lý do quyết định** và **Xác nhận quyết định**.
Lý do không bắt buộc khi duyệt; từ chối phải ghi 5–2000 ký tự để người tạo biết cần bổ sung gì. Hai người quyết định cùng lúc có thể báo xung đột:
tải lại để đọc quyết định đã ghi, không gửi lại một quyết định cũ.

![Quản lý kiểm tra yêu cầu cấp quyền giả lập trước khi duyệt](images/guide-manager-approval.png)

**Báo cáo vận hành** (`/bao-cao`) chỉ cho Manager. Chọn khoảng thời gian đúng trước khi so sánh;
phân biệt số phiếu, tỷ lệ SLA và số bước xử lý H-P-D-I. Dữ liệu seed/demo chỉ để minh họa,
không dùng làm chỉ số doanh nghiệp thật. Liên kết Metabase có thể cần tài khoản Metabase riêng;
phiên bản đang dùng không mặc định có SSO OIDC miễn phí.

## Xin cấp thiết bị và nhận biên bản

1. Từ **Yêu cầu cấp thiết bị** hoặc **Xin cấp thiết bị (ứng dụng 2)** (`/thiet-bi/`),
   chọn loại, số lượng và ghi lý do. Ứng dụng 2 dùng cùng Keycloak, có thể chuyển qua trang đăng nhập.
2. Gửi một lần, theo dõi mã yêu cầu và trạng thái. Yêu cầu gắn với đơn vị đã cấu hình trong tài khoản.
3. Manager đúng đơn vị duyệt hoặc từ chối có lý do. Bộ phận IT chuẩn bị và xác nhận bàn giao
   theo các nút hiện ở trạng thái hiện hành. Không đánh dấu bàn giao khi chưa bàn giao thực tế.
4. Sau bàn giao, người có quyền tải **biên bản PDF**. Chỉ các bên được phân quyền đọc được;
   nếu URL hết hạn, mở lại yêu cầu để xin URL mới. Biên bản được lưu trong SeaweedFS.

## Trợ lý AI: hội thoại và giọng nói

Menu **Trợ lý AI** (`/tro-ly`) chỉ hiện khi tính năng được bật cho tài khoản/hồ sơ triển khai.
Nếu chưa cấu hình AI hoặc dịch vụ chưa sẵn sàng, báo quản trị viên; không gửi khóa API vào ô chat.

![Trợ lý AI với ô nhập và điều khiển giọng nói; lịch sử riêng đã được che](images/guide-assistant-voice.png)

- **Cuộc trò chuyện mới** tạo ngữ cảnh riêng. Chọn cuộc cũ để hỏi tiếp, đổi tên để dễ tìm.
  Tải lại trang vẫn giữ tin nhắn; **Tải tin nhắn cũ** xem phần lịch sử trước đó.
  Xóa hội thoại cần xác nhận và xóa cả tin nhắn/bộ nhớ. Trên điện thoại mở danh sách bằng **Mở lịch sử hội thoại**.
- Hỏi về mạng/VPN, tài khoản/quyền, phần mềm, thiết bị, phiếu hoặc báo cáo IT. Nêu lỗi và điều đã thử.
  Câu ngoài phạm vi sẽ được hướng về hỗ trợ IT. Trợ lý dùng ngữ cảnh hội thoại và tri thức Wiki;
  kiểm tra nguồn/kết quả trước khi làm theo, không đưa mật khẩu/OTP/dữ liệu nhạy cảm vào chat.
- Bấm **Nhập giọng nói**, cấp quyền micro và nói tiếng Việt. Nội dung vào ô nhập,
  **chưa tự gửi**. **Tạm dừng micro** để sửa chữ, **Tiếp tục nói** nối thêm, **Kết thúc** đóng micro.
  Nhận giọng nói phụ thuộc trình duyệt, HTTPS/localhost và dịch vụ của trình duyệt;
  âm thanh có thể được gửi tới dịch vụ đó. DX-Desk không lưu audio. Nhập chữ vẫn dùng được khi micro không hoạt động.
- Bấm gửi/Enter; Shift+Enter xuống dòng. Trong lúc chờ hiển thị **Thinking**,
  có thể **Dừng trả lời** cả lúc chuẩn bị gửi hoặc đang nhận. Phần đã nhận được giữ;
  không mặc định xem phần bị dừng là kết quả hoàn chỉnh. Khi xong có thể xem nguồn Wiki tham khảo;
  giao diện không hiển thị nhật ký nội bộ như “Các bước xử lý” hoặc “Đang tìm bài Wiki liên quan”.
- **Nghe câu trả lời** dùng giọng trên thiết bị, có tạm dừng/tiếp tục/dừng.
  Trình duyệt thiếu giọng tiếng Việt có thể đọc bằng giọng mặc định. Đổi hội thoại, gửi câu hỏi
  hoặc rời trang sẽ dừng micro/đọc để tránh thu lại tiếng đọc.
- Nếu AI đề xuất tạo phiếu/task, đọc bản xem trước rồi **xác nhận** hoặc hủy.
  Chỉ báo đã tạo khi có mã/kết quả từ hệ thống. AI không tự phê duyệt hoặc vượt quyền người đăng nhập.

Mỗi hội thoại chỉ sinh một câu trả lời tại một thời điểm. Khi mất mạng, đợi đồng bộ lại
hoặc tải lại trang trước khi gửi tiếp. Nếu tiến trình chết giữa chừng, lease lượt đang dở
hết sau khoảng 5 phút. Token hết hạn lúc hoàn tất không làm mất kết quả đã được dịch vụ ký và lưu.

## Khi cần hỗ trợ

Ghi thời điểm, mã phiếu/yêu cầu, vai trò và thông báo lỗi; gửi ảnh đã che thông tin nhạy cảm.
401: thử đăng nhập lại. 403: kiểm tra quyền với quản trị viên. 404: kiểm tra mã và quyền sở hữu.
Không gửi cookie, token, mật khẩu hoặc khóa AI. Vận hành xem [van-hanh.md](van-hanh.md).

Người nghiệm thu khác tác giả thực hiện lần lượt: tạo VPN → nhận/xử lý → hỏi bổ sung/trả lời →
giải quyết → mở lại có lý do → giải quyết/đóng; duyệt cấp quyền; xin/duyệt/bàn giao thiết bị/PDF;
chat mới/hỏi tiếp/đổi tên/xóa, nhập giọng nói và đọc/tạm dừng. Ghi SHA và kết quả vào PR/issue #91.
