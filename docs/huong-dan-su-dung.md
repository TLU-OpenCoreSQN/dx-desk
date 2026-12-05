# DX-Desk user guide

This guide covers the enterprise interface ([ADR 0012](adr/0012-he-token-giao-dien-doanh-nghiep.md)), with AI conversations and reopening tickets within 7 days.
Screenshots use demo accounts and tickets labelled `[SYNTHETIC]`, not operational data.
The default address is `http://localhost:9080`; administrators give the real address when deploying.
Passwords are handed over separately by an administrator; never put them in a ticket or the AI assistant.

The DX-Desk interface is in Vietnamese. Button and menu names are quoted below in Vietnamese, as they appear on
screen, followed by an English translation.

## Table of contents

1. [Signing in and choosing a task](#1-signing-in-and-choosing-a-task)
2. [Employee: send a ticket and follow it to the end](#2-employee-send-a-ticket-and-follow-it-to-the-end)
3. [Agent: claim, work on and resolve](#3-agent-claim-work-on-and-resolve)
4. [Manager: approve and monitor](#4-manager-approve-and-monitor)
5. [Device requests and handover records](#5-device-requests-and-handover-records)
6. [AI assistant: conversations and voice](#6-ai-assistant-conversations-and-voice)
7. [Getting help](#7-getting-help)

## 1. Signing in and choosing a task

1. Open DX-Desk and choose **Đăng nhập hệ thống (SSO)** (sign in with SSO). The page moves to Keycloak.
2. Enter your account; if asked, set up/enter the OTP code from your authenticator app.
3. Back in DX-Desk, the menu shows only the functions you are granted. The home page shows your work and links to
   the existing request, work queue and approval screens. Choose **Đăng xuất** (sign out) when you finish on a
   shared computer.

The signed-in **Trang chủ** (home) includes:

- **Việc cần xử lý** (work to handle): your tickets waiting for a reply or result confirmation. Agents also see
  assigned work, their team's unclaimed tickets and devices ready for preparation/handover. Managers additionally
  see support and device approval queues allowed by their existing permissions. An empty queue says
  **Không có công việc cần xử lý.**; a failed request shows a retry action instead of claiming the queue is empty.
- **Việc trong tháng** (this month's work): requests you submitted in the current Vietnam calendar month,
  grouped by their current status. Resolved/closed support tickets and handed-over devices count as processed;
  cancellations/rejections have their own count. These are personal counts, not system-wide productivity figures.
- **Phiếu của tôi** (my requests): your six most recent support/device requests, with links to the existing screens.
- **Thông báo** (notifications): the five latest status updates from requests you may follow. This is a read-only
  overview, not a separate organisation announcement feed or an unread-message counter.
- **Lịch trình sắp tới** (upcoming schedule): the next five active ticket deadlines within 30 days, using the same
  SLA calculation as the ticket screens. Paused, completed, overdue and undated work is excluded. No meetings or
  holidays are generated. An empty schedule says **Không có lịch trình sắp tới.**

Choose **Làm mới** (refresh) to read the latest data. Home cards never approve, assign or change a request; follow
their links to use the existing workflow. Disabled business modules are omitted from data loading and summaries.

The **Chế độ tối** (dark mode) button in the page header switches between a light and a dark background. It follows
the operating system setting by default; your choice is remembered in the browser and shared with the device request
app. The interface no longer offers accent colours or UI styles.

| Role | Main tasks | Where |
|---|---|---|
| Employee | Send and follow own tickets, request devices, ask the assistant | **Gửi yêu cầu** (send a request), **Phiếu của tôi** (my requests: tickets and device requests together), **Trợ lý AI** (AI assistant) |
| Agent | Claim tickets for the team, ask for more information, work on them and record the result; prepare and hand over approved devices | **Danh sách phiếu** (choose support or device requests), **Bảng việc kỹ thuật viên** (agent work queue), **Nhập nhân viên** (employee import) |
| Manager | Approve requests, follow devices for their department and reports | **Danh sách phiếu** (choose support or device requests), **Phê duyệt phiếu** (approvals), **Nhập nhân viên**, **Báo cáo vận hành** (operations report) |

One person may have several roles. A role does not override data ownership/department; not seeing other people's
tickets is expected. A 404 page can also mean that you have no read permission.

For staff, **Danh sách phiếu** (`/tickets`) uses the same **Tất cả / Hỗ trợ / Thiết bị** segmented buttons as
**Phiếu của tôi**. **Tất cả** combines permitted support and device requests in one paginated list. The selection
is saved in the URL, works after a reload and supports browser Back.
Existing `/device-requests` links open the device selection for staff. Employees still use the device submission
form from **Gửi yêu cầu**. **Phiếu của tôi** stays separate because it lists only requests created by you.

Managers use **Phê duyệt phiếu** (`/approvals`) with the same three buttons. **Hỗ trợ** shows tickets waiting
for access approval. **Thiết bị** shows pending device requests in the Manager's department, excluding the
Manager's own requests. Read the reason, choose approve or reject, add a reason when rejecting and confirm.
A concurrent decision reloads the queue rather than applying another decision. Preparation and handover still
use the existing technician workflow in the device application.

**Nhập nhân viên** (`/nhap-nhan-vien`) accepts the provided UTF-8 CSV template, previews each row before any
account is changed, then requires confirmation. Technicians may import `Employee` accounts; Managers may import
`Employee`, `Agent` and `Manager`. Existing explicitly delegated `employee-import` administrators retain access.
The operator must configure `EMPLOYEE_IMPORT_CLIENT_SECRET` and run `node scripts/setup-employee-import.mjs`
(or `node scripts/dxdesk.mjs up`). New-account invitations require Keycloak SMTP; missing SMTP is reported as a
partial result, never a completed invitation. Existing accounts are not recreated or silently promoted.

## 2. Employee: send a ticket and follow it to the end

1. Choose **Gửi yêu cầu** (`/gui-yeu-cau`), then **Báo sự cố hoặc cần hỗ trợ** (report an issue or get help), which
   opens `/tickets/new`. A device you already use that is broken or slow is an issue: pick the category
   **Sự cố thiết bị** (device fault). Pick the right category first, because each category has its own
   required fields. VPN, for example, needs the client version and the error message. Describe what you tried, when
   the error happened and the expected result.
2. Read the suggested knowledge articles. If you solved the problem yourself, choose the self-service completion
   action; otherwise keep sending the ticket. The draft is kept when you choose to keep it and can be deleted when
   leaving the page.
3. Choose a suitable priority; **Critical** needs the Manager role. Add files if needed, up to 10 MiB per file;
   only allowed types are accepted and ClamAV scans them. A blocked file or a failed scan does not count as sent.
4. Press **Gửi phiếu hỗ trợ** (send ticket). If required fields are still missing, an error summary appears at the top
   of the form; choose each error to jump to the field to fix, then send again. Wait for the success message, then
   choose **Xem chi tiết phiếu** (view ticket). Do not send again just because the queue has not picked it up yet.
   VPN tickets are routed by n8n to the Network team when automation is enabled.
5. **Phiếu của tôi** (`/phieu-cua-toi`) lists every ticket and device request you sent, newest first; filter by
   **Hỗ trợ** (support) or **Thiết bị** (device). Follow the status, assignee, SLA deadline and history at
   `/tickets/<id>`. The history can be sorted
   **Cũ nhất trước** (oldest first) or **Mới nhất trước** (newest first). Download files from the ticket page itself;
   download links expire, so press download again to get a new link.

**Attachments:** a **Đã đóng** (`closed`) or **Đã hủy** (`cancelled`) ticket accepts no new files; the file picker,
drag-and-drop area and upload button are hidden. A **Đã giải quyết** (`resolved`) ticket still accepts extra files.
Existing safe files can still be downloaded while you can read the ticket. If the ticket was just closed elsewhere,
the API may return **HTTP 409** on upload: reload the ticket to see the new status instead of pressing send again.
An upload whose metadata the server recorded before closing/cancelling may still complete afterwards; if the ticket
closes during the scan before the metadata is recorded, the upload is still blocked.

When a ticket is **Chờ người dùng** (waiting for user), the reply box quotes the agent's question.
Write a clear answer (at least 5 characters) and choose **Gửi phản hồi** (send reply) to return it to processing.
When it is **Đã giải quyết** (resolved), read the result and try again on your computer:

- It works: choose **Xác nhận đã hài lòng, đóng phiếu** (confirm and close) and confirm.
- It still fails: within **7 days of the latest resolution**, choose **Chưa khắc phục được** (not fixed yet),
  write a reason of 5–2,000 characters, then **Gửi lại để xử lý** (send back for processing). The ticket returns to
  **Đang xử lý** (in progress) and keeps the agent, team and original SLA deadline. It is not a new ticket and the SLA
  time is not reset.
- After 7 days or once closed: create a new ticket and mention the old ticket number. If the history has no valid
  resolution time, the reopen button does not appear. Do not change clocks/status in any other way.

![Requester entering the reason the problem is not fixed](images/guide-employee-reopen.png)

Cancel a ticket only while the interface still allows it, with a reason of **5–2000 characters after trimming leading
and trailing spaces**. The same limit applies when an agent asks for more information and when a requester who is not
an Agent/Manager replies to move the ticket from waiting-for-user to in progress. Staff pressing continue need no
reason, even on tickets they created. Invalid requests change neither status nor history; valid text is stored on the
timeline. Older integration clients must also send `note`: the API rejects a missing reason with 422; empty/too long
values are blocked by the DTO with 400. For Vietnamese text with diacritics, send the JSON `note` through the API
instead of the PostgREST `X-Status-Note` header with Fetch; the header does not decode URL/Base64 automatically. If
the ticket is reported as changed, reload it, read the history and decide again; do not press repeatedly to overwrite
someone else's action.

## 3. Agent: claim, work on and resolve

1. Open **Bảng việc kỹ thuật viên** (`/work-queue`), choose the team and the queue **Nhóm của tôi · Chưa nhận**
   (my team · unclaimed). Claim a ticket with **Nhận xử lý** (claim) on the ticket row or in the quick-view panel. If
   someone else claimed it first, reload to see the actual assignee. Managers cannot claim tickets just because they
   are Managers.
2. Choose **Đang phụ trách** (assigned to me), click the ticket title to open the quick-view panel (description, extra
   fields, SLA), then **Mở chi tiết và lịch sử** (open detail and history). Read the description, category fields,
   scanned files, history and SLA deadline before acting.
   The **Tìm trong hàng đợi** (search the queue) box, the SLA filter and sorting work on the whole queue, not only the
   page you are viewing; by default overdue and nearly overdue tickets come first. **Kanban luồng việc** (workflow
   kanban) shows the same tickets in status columns, and **Tách làn khẩn cấp** (separate urgent lane) groups urgent or
   overdue tickets into their own lane. SLA in the interface helps prioritise; the history is the basis for actions.
3. Choose **Bắt đầu xử lý** (start working). When you need more data, choose **Chờ người dùng phản hồi** (wait for
   user), state clearly what you need, then **Gửi yêu cầu bổ sung** (send request). The user answers on the ticket;
   open the detail again to read it.
4. When done, choose **Đánh dấu đã giải quyết** (mark resolved), enter the actual result in 5–2,000 characters and
   confirm. Explain the fix and how the user can check it. The requester confirms closing afterwards.

![Agent viewing a test ticket and the actions available for its status](images/guide-agent-ticket.png)

AI triage suggestions are only suggestions: check category, priority, team and content, adjust if needed, then apply
them yourself. Never treat a suggestion as an action that already succeeded. A ticket reopened by the requester keeps
its assignee/SLA, so check your own queue again.

## 4. Manager: approve and monitor

Open **Phê duyệt phiếu hỗ trợ** (`/approvals`). The list is a table of pending requests that can be searched by title
and filtered by SLA. Click a ticket title to open the quick-view panel, check the system, access level, validity
period and reason, then choose **Duyệt phiếu** (approve) or **Từ chối phiếu** (reject), enter **Lý do quyết định**
(decision reason) and **Xác nhận quyết định** (confirm decision). A reason is optional when approving; a rejection
needs 5–2,000 characters so the requester knows what to add. Two people deciding at the same time may get a conflict:
reload to read the recorded decision instead of sending an old decision again.

![Manager reviewing a synthetic access request before approval](images/guide-manager-approval.png)

**Báo cáo vận hành** (operations report, `/bao-cao`) is for Managers only. Choose the right time range before
comparing; distinguish ticket counts, SLA rates and the number of H-P-D-I processing steps. Seed/demo data is for
illustration only and is not a real enterprise metric. The Metabase link may need a separate Metabase account; the
edition in use has no free OIDC SSO by default.

## 5. Device requests and handover records

1. To ask for a new or additional device, choose **Gửi yêu cầu** → **Xin cấp thiết bị mới** (request a new device);
   the form opens directly inside the portal. Choose the type and quantity and write a reason; for
   **Thiết bị khác (Other)** also type the specific device (for example a mini projector). Your requests also
   appear in **Phiếu của tôi**. Employees do everything here and are not sent to a separate application.
   Managers and IT see the requests they handle under **Danh sách phiếu** → **Thiết bị**. Only they get the
   **Mở ứng dụng cấp phát (tab mới)** button, which opens the dedicated workspace `/thiet-bi/` (app 2) with the
   approval and handover actions, using the same account and request data; it may pass through the sign-in page.
   **Về yêu cầu thiết bị** returns to the portal's device page.
2. Send once and follow the request number and status. The request is tied to the department configured on your
   account.
3. A Manager of the same department approves, or rejects with a reason. IT prepares and confirms the handover with
   the buttons shown for the current status. Never mark a handover before it actually happened.
4. After handover, authorised people can download the **PDF record**. Only parties with permission can read it;
   if the URL has expired, open the request again to get a new URL. Records are stored in SeaweedFS.

## 6. AI assistant: conversations and voice

The **Trợ lý AI** menu (`/tro-ly`) appears only when the feature is enabled for the account/deployment profile.
If AI is not configured or the service is not ready, tell an administrator; never paste API keys into the chat.

![AI assistant with the input box and voice controls; private history is masked](images/guide-assistant-voice.png)

- **Cuộc trò chuyện mới** (new conversation) creates a separate context. Pick an old one to continue, and rename it to
  find it easily. Reloading the page keeps the messages; **Tải tin nhắn cũ** (load older messages) shows earlier
  history. Deleting a conversation needs confirmation and deletes its messages/memory too. On phones, open the list
  with **Mở lịch sử hội thoại** (open conversation history).
- Ask about network/VPN, accounts/permissions, software, devices, tickets or IT reports. State the error and what you
  tried. Out-of-scope questions are redirected to IT support. The assistant uses the conversation context and Wiki
  knowledge; check the sources/results before following them, and never put passwords/OTP/sensitive data in the chat.
- Press **Nhập giọng nói** (voice input), allow the microphone and speak Vietnamese. The text goes into the input box
  and is **not sent automatically**. **Tạm dừng micro** (pause microphone) lets you edit, **Tiếp tục nói** (continue
  speaking) appends, **Kết thúc** (finish) closes the microphone. Speech recognition depends on the browser,
  HTTPS/localhost and the browser's service; audio may be sent to that service. DX-Desk stores no audio. Typing still
  works when the microphone does not.
- Press send/Enter; Shift+Enter adds a new line. While waiting, **Thinking** is shown, and **Dừng trả lời** (stop
  answering) works both while preparing to send and while receiving. The part already received is kept; a stopped
  answer is not treated as complete by default. When finished you can view the Wiki sources used; the interface does
  not show internal logs such as "Các bước xử lý" (processing steps) or "Đang tìm bài Wiki liên quan" (searching
  related Wiki articles).
- **Nghe câu trả lời** (listen to the answer) uses the device's voice, with pause/resume/stop. Browsers without a
  Vietnamese voice may read with the default voice. Changing conversation, sending a question or leaving the page
  stops the microphone/reading so the speech is not recorded again.
- Employee sees **Agent cá nhân · Toàn quyền (phiếu của tôi)**. For example, send “Tạo cho tôi 1 phiếu báo thay thế chuột
  mới, vì chuột cũ đã hỏng”. The Agent reads the current form, asks for missing equipment code/work location with
  **Cần bổ sung thông tin**, and retains answers across messages and F5. Once all required values are supplied, it
  creates one ticket for the signed-in account and links to it. “Làm tiếp” returns the existing ticket after creation.
  This creates a support ticket, not an automatically approved purchase/device request.
- Ask “Xem trạng thái và lịch sử phiếu … của tôi” to read your own ticket and metadata. “Gửi phản hồi vào phiếu đó:
  …” adds your supplied text as a comment after checking the current version. To request a new device, say “Tạo đề
  nghị cấp một chuột mới, lý do …”. Supply the device type, quantity (1–10) and reason when asked; the Agent creates
  your request in **Chờ duyệt**, using your account's department. A Manager must still approve it. The assistant
  can read the request/history afterwards; it cannot approve or hand over a device for an Employee.
- Staff can choose **Luôn xác nhận** (one preview to confirm/cancel), **Tự phản hồi/nhận phiếu** (delegate only
  requested replies/claims), or **Toàn quyền (Full access)** (execute the requested permitted workflow actions).
  Employee has confirmation/Full access for their own tickets and requests only. The mode is saved per conversation/account and does not
  grant more data, department, approval or assignment rights. Manager without Agent cannot claim tickets personally.
- Full access plans all requested steps, executes permitted ones and reports results in Vietnamese. It may ask for
  missing input or explain a permission/workflow block; that differs from asking to confirm an already delegated
  action. Describe the target and assignee when changing responsibility. A ticket **Đã phân công** with **Chưa có
  người nhận** has reached a processing team but has no individual technician yet.

Each conversation generates only one answer at a time. Navigation, F5 and closing a tab leave an accepted session
run executing on the server. Reopen the conversation to see its saved progress/result. Use **Dừng trả lời** to stop
explicitly and **Tiếp tục** or “làm tiếp” for remaining work; completed actions are retained rather than rolled back.
If the process dies midway, the lease of the pending turn expires after about 5 minutes.
A token that expires at completion does not lose the result already signed and stored by the service.

## 7. Getting help

Note the time, ticket/request number, role and error message; send screenshots with sensitive data masked.
401: sign in again. 403: check your permissions with an administrator. 404: check the number and ownership.
Never send cookies, tokens, passwords or AI keys. Operations are described in [van-hanh.md](van-hanh.md).

An acceptance tester other than the author runs, in order: create a VPN ticket → claim/work → ask for more/answer →
resolve → reopen with a reason → resolve/close; approve an access request; request/approve/hand over a device and its
PDF; new chat/follow-up/rename/delete, voice input and read-aloud/pause. Record the SHA and results in PR/issue #91.
