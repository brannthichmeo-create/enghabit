import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type {
  AiChatContext,
  AiConversationSummary,
  AiHealth,
  AiMemoryDto,
  AiMessageDto,
  AiStreamEvent,
  Paginated,
} from '@enghabit/shared';
import * as aiApi from './ai.api';
import { useAssistantStore } from './ai.store';

export const aiKeys = {
  all: ['ai'] as const,
  health: () => ['ai', 'health'] as const,
  conversations: () => ['ai', 'conversations'] as const,
  conversation: (id: number) => ['ai', 'conversation', id] as const,
  memories: () => ['ai', 'memories'] as const,
};

export function useAiHealth(enabled = true): UseQueryResult<AiHealth> {
  // Gọi thử nhà cung cấp mô hình tốn một request ra ngoài — không cần kiểm lại liên tục.
  return useQuery({ queryKey: aiKeys.health(), queryFn: aiApi.getHealth, enabled, staleTime: 5 * 60_000 });
}

export function useAiConversations(enabled = true): UseQueryResult<Paginated<AiConversationSummary>> {
  return useQuery({ queryKey: aiKeys.conversations(), queryFn: aiApi.listConversations, enabled });
}

export function useAiMemories(enabled = true): UseQueryResult<AiMemoryDto[]> {
  return useQuery({ queryKey: aiKeys.memories(), queryFn: aiApi.listMemories, enabled });
}

export function useDeleteConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: aiApi.deleteConversation,
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: aiKeys.conversation(id) });
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations() });
    },
  });
}

export function useClearConversations() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: aiApi.clearConversations,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['ai', 'conversation'] });
      void queryClient.invalidateQueries({ queryKey: aiKeys.conversations() });
    },
  });
}

export function useDeleteMemory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: aiApi.deleteMemory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.memories() }),
  });
}

export function useClearMemories() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: aiApi.clearMemories,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: aiKeys.memories() }),
  });
}

// ---------------------------------------------------------------------------

/** Tin nhắn trên màn hình — bản của server cộng trạng thái chỉ có lúc đang trả lời. */
export interface ChatMessage extends AiMessageDto {
  /** Câu trả lời đang chảy về. */
  streaming?: boolean;
  /** Lỗi của lượt này, hiện ngay dưới tin nhắn kèm nút Thử lại. */
  error?: string;
  /**
   * Server đã lưu câu hỏi của lượt lỗi chưa. Đã lưu thì Thử lại = tạo lại câu trả lời
   * (`regenerate`); chưa lưu (bị chặn tần suất, trợ lý chưa cấu hình) thì gửi lại như mới.
   */
  questionSaved?: boolean;
}

export type ChatPhase = 'idle' | 'thinking' | 'tool' | 'answering';

let tempId = -1;
const nextTempId = (): number => tempId--;

