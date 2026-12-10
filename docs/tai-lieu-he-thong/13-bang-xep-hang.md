# 13. Bảng xếp hạng

> **Màn hình:** `/leaderboard`; ô "Hạng tuần" ở Tổng quan · **Module BE:** `leaderboard` ·
> **Cờ tính năng:** `LEADERBOARD` · **Ai dùng:** người học · **Đặc tả sâu:** `docs/logic-nghiep-vu/leaderboard.md`

## 1. Mục đích

So thứ hạng giữa người học theo tuần, tháng hoặc toàn thời gian, với mọi người hoặc riêng bạn bè,
để tạo động lực học đều.

## 2. Nghiệp vụ và logic

1. **Không có bảng điểm riêng.** Mỗi lần đọc, gom `activity_logs` theo người rồi quy ra điểm bằng
   **đúng công thức XP của cấp độ** (`xpFromActivityCounts`) — "cấp độ nói một đằng, thứ hạng nói một
   nẻo" không thể xảy ra.
2. Chỉ xếp hạng tài khoản `USER` đang `ACTIVE`. `scope = friends` chỉ xếp mình và bạn bè đã kết bạn.
3. Kỳ: `week` (thứ Hai → Chủ nhật), `month`, `all`. Xem được **kỳ cũ** bằng cách gửi `date` = một ngày
   bất kỳ trong kỳ (`resolveLeaderboardPeriod`). Gửi ngày chứ không gửi "lùi N kỳ" vì số lùi đổi
   nghĩa ngay khi sang kỳ mới.
4. **Kỳ đã qua tự chốt số** vì truy vấn chặn cả hai đầu `local_date` — không lưu bảng kết quả kỳ.
   Đồng hồ đếm ngược tới `closesAt` = 00:00 ngày sau kỳ theo giờ người xem.
5. Sắp xếp theo `metric`:
   - `xp`: XP giảm dần; hoà thì **ít** lượt hơn đứng trên (cùng điểm mà làm ít lượt là chọn việc nặng hơn);
   - `activities`: số lượt giảm dần; hoà thì nhiều XP hơn đứng trên;
   - cuối cùng chốt bằng `userId` để thứ tự ổn định giữa các lần tải.
6. Trả top `limit` (mặc định 20, 3–50), dòng `me` nếu người xem ngoài top, `totalRanked`. Cấp độ
   (tính trên toàn bộ lịch sử) và chuỗi ngày nạp cho mọi người trong bảng; khung viền ảnh đại diện
   chỉ nạp cho các dòng sẽ hiện.
7. `GET /leaderboard/me` — hạng **tuần này** của người xem, dùng **chính** hàm xếp hạng ở trên (không
   tự đếm lại), cho ô chỉ số ở Tổng quan.
8. FE tự tải lại mỗi 30 giây khi đang xem kỳ hiện tại; kỳ đã qua không tải lại.

## 3. Dữ liệu

Chỉ đọc: `activity_logs` (gom theo `(user_id, type)` trong kỳ), `users` (vai trò, trạng thái, tên),
`user_streaks` (cột chuỗi), `friendships` (phạm vi bạn bè), `user_equipped_items` (khung viền, qua `shop.frame`).

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /leaderboard?range=&date=&metric=&scope=&limit=` | Bảng xếp hạng |
| `GET /leaderboard/me` | Hạng tuần của tôi |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/leaderboard/leaderboard.routes.ts` | Endpoint `/leaderboard/*`, `requireRole(USER)`; gọi thẳng service |
| `be/src/modules/leaderboard/leaderboard.service.ts` | `getLeaderboard` (một `groupBy` cho mọi người, `scoreUsers`, sắp xếp, nạp tên/chuỗi/cấp độ/khung), `getMyWeeklyStanding` |
| `be/src/modules/statistics/statistics.service.ts` | `getLevelsFor` — cấp độ nhiều người một truy vấn |
| `be/src/modules/shop/shop.frame.ts` | `getEquippedFrameUrls` — khung viền |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/leaderboard/components/LeaderboardPage.tsx` | Trang Bảng xếp hạng: chọn kỳ (Tuần/Tháng/Tất cả), lùi/tiến kỳ, đếm ngược tới lúc đóng kỳ, chọn tiêu chí XP/Số lượt, phạm vi Mọi người/Bạn bè, bảng hạng kèm cấp độ, chuỗi, khung viền, dòng của tôi, mốc cập nhật lần cuối |
| `fe/src/features/leaderboard/leaderboard.api.ts` | `getLeaderboard`, `getMyStanding` |
| `fe/src/features/leaderboard/leaderboard.hooks.ts` | `leaderboardKeys`; `useLeaderboard` (tự tải lại 30 giây khi xem kỳ hiện tại), `useMyStanding` |
| `fe/src/features/statistics/components/InsightsSection.tsx` | Ô "Hạng tuần" ở Tổng quan |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/leaderboard/leaderboard-period.ts` | `resolveLeaderboardPeriod` — từ `range` + `date` + múi giờ ra mốc đầu, mốc cuối, `isCurrent`, `closesAt` |
| `shared/src/level/level.ts` | `xpFromActivityCounts`, `levelFromXp` |
| `shared/src/schemas/leaderboard.schema.ts` | `leaderboardQuerySchema`; kiểu `LeaderboardEntry`, `LeaderboardPeriod`, `LeaderboardResult`, `MyWeeklyStanding` |

## 8. Luồng lấy dữ liệu

1. `LeaderboardPage` → `useLeaderboard({range, date, metric, scope})` → `GET /leaderboard?...`.
2. `resolveLeaderboardPeriod` tính kỳ theo múi giờ người xem.
3. Một truy vấn `activity_logs.groupBy({ by: [userId, type], where: { localDate ∈ kỳ, user: USER + ACTIVE (+ bạn bè) } })`.
4. Quy ra XP và số lượt cho từng người, sắp xếp, cắt top, nạp tên/chuỗi/cấp độ/khung viền.
5. FE vẽ bảng; mỗi dòng dùng `Avatar` với `frameUrl` từ DTO.

## 9. Liên quan

Điểm đến từ hoạt động học ([04](04-hoc-on-tap-noi-tu.md), [08](08-thoi-quen.md)). Phạm vi bạn bè
dùng [14](14-ban-be.md). Khung viền mua ở [12](12-cua-hang-vi-kho.md).
