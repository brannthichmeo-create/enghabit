# 1. Tài khoản và xác thực

> **Màn hình:** `/login`, `/register`, `/forgot-password` · **Module BE:** `auth` ·
> **Cờ tính năng:** không có (tắt được là tự khoá cửa) · **Ai dùng:** khách, cả hai vai trò ·
> **Đặc tả sâu:** `docs/logic-nghiep-vu/auth.md`, `docs/luong-quen-mat-khau.md`

## 1. Mục đích

Tạo tài khoản, đăng nhập, giữ phiên đăng nhập an toàn và cấp lại mật khẩu khi quên. Mọi module
khác dựa vào `req.user = {id, role, timezone}` do module này đặt vào access token.

## 2. Nghiệp vụ và logic

### 2.1 Đăng ký

1. Kiểm bằng `registerSchema`: tên 2–100 ký tự, tên tài khoản (`username`) theo `usernameSchema`,
   email hợp lệ (tự chuyển chữ thường), mật khẩu 8–72 ký tự có cả chữ và số.
2. Trùng email hoặc tên tài khoản → 409, báo đúng trường bị trùng. Hai người đăng ký cùng lúc thì
   ràng buộc unique của DB chặn, lỗi P2002 cũng đổi thành 409.
3. Tạo `users` (mật khẩu băm bcrypt) và **cùng lúc** tạo sẵn `user_streaks`,
   `notification_settings`, một mốc nhắc học 20:00 cả 7 ngày — module khác khỏi phải kiểm null.
4. Múi giờ mặc định `Asia/Ho_Chi_Minh`. Cấp phiên rồi vào thẳng `/`.

### 2.2 Đăng nhập

1. `identifier` là **email hoặc tên tài khoản**. So khớp **chính xác**: tên tài khoản phân biệt hoa
   thường và khoảng trắng; kết quả DB được kiểm lại trong JS vì collation của MySQL không phân biệt
   hoa thường và bỏ qua khoảng trắng cuối.
2. Mọi lần đăng nhập, **kể cả thất bại**, ghi một dòng `login_events` (`NO_ACCOUNT`,
   `WRONG_PASSWORD`, `LOCKED` hoặc thành công) kèm IP và user-agent.
3. Không có tài khoản và sai mật khẩu trả **cùng một thông báo 401** để không lộ tài khoản nào tồn
   tại. Tài khoản bị khoá trả 403 kèm lý do.
4. Thành công: cập nhật `users.last_login_at`, cấp phiên. FE đưa `ADMIN` vào `/admin`, `USER` vào `/`.

### 2.3 Phiên đăng nhập

| Thành phần | Cách làm |
| --- | --- |
| Access token | JWT chứa `{sub, role, timezone}`, hạn 15 phút, gửi qua header `Authorization: Bearer` |
| Refresh token | 48 byte ngẫu nhiên, DB chỉ lưu **SHA-256**, hạn 30 ngày, nằm trong cookie `httpOnly` (JavaScript không đọc được) |
| Làm mới | `POST /auth/refresh` **xoay vòng**: thu hồi token cũ, cấp token mới, kiểm lại `status` — tài khoản vừa bị khoá bị chặn ngay |
| Đăng xuất | Thu hồi refresh token hiện tại |
| FE | `localStorage` chỉ giữ access token và thông tin người dùng (`enghabit-auth`). Gặp 401 thì `apiClient` gom mọi request lỗi vào **một** lần refresh rồi thử lại; refresh hỏng thì xoá phiên và về `/login` |

### 2.4 Quên mật khẩu — quản trị viên duyệt

Hệ thống không gửi email, nên luồng đi qua quản trị viên. **Mật khẩu mới do chính người dùng đặt**;
quản trị viên chỉ duyệt, không bao giờ biết mật khẩu.

```mermaid
stateDiagram-v2
    [*] --> PENDING: Người dùng gửi yêu cầu
    PENDING --> APPROVED: Quản trị viên duyệt
    PENDING --> REJECTED: Quản trị viên từ chối (bắt buộc lý do)
    APPROVED --> DaDung: Người dùng đặt mật khẩu mới (trong 7 ngày)
    APPROVED --> HetHan: Quá 7 ngày
    REJECTED --> [*]: Người dùng gửi lại = yêu cầu MỚI
    DaDung --> [*]
    HetHan --> [*]
```

- Mỗi tài khoản chỉ có **một** yêu cầu đang chờ (cột `pending_user_id` unique).
- Gửi yêu cầu → mọi quản trị viên nhận thông báo `PASSWORD_RESET_REQUEST`.
- Duyệt/từ chối dùng `updateMany ... where status = PENDING`: hai quản trị viên bấm cùng lúc thì một
  người nhận 409. Mỗi lần xử lý ghi nhật ký thao tác.
- Đặt mật khẩu mới: đổi hash, đánh dấu `used_at`, **thu hồi mọi refresh token** — mọi thiết bị khác
  bị đăng xuất.
- Màn `/forgot-password` tự đổi theo trạng thái: chờ duyệt → đã duyệt (hiện form đặt mật khẩu) → bị
  từ chối (hiện lý do và nút gửi lại).

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `users` | Tài khoản: `email`, `username` (đều unique), `name`, `password_hash`, `role`, `status` (ACTIVE/LOCKED), `timezone`, `public_id`, `last_login_at` |
| `refresh_tokens` | Hash của refresh token, hạn, thời điểm thu hồi |
| `login_events` | Nhật ký đăng nhập — nguồn sự thật của mọi số liệu lượt truy cập |
| `password_reset_requests` | Yêu cầu cấp lại mật khẩu và trạng thái |
| `user_streaks`, `notification_settings`, `reminders` | Tạo sẵn lúc đăng ký |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `POST /auth/register` | Đăng ký |
| `POST /auth/login` | Đăng nhập |
| `POST /auth/refresh` | Làm mới access token (đọc cookie) |
| `POST /auth/logout` | Đăng xuất |
| `POST /auth/password-reset/request` | Gửi yêu cầu / hỏi trạng thái yêu cầu |
| `POST /auth/password-reset/confirm` | Đặt mật khẩu mới sau khi được duyệt |

