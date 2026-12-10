# 18. Thông báo và nhắc nhở

> **Màn hình:** chuông thông báo trên thanh trên cùng, `/notifications`, tab Nhắc nhở ở trang cá nhân
> (`/profile?tab=reminders`), `/admin/announcements` · **Module BE:** `notifications` + `be/src/jobs` ·
> **Cờ tính năng:** không có (tắt được là tự khoá cửa) · **Ai dùng:** cả hai vai trò xem danh sách
> thông báo; cấu hình nhắc nhở chỉ người học; gửi thông báo hàng loạt chỉ quản trị viên

## 1. Mục đích

Nhắc người học quay lại học đúng giờ họ chọn, cảnh báo khi chuỗi ngày sắp đứt, và báo cho người
dùng những việc liên quan tới họ (lời mời kết bạn, được nhắc tên trong nhóm, yêu cầu vào nhóm được
duyệt, mục tiêu đã đạt…). Quản trị viên dùng cùng kênh này để gửi thông báo tới mọi người.

## 2. Nghiệp vụ và logic

### 2.1. Một chỗ sinh thông báo, luôn lưu trước

1. Mọi module muốn báo cho ai đó đều gọi `notificationService.createNotification()` — không module
   nào tự ghi bảng `notifications`.
2. Mỗi thông báo mang một `dedupeKey`. Bảng có ràng buộc `@@unique([userId, dedupeKey])`; gọi lại
   với cùng khoá thì hàm trả `null` và không tạo thêm dòng. Nhờ vậy cron chạy lại nhiều lần trong
   ngày vẫn không gửi trùng.
3. **Thông báo luôn lưu vào DB trước, push chỉ là kênh báo thêm.** Push có thể bị chặn hoặc bỏ lỡ;
   mở app lên vẫn phải thấy. Nếu `dedupeKey` báo đã tạo từ trước thì cũng không push nữa.
4. Push đi qua OneSignal (`sendPush`). Chưa cấu hình `ONESIGNAL_APP_ID`/`ONESIGNAL_API_KEY` thì
   chỉ ghi log và bỏ qua, job không chết. OneSignal **không** lên lịch gì — lịch gửi chỉ do
   `be/src/jobs` quyết định.

### 2.2. Cấu hình nhắc nhở của người học

1. `notification_settings` giữ **công tắc tổng** (`isEnabled`) và hai loại cảnh báo:
   `remindStreakAtRisk` (chuỗi sắp đứt) và `remindReviewDue` (kèm số thẻ tới hạn trong lời nhắc).
2. Bảng `reminders` giữ **nhiều mốc nhắc** cho một người: giờ (`timeOfDay`), các thứ trong tuần
   (`daysOfWeek`, mặc định cả tuần), bật/tắt riêng từng mốc.
   - Tối đa `MAX_REMINDERS_PER_USER` = 10 mốc mỗi người (vượt thì 400).
   - `@@unique([userId, timeOfDay])` chặn hai mốc cùng giờ.
3. Đăng ký tài khoản tạo sẵn một mốc 20:00 cả tuần — người mới chưa biết vào đâu để đặt.
4. Giờ nhắc tính theo **múi giờ của người dùng** (`users.timezone`), không theo giờ máy chủ.

### 2.3. Cron nhắc nhở (`reminder.job.ts`, 15 phút một lượt)

Mỗi lượt quét ba loại mốc. Mọi lượt chỉ xét tài khoản vai trò `USER` (lọc ở job, vì tài khoản có thể
được nâng lên quản trị sau khi đã có cấu hình). Một mốc "tới giờ" khi giờ địa phương hiện tại rơi
trong cửa sổ 15 phút tính từ mốc đó — khớp đúng chu kỳ cron nên không bỏ sót, không gửi sớm.

