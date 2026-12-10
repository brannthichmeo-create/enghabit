import type {
  AuthResponse,
  ChangePasswordInput,
  LoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
  PasswordResetState,
  PublicUser,
  RegisterInput,
  UpdateProfileInput,
} from '@enghabit/shared';
import { isAxiosError } from 'axios';
import { apiClient } from '../../shared/lib/api-client';

/** Tầng gọi API của feature auth. Component không gọi axios trực tiếp. */

export async function login(input: LoginInput): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/login', input);
  return data;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/auth/register', input);
  return data;
}

export async function logout(): Promise<void> {
  await apiClient.post('/auth/logout');
}

export async function getMe(): Promise<PublicUser> {
  const { data } = await apiClient.get<PublicUser>('/auth/me');
  return data;
}

export async function updateMe(input: UpdateProfileInput): Promise<PublicUser> {
  const { data } = await apiClient.patch<PublicUser>('/auth/me', input);
  return data;
}

/** Đổi mật khẩu. Backend thu hồi mọi phiên cũ nên các thiết bị khác sẽ bị đăng xuất. */
export async function changePassword(input: ChangePasswordInput): Promise<void> {
  await apiClient.post('/auth/me/change-password', input);
}

// --- Quên mật khẩu (không cần đăng nhập) ---

/**
 * Tra cứu tài khoản và lấy bước tiếp theo. Cùng một lời gọi vừa TẠO yêu cầu mới (nếu
 * chưa có) vừa TRẢ VỀ trạng thái hiện tại — xem `PasswordResetOutcome` bên shared.
 */
export async function requestPasswordReset(
  input: PasswordResetRequestInput,
): Promise<PasswordResetState> {
  const { data } = await apiClient.post<PasswordResetState>('/auth/password-reset/request', input);
  return data;
}

/** Đặt mật khẩu mới. Chỉ thành công khi quản trị viên đã duyệt yêu cầu. */
export async function confirmPasswordReset(input: PasswordResetConfirmInput): Promise<void> {
  await apiClient.post('/auth/password-reset/confirm', input);
}

/** Đổi ảnh đại diện. `dataUrl` là ảnh ĐÃ thu nhỏ ở client (xem shared/avatar). */
export async function updateAvatar(dataUrl: string): Promise<PublicUser> {
  const { data } = await apiClient.put<PublicUser>('/auth/me/avatar', { dataUrl });
  return data;
}

export async function removeAvatar(): Promise<PublicUser> {
  const { data } = await apiClient.delete<PublicUser>('/auth/me/avatar');
  return data;
}

/**
 * Ảnh bìa trang cá nhân của chính mình. Endpoint cần token nên tải bằng fetch rồi tạo
 * object URL. Chưa đặt ảnh thì server trả 404 — đó là trạng thái bình thường, trả null.
 */
export async function getMyCover(): Promise<Blob | null> {
  try {
    const { data } = await apiClient.get<Blob>('/auth/me/cover', { responseType: 'blob' });
    return data;
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  }
}

/** `dataUrl` là ảnh ĐÃ cắt theo `PROFILE_COVER_ASPECT` ở client (xem shared/avatar). */
export async function updateMyCover(dataUrl: string): Promise<void> {
  await apiClient.put('/auth/me/cover', { dataUrl });
}

export async function removeMyCover(): Promise<void> {
  await apiClient.delete('/auth/me/cover');
}
