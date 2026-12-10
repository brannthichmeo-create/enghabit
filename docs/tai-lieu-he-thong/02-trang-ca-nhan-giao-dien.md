# 2. Trang cá nhân và giao diện

> **Màn hình:** `/profile` (các mục `?tab=info|security|appearance|reminders`)
> · **Module BE:** `auth` (nhánh `/auth/me*`) ·
> **Cờ tính năng:** không có · **Ai dùng:** cả hai vai trò (mục Nhắc nhở chỉ người học)

## 1. Mục đích

Cho mỗi người xem và sửa thông tin của mình (tên, tên tài khoản, ảnh đại diện, ảnh bìa, mật khẩu),
chọn giao diện của ứng dụng, và — với người học — đặt lịch nhắc học.

## 2. Nghiệp vụ và logic

### 2.1 Bố cục trang

Trang cá nhân bố cục kiểu Zalo: **ảnh bìa tỉ lệ 3:1**, ảnh đại diện đè lên mép dưới. Bên dưới là
thanh mục, mỗi mục nằm trên URL (`?tab=`) để quay lại được đúng chỗ:

| Mục | Nội dung |
| --- | --- |
| Tổng quan | Người học: khối học tập (cấp độ, chuỗi, linh vật đang dùng). Quản trị viên: lối tắt vào các màn quản trị |
| Thông tin cá nhân | Họ tên, tên tài khoản (chỉ người học sửa), email (chỉ xem). Không hiện múi giờ |
| Bảo mật | Đổi mật khẩu |
| Giao diện | Chọn Neo Brutal hoặc Chibi Pastel, bấm là áp dụng |
| Nhắc nhở (chỉ người học) | Công tắc tổng, cảnh báo chuỗi, các mốc giờ nhắc — xem [18](18-thong-bao-nhac-nho.md) |

Quản trị viên vào trang này **không gọi API của người học** (cấp độ, chuỗi): gọi rồi bỏ đi chỉ
tốn request.

### 2.2 Quy tắc

| Việc | Quy tắc |
| --- | --- |
| Tên tài khoản | Người học tự đổi ở mục Thông tin cá nhân (`PATCH /auth/me`, trường `username`), cùng luật `usernameSchema` lúc đăng ký (hạ chữ thường, 3–30 ký tự, chữ không dấu, số, `. _ -`). Tên mới dùng đăng nhập được ngay, tên cũ thôi dùng được. Trùng tên người khác → 409. **Quản trị viên không đổi được** — kể cả tên của chính mình: ô nhập khoá ở FE, BE trả 403; gửi lại đúng tên đang dùng thì không tính là đổi. Không có màn nào cho quản trị viên đổi tên tài khoản của người khác. Các `@tên` đã viết trong bài nhóm là chữ thường, không tự đổi theo |
| Sửa hồ sơ | Màn hình chỉ sửa họ tên và tên tài khoản. `PATCH /auth/me` vẫn nhận `timezone` nhưng không còn chỗ nào trên giao diện gửi trường này. Đổi múi giờ ảnh hưởng mọi phép tính "hôm nay" **từ lần ghi kế tiếp**; các dòng hoạt động cũ giữ nguyên `local_date` |
| Ảnh đại diện | Người dùng tự cắt ảnh trên máy, FE thu về 256 px. BE kiểm lại (`parseImageDataUrl`): chỉ JPEG/PNG/WebP, tối đa 200 KB. Lưu blob ở bảng riêng `user_avatars` để truy vấn danh sách không kéo theo ảnh |
| Ảnh bìa | Cắt khung 3:1, rộng 1500 px, tối đa 500 KB. Lưu ở bảng riêng `user_covers` và **không** nhúng vào `/auth/me` như avatar; tải qua endpoint có token (`/auth/me/cover`; ảnh bìa người khác qua `/friends/users/:publicId/cover`, cùng điều kiện xem với hồ sơ) |
| Đổi mật khẩu | Phải nhập đúng mật khẩu hiện tại. Đổi xong **thu hồi mọi refresh token** |
| Giao diện | Hai theme (Neo Brutal mặc định, Chibi Pastel) × sáng/tối (chọn ở nút trên thanh trên cùng). Lưu ở **localStorage** (`enghabit-skin`, `enghabit-theme`), không lưu DB. Theme cũ đã lưu (Quán cà phê, Bento, Glass, Chibi Dark, Cổ điển) tự về Neo Brutal |
| Ảnh thu nhỏ theme | Đặt thuộc tính theme lên một phần tử con — vẽ đúng theme đó mà không đụng theme đang dùng |

Component **không rẽ nhánh theo tên theme**: mọi khác biệt (màu, font, bo góc, bóng) là token CSS
trong `fe/src/index.css`, chọn bằng `data-theme`/`data-palette`/`data-skin` trên `<html>`.

## 3. Dữ liệu

