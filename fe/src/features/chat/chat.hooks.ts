import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  type InfiniteData,
  type QueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import { create } from 'zustand';
import {
  CHAT_TYPING_TIMEOUT_MS,
  type ChatBackground,
  type ChatConversationSummary,
  type ChatMessage,
  type ChatMessagePage,
  type ChatReaction,
  type ChatReactionKey,
  type ChatSharedFile,
  type ChatSharedFileKind,
  type ChatThreadInfo,
} from '@enghabit/shared';
import * as api from './chat.api';

/**
 * Mọi chỗ hiện tin nhắn — trang /chat, số trên sidebar — đọc CHUNG các khoá cache này.
 * Sự kiện socket sửa thẳng vào cache (`applyIncomingMessage`, `applyRead`), không giữ
 * state riêng rồi đồng bộ — nên hộp thư, khung chat và huy hiệu không thể lệch nhau.
 */
export const chatKeys = {
  all: ['chat'] as const,
  conversations: ['chat', 'conversations'] as const,
  thread: (peerId: number) => ['chat', 'thread', peerId] as const,
  messages: (peerId: number) => ['chat', 'messages', peerId] as const,
  /** Tiền tố chung của hai tab Ảnh/Tệp — làm mới theo khoá này là làm mới cả hai tab. */
  files: (peerId: number) => ['chat', 'files', peerId] as const,
  filesOfKind: (peerId: number, kind: ChatSharedFileKind) =>
    ['chat', 'files', peerId, kind] as const,
};

type MessagesData = InfiniteData<ChatMessagePage, number | undefined>;

export function useConversations(enabled = true): UseQueryResult<ChatConversationSummary[]> {
  return useQuery({ queryKey: chatKeys.conversations, queryFn: api.getConversations, enabled });
}

/** Số cuộc có tin chưa đọc — huy hiệu trên sidebar, như Messenger đếm cuộc chứ không đếm tin. */
export function unreadConversationCount(
  conversations: ChatConversationSummary[] | undefined,
): number {
  return conversations?.filter((item) => item.unreadCount > 0).length ?? 0;
}

export function useChatThread(peerId: number): UseQueryResult<ChatThreadInfo> {
  return useQuery({
    queryKey: chatKeys.thread(peerId),
    queryFn: () => api.getThread(peerId),
    enabled: peerId > 0,
  });
}

/**
 * Tin của một cuộc, tải ngược về quá khứ. `pages[0]` là trang MỚI NHẤT; tin mới đến được
 * nối vào cuối `pages[0]`, còn tải thêm tin cũ là thêm trang vào cuối mảng `pages`.
 */
export function useChatMessages(peerId: number) {
  return useInfiniteQuery({
    queryKey: chatKeys.messages(peerId),
    queryFn: ({ pageParam }) => api.getMessages(peerId, pageParam),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
    enabled: peerId > 0,
    // Tin mới đến qua socket; tải lại cả cuộc mỗi lần quay lại tab là thừa.
    staleTime: Infinity,
  });
}

/** Tin trong cache, xếp cũ → mới. */
export function flattenMessages(
  data: InfiniteData<ChatMessagePage, unknown> | undefined,
): ChatMessage[] {
  if (!data) return [];
  return [...data.pages].reverse().flatMap((page) => page.messages);
}

export function useSendMessage(peerId: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: (input: { body: string; attachments: { fileName: string; dataUrl: string }[] }) =>
      api.sendMessage(peerId, input),
    onSuccess: (messages) => {
      for (const message of messages) applyIncomingMessage(queryClient, peerId, message);
    },
  });
}

/** Một tab (Ảnh hoặc Tệp) của mục "Ảnh và tệp" — chỉ tải khi tab đó đang mở. */
export function useSharedFiles(
  peerId: number,
  kind: ChatSharedFileKind,
  enabled: boolean,
): UseQueryResult<ChatSharedFile[]> {
  return useQuery({
    queryKey: chatKeys.filesOfKind(peerId, kind),
    queryFn: () => api.getSharedFiles(peerId, kind),
    enabled,
  });
}

/** Đổi nền: vẽ ngay (lạc quan), hỏng thì trả về nền cũ. Sự kiện socket đồng bộ các tab còn lại. */
export function useSetBackground(peerId: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: (background: ChatBackground) => api.setBackground(peerId, background),
    onMutate: (background) => {
      const previous = queryClient.getQueryData<ChatThreadInfo>(
        chatKeys.thread(peerId),
      )?.background;
      applyBackground(queryClient, peerId, background);
      return { previous };
    },
    onError: (_error, _background, context) => {
      if (context?.previous) applyBackground(queryClient, peerId, context.previous);
    },
  });
}

export function useClearConversation(peerId: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: () => api.clearConversation(peerId),
    onSuccess: () => applyCleared(queryClient, peerId),
  });
}

export function applyBackground(
  queryClient: QueryClient,
  peerId: number,
  background: ChatBackground,
): void {
  queryClient.setQueryData<ChatThreadInfo>(chatKeys.thread(peerId), (info) =>
    info ? { ...info, background } : info,
  );
}

