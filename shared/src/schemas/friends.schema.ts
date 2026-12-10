import { z } from 'zod';

export const FRIENDSHIP_PUBLIC_ID_LENGTH = 8;
export const friendshipStatusSchema = z.enum(['PENDING', 'ACCEPTED']);
export const friendshipRelationSchema = z.enum(['NONE', 'INCOMING_PENDING', 'OUTGOING_PENDING', 'FRIENDS']);

export const publicIdSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/.test(value), 'Mã bạn bè gồm 8 ký tự hợp lệ');

export const friendSearchSchema = z.object({ publicId: publicIdSchema });
export type FriendSearchInput = z.infer<typeof friendSearchSchema>;

/**
 * Bật/tắt "cho người khác tìm thấy tôi" — hiện trong Gợi ý kết bạn ở tab Tìm bạn của
 * người học khác mà không cần mã. Mặc định tắt.
 */
export const friendDiscoverySchema = z.object({ enabled: z.boolean() }).strict();
export type FriendDiscoveryInput = z.infer<typeof friendDiscoverySchema>;

/** Số người tối đa trong Gợi ý kết bạn mỗi lần tải. */
export const FRIEND_SUGGESTION_LIMIT = 20;
export type FriendshipStatus = z.infer<typeof friendshipStatusSchema>;
export type FriendshipRelation = z.infer<typeof friendshipRelationSchema>;

export interface FriendUser {
  userId: number;
  publicId: string;
  name: string;
  level: number;
  currentStreak: number;
  avatarDataUrl: string | null;
  avatarFrameUrl: string | null;
  lastActiveAt: string | null;
}

export interface FriendRequest {
  id: number;
  user: FriendUser;
  createdAt: string;
}

export interface FriendProfile extends FriendUser {
  createdAt: string;
  longestStreak: number;
  xp: number;
  xpToNextLevel: number;
  progressPercent: number;
  monthlyActivities: number;
  relation: FriendshipRelation;
  friendshipId: number | null;
  /**
   * Ảnh bìa trang cá nhân — đường dẫn DƯỚI GỐC API, mang `?v=<updatedAt>`; null nếu chưa
   * đặt. Endpoint cần token nên FE tải bằng `useAuthedImageSrc`, không gắn thẳng vào `<img>`.
   */
  coverUrl: string | null;
}

export interface FriendsPageData {
  friends: FriendUser[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

/** Tab Tìm bạn: công tắc của chính mình + những người đã bật công tắc đó. */
export interface FriendDiscoveryData {
  /** Người xem có đang cho người khác tìm thấy mình không. */
  enabled: boolean;
  /**
   * Người học khác đã bật, chưa có quan hệ gì với người xem (chưa là bạn, chưa có lời
   * mời theo chiều nào). Hoạt động gần nhất lên trước, tối đa `FRIEND_SUGGESTION_LIMIT`.
   */
  suggestions: FriendUser[];
}