Các endpoint hồ sơ `/auth/me*` xem ở [02-trang-ca-nhan-giao-dien.md](02-trang-ca-nhan-giao-dien.md).
Endpoint duyệt yêu cầu của quản trị viên xem ở [21-quan-tri-he-thong.md](21-quan-tri-he-thong.md).

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/auth/auth.routes.ts` | Khai báo endpoint `/auth/*`, gắn validate Zod; nhánh `/me*` gắn `requireAuth` |
| `be/src/modules/auth/auth.controller.ts` | Đọc request, gọi service, đặt/xoá cookie refresh token (`httpOnly`, `SameSite=Lax`, `Secure` theo kết nối thật) |
| `be/src/modules/auth/auth.service.ts` | Đăng ký, đăng nhập (`findByIdentifier` + kiểm lại chính xác), ghi `login_events`, cấp phiên, `toPublicUser` (đổi bản ghi DB thành DTO trả về FE) |
| `be/src/modules/auth/token.service.ts` | Ký/kiểm JWT, sinh – băm – xoay vòng – thu hồi refresh token |
| `be/src/modules/auth/password-reset.service.ts` | Toàn bộ luồng quên mật khẩu: tạo yêu cầu, báo quản trị viên, duyệt/từ chối (dùng chung cho màn quản trị), đặt mật khẩu mới |
| `be/src/common/middlewares/auth-guard.ts` | `requireAuth` kiểm access token cho mọi module khác |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/auth/components/LoginPage.tsx` | Form đăng nhập (email hoặc tên tài khoản + mật khẩu) |
| `fe/src/features/auth/components/RegisterPage.tsx` | Form đăng ký, kiểm bằng `registerSchema` trước khi gửi |
| `fe/src/features/auth/components/ForgotPasswordPage.tsx` | Màn quên mật khẩu nhiều bước theo trạng thái yêu cầu |
| `fe/src/features/auth/components/AuthLayout.tsx` | Khung chung ba màn: panel minh hoạ luôn sáng + vùng form |
| `fe/src/features/auth/components/AuthField.tsx` | Ô nhập có nhãn và báo lỗi dùng trong ba form |
| `fe/src/features/auth/auth.api.ts` | Hàm gọi `/auth/*` (cả các hàm hồ sơ dùng ở trang cá nhân) |
| `fe/src/features/auth/auth.hooks.ts` | `useLogin`, `useRegister` (thành công → lưu phiên, điều hướng), `usePasswordResetRequest`, `usePasswordResetConfirm`, `useLogout` (gọi `/auth/logout`, xoá phiên, về `/login`) |
| `fe/src/features/auth/auth.store.ts` | Store Zustand `useAuthStore` lưu `user` + `accessToken` vào localStorage; hàm `refresh()` gọi axios trực tiếp để tránh phụ thuộc vòng với `apiClient`; `useCurrentUser` |
| `fe/src/shared/lib/api-client.ts` | Gắn token vào mọi request, tự refresh khi 401 |
| `fe/src/routes/AppRoutes.tsx` | `RequireAuth` (chưa có token → `/login`), `PublicOnly` (đã đăng nhập → `/` hoặc `/admin`) |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/auth.schema.ts` | `passwordSchema`, `usernameSchema`, `registerSchema`, `loginSchema`, `refreshTokenSchema`; kiểu `PublicUser`, `AuthResponse` (schema hồ sơ cũng nằm ở đây, xem tệp 02) |
| `shared/src/schemas/password-reset.schema.ts` | `passwordResetRequestSchema`, `passwordResetConfirmSchema`, `rejectResetRequestSchema`, `resetRequestQuerySchema`; kiểu `PasswordResetState`, `ResetRequestRow` |

## 8. Luồng lấy dữ liệu

### 8.1 Đăng nhập

1. `LoginPage` gọi `useLogin().mutate({identifier, password})`.
2. `auth.api.login` → `POST /api/v1/auth/login`.
3. `auth.controller.login` → `auth.service.login`: tra `users`, so bcrypt, ghi `login_events`.
4. `token.service` ký access token, sinh refresh token, lưu hash vào `refresh_tokens`.
5. Controller đặt cookie `refreshToken`, trả `{user, accessToken}`.
6. Hook gọi `setSession` (lưu vào store + localStorage) và điều hướng theo vai trò.

### 8.2 Token hết hạn giữa chừng

1. Một request bất kỳ trả 401 → interceptor của `apiClient` gọi `useAuthStore.refresh()`.
2. `POST /auth/refresh` kèm cookie → BE thu hồi token cũ, cấp cặp mới.
3. Interceptor gắn token mới, gửi lại request ban đầu. Mọi request 401 cùng lúc chờ chung một lần refresh.

## 9. Liên quan

- Mỗi đăng nhập là dữ liệu cho màn **Lượt truy cập** của quản trị viên (`login_events`).
- Khoá tài khoản ở màn quản trị thu hồi refresh token và cắt socket chat → [21](21-quan-tri-he-thong.md).
- `timezone` trong token quyết định "hôm nay" của mọi tính năng học tập → [05](05-nhat-ky-hoat-dong-chuoi-ngay.md).