function draft(role: 'USER' | 'ASSISTANT', content: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: nextTempId(),
    role,
    content,
    intents: [],
    sources: [],
    toolUsage: [],
    suggestions: [],
    isPartial: false,
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

export interface AssistantChat {
  conversationId: number | null;
  messages: ChatMessage[];
  phase: ChatPhase;
  /** Nhãn công cụ đang chạy, vd "Đọc thống kê học tập". */
  toolLabel: string | null;
  busy: boolean;
  loadingHistory: boolean;
  send: (text: string) => void;
  stop: () => void;
  /** Tạo lại câu trả lời cuối, hoặc thử lại lượt vừa lỗi. */
  regenerate: () => void;
  newConversation: () => void;
  /** Mở một hội thoại cũ (danh sách hội thoại trên trang Trợ lý AI). */
  openConversation: (id: number) => void;
}

/**
 * Trạng thái một khung chat: gửi câu hỏi, nhận luồng trả lời, dừng, tạo lại.
 *
 * Hội thoại đang mở nằm ở `useAssistantStore` (dùng chung với khung chat còn lại); tin
 * nhắn của nó tải từ server khi đổi hội thoại, còn lúc đang trả lời thì lấy từ luồng.
 */
export function useAssistantChat(context: () => AiChatContext): AssistantChat {
  const queryClient = useQueryClient();
  const conversationId = useAssistantStore((s) => s.conversationId);
  const setConversationId = useAssistantStore((s) => s.setConversationId);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [phase, setPhase] = useState<ChatPhase>('idle');
  const [toolLabel, setToolLabel] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef(context);
  contextRef.current = context;
  /** Hội thoại do chính luồng đang chạy vừa tạo — không tải lại từ server đè lên tin nhắn đang chảy. */
  const ownConversationRef = useRef<number | null>(null);

  const history = useQuery({
    queryKey: aiKeys.conversation(conversationId ?? 0),
    queryFn: () => aiApi.getConversation(conversationId as number),
    enabled: conversationId !== null && ownConversationRef.current !== conversationId,
  });

  useEffect(() => {
    if (conversationId === null) {
      if (!abortRef.current) setMessages([]);
      return;
    }
    if (history.data && ownConversationRef.current !== conversationId) setMessages(history.data.messages);
  }, [conversationId, history.data]);

  // Rời màn hình giữa chừng thì dừng luồng — server lưu phần đã trả lời.
  useEffect(() => () => abortRef.current?.abort(), []);

  const busy = phase !== 'idle';

  const patchLast = useCallback((patch: (m: ChatMessage) => ChatMessage) => {
    setMessages((list) => {
      const last = list[list.length - 1];
      if (!last || last.role !== 'ASSISTANT') return list;
      return [...list.slice(0, -1), patch(last)];
    });
  }, []);

  const run = useCallback(
    async (text: string, regenerate: boolean) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setPhase('thinking');
      setToolLabel(null);
      let questionSaved = false;

      const onEvent = (event: AiStreamEvent): void => {
        switch (event.type) {
          case 'start':
            questionSaved = true;
            ownConversationRef.current = event.conversationId;
            setConversationId(event.conversationId);
            setMessages((list) =>
              list.map((m) => (m.role === 'USER' && m.id < 0 && m.content === text ? { ...m, id: event.userMessageId } : m)),
            );
            break;
          case 'status':
            setPhase(event.phase);
            setToolLabel(event.phase === 'tool' ? (event.label ?? null) : null);
            break;
          case 'delta':
            patchLast((m) => ({ ...m, content: m.content + event.text }));
            break;
          case 'done':
            patchLast(() => ({ ...event.message, streaming: false }));
            // Bản đã lưu trong cache giờ cũ hơn màn hình — bỏ đi để lần mở sau tải lại từ server.
            queryClient.removeQueries({ queryKey: aiKeys.conversation(event.conversationId) });
            void queryClient.invalidateQueries({ queryKey: aiKeys.conversations() });
            void queryClient.invalidateQueries({ queryKey: aiKeys.memories() });
            break;
          case 'error':
            patchLast((m) => ({ ...m, streaming: false, isPartial: Boolean(m.content), error: event.message, questionSaved: true }));
            break;
        }
      };

      try {
        await aiApi.streamChat(
          { message: text, conversationId: conversationId ?? undefined, context: contextRef.current(), regenerate: regenerate || undefined },
          onEvent,
          controller.signal,
        );
        patchLast((m) => (m.streaming ? { ...m, streaming: false, isPartial: true } : m));
      } catch (error) {
        if (controller.signal.aborted) {
          patchLast((m) => ({ ...m, streaming: false, isPartial: true, questionSaved }));
        } else {
          const message = error instanceof Error ? error.message : 'Không kết nối được trợ lý';
          patchLast((m) => ({ ...m, streaming: false, error: message, questionSaved }));
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setPhase('idle');
        setToolLabel(null);
      }
    },
    [conversationId, patchLast, queryClient, setConversationId],
  );

  const send = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || abortRef.current) return;
      setMessages((list) => [...list, draft('USER', text), draft('ASSISTANT', '', { streaming: true })]);
      void run(text, false);
    },
    [run],
  );

  const regenerate = useCallback(() => {
    if (abortRef.current) return;
    const lastUser = [...messages].reverse().find((m) => m.role === 'USER');
    if (!lastUser) return;
    const last = messages[messages.length - 1];
    // Lượt lỗi mà server chưa lưu câu hỏi thì không có gì để "tạo lại" — gửi lại như câu mới.
    const asNew = last?.role === 'ASSISTANT' && last.error !== undefined && !last.questionSaved;
    setMessages((list) => {
      const trimmed = list[list.length - 1]?.role === 'ASSISTANT' ? list.slice(0, -1) : list;
      return [...trimmed, draft('ASSISTANT', '', { streaming: true })];
    });
    void run(lastUser.content, !asNew);
  }, [messages, run]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const newConversation = useCallback(() => {
    abortRef.current?.abort();
    ownConversationRef.current = null;
    setConversationId(null);
    setMessages([]);
  }, [setConversationId]);

  const openConversation = useCallback(
    (id: number) => {
      abortRef.current?.abort();
      ownConversationRef.current = null;
      setMessages([]);
      setConversationId(id);
    },
    [setConversationId],
  );

  return {
    conversationId,
    messages,
    phase,
    toolLabel,
    busy,
    loadingHistory: history.isLoading && conversationId !== null && !messages.length,
    send,
    stop,
    regenerate,
    newConversation,
    openConversation,
  };
}