| Lượt | Khi nào gửi | Bỏ qua khi | Nội dung, đường dẫn | `dedupeKey` |
| --- | --- | --- | --- | --- |
| 1. Mốc nhắc người dùng đặt | Mốc bật, thứ hôm nay có trong `daysOfWeek`, công tắc tổng bật | Hôm nay **đã có `activity_logs`** (đã học) | Có thẻ tới hạn (cần `remindReviewDue` và cờ `FLASHCARDS` bật): "Bạn có N thẻ cần ôn…", tới `/review`. Không có thì nhắc chuỗi hiện tại hoặc mời bắt đầu chuỗi mới, tới `/review` (hoặc `/` nếu Ôn tập đang tắt) | `DAILY_REMINDER:<reminderId>:<local_date>` |
| 2. Chuỗi sắp đứt | 21:30 giờ người dùng, `remindStreakAtRisk` bật | Chuỗi đang là 0, hoặc hôm nay đã học | "Chuỗi N ngày sắp đứt", tới `/learn` | `STREAK_AT_RISK:<local_date>` |
| 3. Giờ nhắc của thói quen | `habits.reminder_time` tới giờ, cờ `HABITS` bật, công tắc tổng bật | **Chính thói quen đó** đã làm xong trong kỳ, hoặc thói quen đang tạm dừng (`is_active = false`) / không có lịch hôm nay | "Đến giờ: <tên thói quen>", tới `/habits` | `DAILY_REMINDER:HABIT-<habitId>:<local_date>` |

Ba lý do đáng nhớ:

- **Không nhắc người đã học hôm nay** (lượt 1 và 2): nhắc người đang học đều là cách nhanh nhất
  khiến họ tắt thông báo.
- **Lượt 3 là ngoại lệ**: lời nhắc nói về một việc người dùng tự đặt giờ, nên người ôn thẻ từ sáng
  vẫn được nhắc nghe podcast lúc tối. Job hỏi `habitService.isHabitDoneThisPeriod`, không tự đếm
  `habit_check_ins` (thói quen tự động không có dòng nào ở đó).
- **Khoá lượt 1 có `reminderId`**: đặt 8:00 và 20:00 là hai lời nhắc cố ý khác nhau trong cùng một
  ngày. Thiếu id, mốc thứ hai bị coi là trùng và im lặng. Tiền tố `HABIT-` ở lượt 3 tách khỏi khoá
  của bảng `reminders`, dùng chung loại `DAILY_REMINDER` để khỏi thêm giá trị enum.
- Cờ tính năng kiểm ở **job**, không ở chỗ tạo cấu hình: nhắc người dùng đi làm một việc mà bấm vào
  ra 404 thì họ sẽ tắt thông báo.

### 2.4. Các loại thông báo và nơi sinh ra

| Loại (`NotificationType`) | Sinh ở | Gửi cho |
| --- | --- | --- |
| `DAILY_REMINDER` | `jobs/reminder.job.ts` (lượt 1 và 3) | Người học |
| `STREAK_AT_RISK` | `jobs/reminder.job.ts` (lượt 2) | Người học |
| `GOAL_ACHIEVED` | `activity-logs/activity-log.service.ts` (sau khi ghi hoạt động) | Người học đạt mục tiêu |
| `FRIEND_REQUEST` | `friends/friends.service.ts` | Người nhận lời mời |
| `MENTIONED` | `community/mention.service.ts` | Người được `@` trong nhóm |
| `GROUP_JOIN_REQUEST`, `GROUP_JOIN_APPROVED`, `GROUP_JOIN_REJECTED`, `GROUP_STUDY_SET_SHARED` | `groups/group.service.ts` | Trưởng nhóm / người xin vào / mọi thành viên |
| `GROUP_WARNING`, `GROUP_BLOCKED`, `GROUP_UNBLOCKED` | `admin/admin-group.service.ts` | Thành viên nhóm |
| `STUDY_SET_REPORTED` | `library/library.service.ts` | Mọi quản trị viên |
| `STUDY_SET_BLOCKED`, `STUDY_SET_UNBLOCKED`, `STUDY_SET_REPORT_RESOLVED` | `admin/admin-study-set.service.ts` | Chủ bộ thẻ / người báo cáo |
| `PASSWORD_RESET_REQUEST` | `auth/password-reset.service.ts` | Quản trị viên |
| `ANNOUNCEMENT` | `notifications/notification.service.ts` (`createAnnouncement`) | Mọi người hoặc một vai trò |

`REVIEW_DUE` và `MISTAKES_PENDING` vẫn nằm trong enum nhưng **không còn chỗ nào sinh ra**. Giữ lại vì
thông báo cũ đã gửi đang mang giá trị đó; bỏ khỏi enum là chúng không đọc được nữa.

### 2.5. Thông báo hàng loạt của quản trị viên

1. Màn `/admin/announcements`: nhập tiêu đề, nội dung, đường dẫn (tuỳ chọn), chọn người nhận (tất cả
   hoặc một vai trò). Trước khi gửi, màn hình hiện số người sẽ nhận (`countAudience`).