/** Cuộc vừa bị xoá phía mình: rời hộp thư, khung chat và mục tệp trống lại. */
export function applyCleared(queryClient: QueryClient, peerId: number): void {
  queryClient.setQueryData<ChatConversationSummary[]>(chatKeys.conversations, (list) =>
    list?.filter((item) => item.peer.userId !== peerId),
  );
  queryClient.setQueryData<MessagesData>(chatKeys.messages(peerId), (data) =>
    data ? { pages: [{ messages: [], hasMore: false }], pageParams: [undefined] } : data,
  );
  // Theo TIỀN TỐ: xoá trắng cả hai tab Ảnh và Tệp.
  queryClient.setQueriesData<ChatSharedFile[]>({ queryKey: chatKeys.files(peerId) }, (files) =>
    files ? [] : files,
  );
}

/**
 * Thả / đổi / gỡ cảm xúc. Vẽ ngay (lạc quan), máy chủ trả về danh sách chuẩn thì ghi đè;
 * hỏng thì trả lại danh sách cũ.
 */
export function useReact(peerId: number, me: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: ({
      messageId,
      reaction,
    }: {
      messageId: number;
      reaction: ChatReactionKey | null;
    }) => api.setReaction(messageId, reaction),
    onMutate: ({ messageId, reaction }) => {
      const previous = findMessage(queryClient, peerId, messageId)?.reactions;
      const others = (previous ?? []).filter((item) => item.userId !== me);
      applyReaction(
        queryClient,
        peerId,
        messageId,
        reaction ? [...others, { userId: me, reaction }] : others,
      );
      return { previous };
    },
    onSuccess: (reactions, { messageId }) =>
      applyReaction(queryClient, peerId, messageId, reactions),
    onError: (_error, { messageId }, context) => {
      if (context?.previous) applyReaction(queryClient, peerId, messageId, context.previous);
    },
  });
}

export function useUnsendMessage(peerId: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: (messageId: number) => api.unsendMessage(messageId),
    onSuccess: (_data, messageId) => applyUnsent(queryClient, peerId, messageId),
  });
}

export function useHideMessage(peerId: number, queryClient: QueryClient) {
  return useMutation({
    mutationFn: (messageId: number) => api.hideMessage(messageId),
    onSuccess: (_data, messageId) => applyHidden(queryClient, peerId, messageId),
  });
}

function findMessage(
  queryClient: QueryClient,
  peerId: number,
  messageId: number,
): ChatMessage | undefined {
  const data = queryClient.getQueryData<MessagesData>(chatKeys.messages(peerId));
  for (const page of data?.pages ?? []) {
    const found = page.messages.find((item) => item.id === messageId);
    if (found) return found;
  }
  return undefined;
}

/** Sửa MỘT tin trong cache khung chat, và tin cuối ở hộp thư nếu đúng là tin đó. */
function patchMessage(
  queryClient: QueryClient,
  peerId: number,
  messageId: number,
  patch: (message: ChatMessage) => ChatMessage,
): void {
  queryClient.setQueryData<MessagesData>(chatKeys.messages(peerId), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            messages: page.messages.map((item) => (item.id === messageId ? patch(item) : item)),
          })),
        }
      : data,
  );
  queryClient.setQueryData<ChatConversationSummary[]>(chatKeys.conversations, (list) =>
    list?.map((item) =>
      item.peer.userId === peerId && item.lastMessage?.id === messageId
        ? { ...item, lastMessage: patch(item.lastMessage) }
        : item,
    ),
  );
}

export function applyReaction(
  queryClient: QueryClient,
  peerId: number,
  messageId: number,
  reactions: ChatReaction[],
): void {
  patchMessage(queryClient, peerId, messageId, (message) => ({ ...message, reactions }));
}

/** Tin bị thu hồi: còn chỗ trống, mất nội dung, tệp và cảm xúc — như máy chủ đã xoá. */
export function applyUnsent(queryClient: QueryClient, peerId: number, messageId: number): void {
  patchMessage(queryClient, peerId, messageId, (message) => ({
    ...message,
    body: '',
    attachments: [],
    reactions: [],
    unsent: true,
  }));
  void queryClient.invalidateQueries({ queryKey: chatKeys.files(peerId) });
}

/** Tin bị gỡ ở phía mình: biến khỏi khung chat; là tin cuối thì hộp thư tải lại tin cuối mới. */
export function applyHidden(queryClient: QueryClient, peerId: number, messageId: number): void {
  queryClient.setQueryData<MessagesData>(chatKeys.messages(peerId), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            messages: page.messages.filter((item) => item.id !== messageId),
          })),
        }
      : data,
  );
  const wasLast = queryClient
    .getQueryData<ChatConversationSummary[]>(chatKeys.conversations)
    ?.some((item) => item.peer.userId === peerId && item.lastMessage?.id === messageId);
  if (wasLast) void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
  void queryClient.invalidateQueries({ queryKey: chatKeys.files(peerId) });
}