| Bảng / nơi lưu | Tác dụng |
| --- | --- |
| `users` | `name`, `timezone`, `password_hash` |
| `user_avatars` | Ảnh đại diện (blob, 1-1 với người dùng) |
| `user_covers` | Ảnh bìa (blob, 1-1) |
| `refresh_tokens` | Bị thu hồi hết khi đổi mật khẩu |
| localStorage trình duyệt | Theme và chế độ sáng/tối |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /auth/me` | Thông tin người đang đăng nhập (kèm avatar dạng data URL) |
| `PATCH /auth/me` | Sửa họ tên, tên tài khoản (chỉ người học), múi giờ (giao diện không dùng) |
| `PUT /auth/me/avatar`, `DELETE /auth/me/avatar` | Đặt / gỡ ảnh đại diện |
| `GET /auth/me/cover`, `PUT /auth/me/cover`, `DELETE /auth/me/cover` | Tải / đặt / gỡ ảnh bìa |
| `POST /auth/me/change-password` | Đổi mật khẩu |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/auth/auth.routes.ts` | Nhánh `/me*` có `requireAuth` |
| `be/src/modules/auth/auth.controller.ts` | `getMe`, `updateMe`, `updateAvatar`, `removeAvatar`, `getCover`, `updateCover`, `removeCover`, `changePassword` |
| `be/src/modules/auth/auth.service.ts` | `getProfile`, `updateProfile`, `setAvatar`, `removeAvatar`, `changePassword` (thu hồi token) |
| `be/src/modules/auth/avatar-data.ts` | `avatarToDataUrl` — đổi blob ảnh đại diện thành data URL để gắn vào DTO |
| `be/src/modules/auth/profile-cover.ts` | Logic ảnh bìa dùng chung cho `/auth/me/cover` và hồ sơ bạn bè: lưu, gỡ, đọc, gửi blob (bọc `Buffer.from` vì Prisma trả `Uint8Array`) |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/profile/components/ProfilePage.tsx` | Trang cá nhân: ảnh bìa + avatar, thanh mục theo `?tab=`, các form Thông tin, Bảo mật, Giao diện; chèn `ReminderSettings` cho người học, `EquippedMascot` ở mục Tổng quan |
| `fe/src/features/profile/components/AvatarPicker.tsx` | Chọn ảnh, cắt thủ công, thu nhỏ trên máy rồi gửi data URL |
| `fe/src/features/profile/components/ProfileCover.tsx` | `ProfileCoverBanner` (vẽ ảnh bìa, tải bằng token) và `ProfileCoverControls` (đổi / gỡ ảnh bìa) |
| `fe/src/features/profile/components/ThemePicker.tsx` | Chọn một trong hai theme (`ThemeThumbnail` vẽ ảnh thu nhỏ), bấm là áp dụng |
| `fe/src/features/profile/profile.hooks.ts` | `useUpdateProfile`, `useChangePassword`, `useUpdateAvatar`, `useRemoveAvatar` (thành công thì cập nhật `user` trong `useAuthStore`), `useMyCover`, `useUpdateCover`, `useRemoveCover` |
| `fe/src/features/auth/auth.api.ts` | Các hàm `getMe`, `updateMe`, `changePassword`, `updateAvatar`, `removeAvatar`, `getMyCover`, `updateMyCover`, `removeMyCover` |
| `fe/src/shared/theme/ThemeProvider.tsx` | Đọc/ghi theme trong localStorage, đặt ba thuộc tính theme lên `<html>` |
| `fe/src/shared/theme/themes.ts` | Danh sách `THEMES` (tên, palette, skin) |
| `fe/src/shared/components/ThemeToggle.tsx`, `LanguageSwitcher.tsx` | Nút sáng/tối và đổi ngôn ngữ Việt/Anh trên thanh trên cùng |
| `fe/src/shared/components/Sidebar.tsx` (`Avatar`) | Vẽ ảnh đại diện + khung viền ở mọi nơi trong app |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/auth.schema.ts` | `updateProfileSchema`, `changePasswordSchema`, `updateAvatarSchema`, `updateProfileCoverSchema` |
| `shared/src/avatar/avatar.ts` | Hằng số và hàm kiểm ảnh: `AVATAR_DIMENSION` 256, `AVATAR_MAX_BYTES` 200 KB, `PROFILE_COVER_ASPECT` 3, `PROFILE_COVER_WIDTH` 1500, `PROFILE_COVER_MAX_BYTES` 500 KB, `parseImageDataUrl`, `parseProfileCoverDataUrl` — FE dùng để thu nhỏ đúng cỡ, BE dùng để kiểm lại |

## 8. Luồng lấy dữ liệu

### 8.1 Đổi ảnh đại diện

1. `AvatarPicker` đọc tệp, người dùng cắt, canvas thu về 256 px → data URL.
2. `useUpdateAvatar` → `auth.api.updateAvatar` → `PUT /auth/me/avatar`.
3. `auth.service.setAvatar` kiểm bằng `parseImageDataUrl`, upsert `user_avatars`, trả `PublicUser` mới.
4. Hook gọi `setUser` → mọi `Avatar` trong app (sidebar, thanh trên cùng) vẽ lại ngay.

### 8.2 Hiện ảnh bìa

1. `ProfileCoverBanner` gọi `useMyCover` → `GET /auth/me/cover` với `responseType: blob`.
2. `profile-cover.sendProfileCover` đọc `user_covers`, gửi blob với đúng `Content-Type`.
3. FE đổi Blob thành object URL để gắn vào `<img>` (thẻ `<img>` không tự gửi được token).

## 9. Liên quan

- Múi giờ quyết định "hôm nay" của mọi tính năng học → [05](05-nhat-ky-hoat-dong-chuoi-ngay.md).
- Khung viền ảnh đại diện mua ở Cửa hàng → [12](12-cua-hang-vi-kho.md).
- Ảnh bìa người khác xem qua hồ sơ Bạn bè → [14](14-ban-be.md).