2. `createAnnouncement` ghi một dòng cho mỗi người trong một transaction, cùng một dòng nhật ký
   `ANNOUNCEMENT_SENT` (chụp tiêu đề, người nhận, số người, nội dung).
3. `dedupeKey = ANNOUNCEMENT:<mốc thời gian>`: hai lần gửi là hai thông báo — gửi trùng ở đây là chủ
   ý của người gửi. Thông báo hàng loạt **không** push.

### 2.6. Xem và xử lý thông báo

- Chuông: huy hiệu số chưa đọc tự làm mới mỗi 60 giây; mở ra thấy 8 thông báo mới nhất, bấm một
  thông báo thì đánh dấu đã đọc rồi đi tới `link` của nó; có nút "Đánh dấu tất cả đã đọc".
- Trang `/notifications`: lọc Tất cả / Chưa đọc, phân trang, xoá từng thông báo, lối tắt tới tab
  Nhắc nhở. Mọi thao tác lọc theo `userId` — thông báo của người khác trả 404.
- Đánh dấu đã đọc giữ nguyên mốc đọc lần đầu.

## 3. Dữ liệu

| Bảng | Vai trò |
| --- | --- |
| `notifications` | Mỗi dòng một thông báo: `type`, `title`, `body`, `link`, `read_at`, `dedupe_key` (unique theo người) |
| `notification_settings` | Công tắc tổng + hai loại cảnh báo, một dòng mỗi người |
| `reminders` | Các mốc nhắc: `time_of_day`, `days_of_week`, `is_enabled` |
| `user_devices` | `player_id` do OneSignal SDK cấp, để gửi push |
| Đọc thêm | `activity_logs` (đã học hôm nay chưa), `user_streaks`, `habits`, `user_vocab_progress` (đếm thẻ tới hạn qua `studyService.countDueCards`), `feature_flags` |

## 4. API