export function useMarkRead(peerId: number) {
  return useMutation({ mutationFn: (messageId: number) => api.markRead(peerId, messageId) });
}

/**
 * Ghi một tin vào cache — dùng cho cả tin mình vừa gửi lẫn tin socket đẩy tới. Hai đường
 * có thể cùng tới với CÙNG một tin (socket đẩy cả về tab của người gửi), nên lọc theo id.
 */
export function applyIncomingMessage(
  queryClient: QueryClient,
  peerId: number,
  message: ChatMessage,
): void {
  queryClient.setQueryData<MessagesData>(chatKeys.messages(peerId), (data) => {
    if (!data || data.pages.length === 0) return data;
    if (data.pages.some((page) => page.messages.some((item) => item.id === message.id)))
      return data;
    const [newest, ...older] = data.pages;
    return { ...data, pages: [{ ...newest!, messages: [...newest!.messages, message] }, ...older] };
  });

  let known = false;
  queryClient.setQueryData<ChatConversationSummary[]>(chatKeys.conversations, (list) => {
    if (!list) return list;
    const current = list.find((item) => item.peer.userId === peerId);
    if (!current) return list;
    known = true;
    if (current.lastMessage && current.lastMessage.id >= message.id) return list;
    const updated: ChatConversationSummary = {
      ...current,
      lastMessage: message,
      // Đếm tạm ở đây; khung chat đang mở sẽ gửi "đã đọc" và sự kiện READ đưa số về 0.
      unreadCount: message.senderId === peerId ? current.unreadCount + 1 : 0,
    };
    return [updated, ...list.filter((item) => item.peer.userId !== peerId)];
  });
  // Cuộc đầu tiên với người này: chưa có trong hộp thư, tải lại để có đủ thông tin người kia.
  if (!known) void queryClient.invalidateQueries({ queryKey: chatKeys.conversations });
  if (message.attachments.length > 0)
    void queryClient.invalidateQueries({ queryKey: chatKeys.files(peerId) });

  useChatLive.getState().setTyping(peerId, false);
}

/** `readerId` đã đọc tới `messageId` trong cuộc với `peerId`. */
export function applyRead(
  queryClient: QueryClient,
  me: number,
  event: { peerId: number; readerId: number; messageId: number },
): void {
  if (event.readerId === me) {
    queryClient.setQueryData<ChatConversationSummary[]>(chatKeys.conversations, (list) =>
      list?.map((item) =>
        item.peer.userId === event.peerId && (item.lastMessage?.id ?? 0) <= event.messageId
          ? { ...item, unreadCount: 0 }
          : item,
      ),
    );
    return;
  }
  const bump = (current: number | null): number => Math.max(current ?? 0, event.messageId);
  queryClient.setQueryData<ChatConversationSummary[]>(chatKeys.conversations, (list) =>
    list?.map((item) =>
      item.peer.userId === event.peerId
        ? { ...item, peerLastReadMessageId: bump(item.peerLastReadMessageId) }
        : item,
    ),
  );
  queryClient.setQueryData<ChatThreadInfo>(chatKeys.thread(event.peerId), (info) =>
    info ? { ...info, peerLastReadMessageId: bump(info.peerLastReadMessageId) } : info,
  );
}

/**
 * Trạng thái sống, không phải dữ liệu: ai đang trực tuyến, ai đang soạn tin. Không nằm
 * trong cache của react-query vì không có request nào trả về nó.
 */
interface ChatLiveState {
  /** Ghi đè ảnh chụp `peer.online` lúc tải. Chưa có khoá = dùng ảnh chụp. */
  online: Record<number, boolean>;
  typing: Record<number, boolean>;
  setOnline: (userId: number, online: boolean) => void;
  setTyping: (userId: number, typing: boolean) => void;
  reset: () => void;
}

const typingTimers = new Map<number, ReturnType<typeof setTimeout>>();

export const useChatLive = create<ChatLiveState>((set) => ({
  online: {},
  typing: {},
  setOnline: (userId, online) =>
    set((state) => ({ online: { ...state.online, [userId]: online } })),
  setTyping: (userId, typing) => {
    clearTimeout(typingTimers.get(userId));
    typingTimers.delete(userId);
    // Tự tắt: tab bên kia đóng ngang thì sự kiện "ngừng gõ" không bao giờ tới.
    if (typing) {
      typingTimers.set(
        userId,
        setTimeout(() => useChatLive.getState().setTyping(userId, false), CHAT_TYPING_TIMEOUT_MS),
      );
    }
    set((state) =>
      state.typing[userId] === typing ? state : { typing: { ...state.typing, [userId]: typing } },
    );
  },
  reset: () => set({ online: {}, typing: {} }),
}));

export function useIsOnline(peer: { userId: number; online: boolean } | undefined): boolean {
  const live = useChatLive((state) => (peer ? state.online[peer.userId] : undefined));
  return live ?? peer?.online ?? false;
}
