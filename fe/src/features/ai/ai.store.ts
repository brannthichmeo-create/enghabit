import { create } from 'zustand';

/**
 * Hội thoại đang mở, dùng chung giữa khung chat nổi và trang `/assistant`: bấm "Mở rộng"
 * trên khung nổi thì trang mở đúng hội thoại đang dở, không bắt đầu lại từ đầu.
 *
 * Chỉ giữ trong bộ nhớ: tải lại trang là mở hội thoại mới. Lịch sử vẫn còn ở danh sách
 * hội thoại trên trang Trợ lý AI.
 */
interface AssistantState {
  conversationId: number | null;
  open: boolean;
  setConversationId: (id: number | null) => void;
  setOpen: (open: boolean) => void;
}

export const useAssistantStore = create<AssistantState>()((set) => ({
  conversationId: null,
  open: false,
  setConversationId: (conversationId) => set({ conversationId }),
  setOpen: (open) => set({ open }),
}));