| Method + đường dẫn | Ai | Việc |
| --- | --- | --- |
| `GET /notifications?page=&pageSize=&unreadOnly=` | Mọi tài khoản | Danh sách của tôi |
| `GET /notifications/unread-count` | Mọi tài khoản | Số chưa đọc cho huy hiệu |
| `PATCH /notifications/:id/read` | Mọi tài khoản | Đánh dấu đã đọc |
| `POST /notifications/read-all` | Mọi tài khoản | Đánh dấu tất cả đã đọc |
| `DELETE /notifications/:id` | Mọi tài khoản | Xoá một thông báo |
| `GET`/`PUT /notifications/settings` | `USER` | Đọc/ghi công tắc tổng và hai loại cảnh báo |
| `GET`/`POST /notifications/reminders` | `USER` | Danh sách / thêm mốc nhắc |
| `PATCH`/`DELETE /notifications/reminders/:id` | `USER` | Sửa / xoá mốc nhắc |
| `POST /notifications/devices`, `DELETE /notifications/devices/:playerId` | Mọi tài khoản | Đăng ký / huỷ thiết bị nhận push |
| `GET /admin/announcements/audience?role=` | `ADMIN` | Đếm người sẽ nhận |
| `POST /admin/announcements` | `ADMIN` | Gửi thông báo hàng loạt |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/notifications/notification.routes.ts` | Endpoint `/notifications/*`; route cấu hình và mốc nhắc gắn `requireRole(USER)`, danh sách mở cho cả hai vai trò; gọi thẳng service |
| `be/src/modules/notifications/notification.service.ts` | `createNotification` (chống trùng theo `dedupeKey`), `listNotifications`, `countUnread`, `markRead`, `markAllRead`, `deleteNotification`; `getSetting`/`updateSetting`; `listReminders`/`createReminder`/`updateReminder`/`deleteReminder`; `registerDevice`/`unregisterDevice`; `createAnnouncement`, `countAudience` |
| `be/src/jobs/reminder.job.ts` | Cron `*/15 * * * *`: `runReminderTick` gọi ba lượt `sendDueReminders`, `sendDueStreakWarnings`, `sendDueHabitReminders`; `deliver` lưu trước rồi push; `hasStudiedToday` đọc `activity_logs` theo `local_date` |
| `be/src/jobs/onesignal.client.ts` | `sendPush` — gọi REST của OneSignal; thiếu khoá thì chỉ ghi log |
| `be/src/modules/admin/admin.routes.ts` | Hai route `/admin/announcements*` gọi sang `notificationService` |
| `be/src/modules/auth/auth.service.ts` | Lúc đăng ký tạo `notification_settings` và mốc nhắc 20:00 |
| `be/src/server.ts` | Khởi động `startReminderJob` (và `startStreakFreezeJob`) khi biến môi trường `ENABLE_REMINDER_JOB` bật |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/notifications/components/NotificationBell.tsx` | Chuông trên thanh trên cùng (đặt trong `AppLayout`): huy hiệu chưa đọc, bảng thả xuống 8 thông báo mới nhất, bấm là đánh dấu đọc và đi tới `link` |
| `fe/src/features/notifications/components/NotificationsPage.tsx` | Trang `/notifications`: lọc Tất cả/Chưa đọc, phân trang, đánh dấu đọc, xoá |
| `fe/src/features/notifications/components/ReminderSettings.tsx` | Tab Nhắc nhở trong `ProfilePage` (chỉ người học): công tắc tổng, hai loại cảnh báo, thêm/sửa/xoá mốc nhắc theo giờ và thứ |
| `fe/src/features/notifications/components/AnnouncementPage.tsx` | Màn quản trị Gửi thông báo: soạn, chọn người nhận, xem số người nhận, gửi; tab Nhật ký (`ANNOUNCEMENT`) |
| `fe/src/features/notifications/components/notification-display.tsx` | `displayFor(type)` — biểu tượng và màu theo loại; `timeAgo` — "5 phút trước" theo ngôn ngữ đang chọn |
| `fe/src/features/notifications/notification.api.ts` | Hàm gọi mọi endpoint ở mục 4 |
| `fe/src/features/notifications/notification.hooks.ts` | `notificationKeys`; `useUnreadCount` (làm mới 60 giây), `useNotifications`, `useMarkRead`, `useMarkAllRead`, `useDeleteNotification`; `useNotificationSetting`, `useUpdateNotificationSetting`; `useReminders`, `useCreateReminder`, `useUpdateReminder`, `useDeleteReminder`; `useAudienceCount`, `useSendAnnouncement` |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/notification.schema.ts` | `updateNotificationSettingSchema`, `createReminderSchema`/`updateReminderSchema`, `MAX_REMINDERS_PER_USER`, `registerDeviceSchema`, `notificationQuerySchema` (boolean bằng `z.preprocess`, không `z.coerce.boolean`), `createAnnouncementSchema`; kiểu DTO |
| `shared/src/constants/enums.ts` | `NotificationType` — khớp enum trong `schema.prisma` |
| `shared/src/habit/habit-schedule.ts` | `isScheduledDay`, `weeklyQuota` — job dùng để biết thói quen có lịch hôm nay không |

## 8. Luồng lấy dữ liệu

### 8.1. Huy hiệu và chuông

1. `AppLayout` vẽ `NotificationBell` → `useUnreadCount()` → `GET /notifications/unread-count` mỗi 60 giây.
2. Mở chuông → `useNotifications({ page: 1, pageSize: 8 })` → `GET /notifications`.
3. Bấm một thông báo → `useMarkRead` → `PATCH /notifications/:id/read` → làm mới `notificationKeys`
   → `navigate(link)`.

### 8.2. Một lời nhắc từ lúc đặt tới lúc nhận

1. Người học thêm mốc 7:30 ở `ReminderSettings` → `useCreateReminder` → `POST /notifications/reminders`
   → `createReminder` (kiểm trần 10 mốc, unique giờ) → bảng `reminders`.
2. Mỗi 15 phút `runReminderTick` đọc `reminders` (kèm `users.timezone`, `notification_settings`).
3. Lúc 7:30 giờ người học: kiểm thứ trong tuần, kiểm đã học hôm nay chưa (`activity_logs` theo
   `local_date`), đếm thẻ tới hạn nếu được phép.
4. `deliver` → `createNotification` (khoá `DAILY_REMINDER:<id>:<ngày>`). Tạo mới thì `sendPush` tới
   các `user_devices` của người đó.
5. Người học mở app thấy huy hiệu tăng (lượt làm mới 60 giây kế tiếp).

## 9. Liên quan

Chuỗi ngày ở [05](05-nhat-ky-hoat-dong-chuoi-ngay.md), mục tiêu ở [07](07-muc-tieu.md), giờ nhắc
thói quen ở [08](08-thoi-quen.md), lời mời kết bạn ở [14](14-ban-be.md), đề cập và nhóm ở
[16](16-cong-dong.md), [17](17-nhom-lop.md), nhật ký thao tác ở [21](21-quan-tri-he-thong.md).
