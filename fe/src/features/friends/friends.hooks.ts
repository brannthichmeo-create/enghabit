import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import type { FriendDiscoveryData, FriendsPageData } from '@enghabit/shared';
import * as api from './friends.api';

// `discovery` nằm dưới `all`: gửi/nhận/huỷ lời mời làm mới `all` là danh sách gợi ý
// cũng tự loại người vừa có quan hệ.
export const friendKeys = { all: ['friends'] as const, data: (search = '') => ['friends', search] as const, discovery: ['friends', 'discovery'] as const, profile: (publicId: string) => ['friend-profile', publicId] as const };

export function useFriendDiscovery(enabled = true): UseQueryResult<FriendDiscoveryData> {
  return useQuery({ queryKey: friendKeys.discovery, queryFn: api.getDiscovery, enabled });
}
/** Đổi công tắc ngay trong cache để Switch không giật về trạng thái cũ chờ request. */
export function useSetFriendDiscovery() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.setDiscovery,
    onMutate: async (enabled: boolean) => {
      await queryClient.cancelQueries({ queryKey: friendKeys.discovery });
      const previous = queryClient.getQueryData<FriendDiscoveryData>(friendKeys.discovery);
      if (previous) queryClient.setQueryData<FriendDiscoveryData>(friendKeys.discovery, { ...previous, enabled });
      return { previous };
    },
    onError: (_error, _enabled, context) => {
      if (context?.previous) queryClient.setQueryData(friendKeys.discovery, context.previous);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: friendKeys.discovery }),
  });
}

export function useFriends(search = ''): UseQueryResult<FriendsPageData> {
  return useQuery({ queryKey: friendKeys.data(search), queryFn: () => api.getFriends(search) });
}
export function useFriendProfile(publicId: string) {
  return useQuery({ queryKey: friendKeys.profile(publicId), queryFn: () => api.getFriendProfile(publicId), enabled: Boolean(publicId) });
}
function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: friendKeys.all });
  void queryClient.invalidateQueries({ queryKey: ['friend-profile'] });
}
export function useSendFriendRequest() { const queryClient = useQueryClient(); return useMutation({ mutationFn: api.sendFriendRequest, onSuccess: () => invalidate(queryClient) }); }
export function useAcceptFriendRequest() { const queryClient = useQueryClient(); return useMutation({ mutationFn: api.acceptFriendRequest, onSuccess: () => invalidate(queryClient) }); }
export function useRemoveFriendRequest() { const queryClient = useQueryClient(); return useMutation({ mutationFn: api.removeFriendRequest, onSuccess: () => invalidate(queryClient) }); }
export function useRemoveFriend() { const queryClient = useQueryClient(); return useMutation({ mutationFn: api.removeFriend, onSuccess: () => invalidate(queryClient) }); }
export function useSearchFriend() { return useMutation({ mutationFn: api.searchFriend }); }
