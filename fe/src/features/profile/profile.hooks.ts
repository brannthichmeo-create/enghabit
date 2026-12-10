import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import type { ChangePasswordInput, PublicUser, UpdateProfileInput } from '@enghabit/shared';
import * as authApi from '../auth/auth.api';
import { useAuthStore, useCurrentUser } from '../auth/auth.store';

/**
 * Thao tác trên tài khoản của chính mình.
 *
 * Đặt ở feature riêng thay vì trong auth, vì auth lo việc đăng nhập/đăng xuất
 * còn đây là quản lý hồ sơ — hai mối quan tâm khác nhau.
 */

export function useUpdateProfile(): UseMutationResult<PublicUser, Error, UpdateProfileInput> {
  const setUser = useAuthStore((s) => s.setUser);

  return useMutation({
    mutationFn: authApi.updateMe,
    // Cập nhật ngay store để tên hiển thị ở sidebar đổi theo, không phải tải lại trang
    onSuccess: (user) => setUser(user),
  });
}

export function useChangePassword(): UseMutationResult<void, Error, ChangePasswordInput> {
  return useMutation({ mutationFn: authApi.changePassword });
}

/**
 * Đổi ảnh đại diện.
 *
 * Ghi thẳng user mới vào store: ảnh hiện ở sidebar và thanh trên cùng, không cập nhật
 * store thì người dùng đổi ảnh xong vẫn thấy chữ cái đầu như cũ cho tới khi tải lại trang.
 */
export function useUpdateAvatar(): UseMutationResult<PublicUser, Error, string> {
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.updateAvatar,
    onSuccess: (user) => {
      setUser(user);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['community'] }),
        queryClient.invalidateQueries({ queryKey: ['leaderboard'] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]);
    },
  });
}

export function useRemoveAvatar(): UseMutationResult<PublicUser, Error, void> {
  const setUser = useAuthStore((s) => s.setUser);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.removeAvatar,
    onSuccess: (user) => {
      setUser(user);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['community'] }),
        queryClient.invalidateQueries({ queryKey: ['leaderboard'] }),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
      ]);
    },
  });
}

// --- Ảnh bìa trang cá nhân ---
//
// Ảnh bìa KHÔNG nằm trong `PublicUser` (khác avatar): nặng gấp vài lần mà chỉ hiện ở trang
// cá nhân. Khoá cache mang id người dùng để đổi tài khoản trên cùng tab không hiện ảnh
// của người trước.

const coverKey = (userId: number | undefined) => ['profile-cover', userId] as const;

export interface MyCover {
  /** Object URL để gắn vào `<img>`, null khi chưa có ảnh hoặc đang tải. */
  src: string | null;
  hasCover: boolean;
  isLoading: boolean;
}

export function useMyCover(): MyCover {
  const user = useCurrentUser();
  const query = useQuery({
    queryKey: coverKey(user?.id),
    queryFn: authApi.getMyCover,
    enabled: Boolean(user),
    staleTime: Infinity,
  });

  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!query.data) {
      setSrc(null);
      return;
    }
    const objectUrl = URL.createObjectURL(query.data);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [query.data]);

  return { src, hasCover: Boolean(query.data), isLoading: query.isLoading };
}

export function useUpdateCover(): UseMutationResult<void, Error, string> {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.updateMyCover,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: coverKey(user?.id) }),
  });
}

export function useRemoveCover(): UseMutationResult<void, Error, void> {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.removeMyCover,
    // Gỡ xong là biết chắc không còn ảnh — đặt thẳng null, khỏi gọi lại để nhận 404.
    onSuccess: () => queryClient.setQueryData(coverKey(user?.id), null),
  });
}
