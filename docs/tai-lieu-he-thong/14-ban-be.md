# 14. Bạn bè

> **Màn hình:** `/friends` (tab `?tab=friends|find|incoming|outgoing`); hộp thoại hồ sơ người khác ·
> **Module BE:** `friends` · **Cờ tính năng:** `FRIENDS` (tắt thì Trò chuyện tắt theo) ·
> **Ai dùng:** người học · **Đặc tả sâu:** `docs/superpowers/specs/2026-11-04-friends-core-design.md`

## 1. Mục đích

Kết bạn giữa người học bằng lời mời hai chiều, xem hồ sơ của nhau, xếp hạng trong nhóm bạn bè, và là
điều kiện để nhắn tin.

## 2. Nghiệp vụ và logic

| Quy tắc | Chi tiết |
| --- | --- |
| Ai tham gia | Chỉ tài khoản `USER` đang `ACTIVE`. Quản trị viên và tài khoản bị khoá không có trong mạng bạn bè |
| Tìm bạn | Bằng **mã công khai** 8 ký tự (bảng chữ không dễ nhầm `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`), sinh ngẫu nhiên bằng `crypto` ở backend, unique, không sửa được. Server tự cấp mã cho người dùng cũ còn thiếu lúc khởi động (`ensurePublicIds`) |
| Hiện mã ở đâu | Chỉ trong hồ sơ và kết quả tìm theo mã — không hiện ở danh sách chung, bài đăng, bảng xếp hạng |
| Một cặp, một dòng | `friendships.pair_key = "<id nhỏ>:<id lớn>"` unique, bất kể chiều lời mời. Đã có lời mời chờ mà gửi ngược lại → 409 |
| Trạng thái | `PENDING` (đang mời) hoặc `ACCEPTED`. Chỉ **người nhận** chấp nhận được |
| Từ chối / thu hồi / huỷ kết bạn | **Xoá dòng**, không giữ trạng thái lịch sử |
| Hồ sơ người khác | Tên, ảnh, ảnh bìa, cấp độ, chuỗi, trạng thái quan hệ với người xem; ảnh bìa dùng **cùng điều kiện xem** với hồ sơ |
| Huỷ kết bạn | Không xoá lịch sử tin nhắn, chỉ khoá ô soạn tin ([15](15-tro-chuyen.md)) |

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `users.public_id` | Mã công khai, unique |
| `friendships` | `requester_id`, `addressee_id`, `pair_key` (unique), `status`, `accepted_at` |
| `user_covers`, `user_avatars`, `user_streaks` | Đọc để dựng hồ sơ |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /friends?search=` | Một lần trả cả ba: bạn bè (lọc theo tên), lời mời nhận, lời mời đã gửi |
| `GET /friends/search?publicId=` | Tìm chính xác theo mã công khai |
| `GET /friends/users/:publicId/profile` | Hồ sơ + trạng thái quan hệ |
| `GET /friends/users/:publicId/cover` | Ảnh bìa người đó (cần token) |
| `POST /friends/requests/:publicId` | Gửi lời mời |
| `POST /friends/requests/:id/accept` | Chấp nhận |
| `DELETE /friends/requests/:id` | Người nhận từ chối / người gửi thu hồi |
| `DELETE /friends/:userId` | Huỷ kết bạn |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/friends/friends.routes.ts` | Endpoint `/friends/*`, `requireRole(USER)`, validate; gọi thẳng service |
| `be/src/modules/friends/friends.service.ts` | `listFriends` (ba truy vấn song song), `searchPublicId`, `getProfile`, `getProfileCoverByPublicId`, `sendRequest`, `acceptRequest`, `removeRequest`, `removeFriend`, `ensurePublicIds`, `friendshipPairKey` |
| `be/src/modules/auth/profile-cover.ts` | Gửi blob ảnh bìa |
| `be/src/modules/chat/chat.service.ts` | `areFriends`, `friendIdsOf` — điều kiện gửi tin và ai được biết trạng thái trực tuyến |
| `be/src/modules/leaderboard/leaderboard.service.ts` | Phạm vi `friends` của bảng xếp hạng |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/friends/components/FriendsPage.tsx` | Trang Bạn bè, bốn tab trên URL: **Bạn hệ thống**, **Tìm bạn** (nhập mã), **Yêu cầu kết bạn** (có huy hiệu số lời mời), **Đã gửi** |
| `fe/src/features/friends/components/UserProfileDialog.tsx` | Hộp thoại hồ sơ: ảnh bìa, avatar, cấp độ, chuỗi ngày, số hoạt động trong tháng, ngày tham gia, lần hoạt động gần nhất; nút Thêm bạn bè / Chấp nhận / Từ chối / Thu hồi lời mời / Huỷ kết bạn / Nhắn tin. Dùng lại ở nhóm lớp khi bấm vào thành viên hoặc tác giả bài |
| `fe/src/features/friends/friends.api.ts` | Hàm gọi `/friends/*` |
| `fe/src/features/friends/friends.hooks.ts` | `friendKeys`; `useFriends`, `useFriendProfile`, `useSearchFriend`, `useSendFriendRequest`, `useAcceptFriendRequest`, `useRemoveFriendRequest`, `useRemoveFriend` |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/friends.schema.ts` | `FRIENDSHIP_PUBLIC_ID_LENGTH`, `publicIdSchema`, `friendSearchSchema`; kiểu `FriendUser`, `FriendRequest`, `FriendProfile`, `FriendsPageData`, `FriendshipRelation` |

## 8. Luồng lấy dữ liệu — gửi và nhận lời mời

1. Tab Tìm bạn: `useSearchFriend(publicId)` → `GET /friends/search` → hiện thẻ người dùng.
2. Bấm Kết bạn → `useSendFriendRequest` → `POST /friends/requests/:publicId` → service chuẩn hoá cặp,
   tạo dòng `PENDING`; trùng `pair_key` → 409.
3. Người nhận mở tab Yêu cầu kết bạn (`useFriends` → `GET /friends`) → bấm Chấp nhận →
   `POST /friends/requests/:id/accept` → `status = ACCEPTED`, `accepted_at = now()`.
4. Hai bên làm mới `friendKeys`; từ giờ nhắn tin được và thấy nhau trong bảng xếp hạng bạn bè.

## 9. Liên quan

[13](13-bang-xep-hang.md) (phạm vi bạn bè), [15](15-tro-chuyen.md) (điều kiện nhắn tin),
[17](17-nhom-lop.md) (xem hồ sơ thành viên).
