import type {
  ChatBackground,
  ChatConversationSummary,
  ChatMessage,
  ChatMessagePage,
  ChatReaction,
  ChatReactionKey,
  ChatSharedFile,
  ChatSharedFileKind,
  ChatThreadInfo,
  SendChatMessageInput,
} from '@enghabit/shared';
import { apiClient } from '../../shared/lib/api-client';

export async function getConversations(): Promise<ChatConversationSummary[]> {
  const { data } = await apiClient.get<ChatConversationSummary[]>('/chat/conversations');
  return data;
}

export async function getThread(peerId: number): Promise<ChatThreadInfo> {
  const { data } = await apiClient.get<ChatThreadInfo>(`/chat/users/${peerId}`);
  return data;
}

export async function getMessages(peerId: number, before?: number): Promise<ChatMessagePage> {
  const { data } = await apiClient.get<ChatMessagePage>(`/chat/users/${peerId}/messages`, {
    params: before ? { before } : {},
  });
  return data;
}

export async function sendMessage(
  peerId: number,
  input: SendChatMessageInput,
): Promise<ChatMessage[]> {
  // Mỗi tệp thành một tin riêng, chữ là tin cuối — máy chủ trả về cả loạt theo thứ tự.
  const { data } = await apiClient.post<ChatMessage[]>(`/chat/users/${peerId}/messages`, input);
  return data;
}

export async function markRead(peerId: number, messageId: number): Promise<void> {
  await apiClient.post(`/chat/users/${peerId}/read`, { messageId });
}

export async function getSharedFiles(
  peerId: number,
  kind: ChatSharedFileKind,
): Promise<ChatSharedFile[]> {
  const { data } = await apiClient.get<ChatSharedFile[]>(`/chat/users/${peerId}/files`, {
    params: { kind },
  });
  return data;
}

export async function setBackground(peerId: number, background: ChatBackground): Promise<void> {
  await apiClient.put(`/chat/users/${peerId}/background`, { background });
}

export async function clearConversation(peerId: number): Promise<void> {
  await apiClient.post(`/chat/users/${peerId}/clear`);
}

/** Thả hoặc đổi cảm xúc; `null` là gỡ. Trả về danh sách cảm xúc mới của tin. */
export async function setReaction(
  messageId: number,
  reaction: ChatReactionKey | null,
): Promise<ChatReaction[]> {
  const { data } = reaction
    ? await apiClient.put<ChatReaction[]>(`/chat/messages/${messageId}/reaction`, { reaction })
    : await apiClient.delete<ChatReaction[]>(`/chat/messages/${messageId}/reaction`);
  return data;
}

export async function unsendMessage(messageId: number): Promise<void> {
  await apiClient.post(`/chat/messages/${messageId}/unsend`);
}

export async function hideMessage(messageId: number): Promise<void> {
  await apiClient.post(`/chat/messages/${messageId}/hide`);
}

/**
 * Tải tệp thành blob URL. Endpoint cần Bearer token (chỉ hai người trong cuộc được tải)
 * mà thẻ `img`/`a` không gửi header được. Bên gọi tự thu hồi URL khi không dùng nữa.
 */
export async function fetchAttachmentUrl(attachmentId: number): Promise<string> {
  const { data } = await apiClient.get<Blob>(`/chat/attachments/${attachmentId}`, {
    responseType: 'blob',
  });
  return URL.createObjectURL(data);
}
