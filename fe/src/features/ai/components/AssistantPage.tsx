import { Brain, MessageSquare, Plus, Trash2 } from 'lucide-react';
import { Card, PageHeader, Skeleton } from '../../../shared/components/ui';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useToast } from '../../../shared/components/Toast';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useLocale, useT } from '../../../shared/i18n/language';
import {
  useAiConversations,
  useAiMemories,
  useAssistantChat,
  useClearConversations,
  useClearMemories,
  useDeleteConversation,
  useDeleteMemory,
  type AssistantChat,
} from '../ai.hooks';
import { AssistantChatView, useChatContext } from './AssistantChat';

/**
 * Trang Trợ lý AI: khung chat lớn, danh sách hội thoại cũ và những điều trợ lý đang ghi
 * nhớ về người học.
 *
 * Khối "Trợ lý ghi nhớ" là chỗ người học KIỂM SOÁT bộ nhớ dài hạn: trợ lý chỉ ghi khi được
 * yêu cầu, và mọi dòng đều xoá được ở đây.
 */
export function AssistantPage(): JSX.Element {
  const t = useT();
  const chat = useAssistantChat(useChatContext());

  return (
    <div>
      <PageHeader
        title={t('Trợ lý AI')}
        description={t('Hỏi về tiếng Anh, cách dùng ứng dụng và tiến độ học của chính bạn.')}
      />
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="order-2 space-y-4 lg:order-1">
          <ConversationList chat={chat} />
          <MemoryList />
        </div>
        <div className="order-1 h-[min(720px,calc(100vh-11rem))] min-h-[460px] overflow-hidden rounded-xl border border-line bg-surface shadow-card lg:order-2">
          <AssistantChatView variant="page" chat={chat} />
        </div>
      </div>
    </div>
  );
}

function ConversationList({ chat }: { chat: AssistantChat }): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const confirm = useConfirm();
  const toast = useToast();
  const conversations = useAiConversations();
  const remove = useDeleteConversation();
  const clear = useClearConversations();
  const items = conversations.data?.items ?? [];

  const onDelete = async (id: number): Promise<void> => {
    const ok = await confirm({
      title: t('Xoá hội thoại này?'),
      message: t('Toàn bộ tin nhắn trong hội thoại sẽ bị xoá và không khôi phục được.'),
      confirmLabel: t('Xoá hội thoại'),
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(id);
      if (chat.conversationId === id) chat.newConversation();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const onClear = async (): Promise<void> => {
    const ok = await confirm({
      title: t('Xoá toàn bộ lịch sử trò chuyện?'),
      message: t('Mọi hội thoại với trợ lý sẽ bị xoá và không khôi phục được. Những điều trợ lý ghi nhớ vẫn giữ nguyên.'),
      confirmLabel: t('Xoá tất cả'),
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await clear.mutateAsync();
      chat.newConversation();
      toast.success(t('Đã xoá lịch sử trò chuyện'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <Card className="p-3">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <h2 className="text-sm font-semibold text-content">{t('Hội thoại')}</h2>
        <button
          type="button"
          onClick={chat.newConversation}
          disabled={chat.busy}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-strong hover:bg-sunken disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden />
          {t('Mới')}
        </button>
      </div>

      {conversations.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : !items.length ? (
        <p className="px-1 py-3 text-xs text-content-muted">{t('Chưa có hội thoại nào.')}</p>
      ) : (
        <ul className="max-h-72 space-y-0.5 overflow-y-auto">
          {items.map((item) => {
            const active = item.id === chat.conversationId;
            return (
              <li key={item.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => chat.openConversation(item.id)}
                  disabled={chat.busy || active}
                  aria-current={active ? 'true' : undefined}
                  className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm ${
                    active ? 'bg-brand-soft text-brand-strong' : 'text-content-soft hover:bg-sunken'
                  } disabled:cursor-default`}
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{item.title}</span>
                    <span className="block text-[11px] text-content-muted">
                      {new Date(item.updatedAt).toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void onDelete(item.id)}
                  disabled={chat.busy}
                  className="shrink-0 rounded-md p-1.5 text-content-muted opacity-100 hover:bg-sunken hover:text-danger focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={t('Xoá hội thoại {title}', { title: item.title })}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {items.length > 0 && (
        <button
          type="button"
          onClick={() => void onClear()}
          disabled={chat.busy || clear.isPending}
          className="mt-2 w-full rounded-md px-2 py-1.5 text-xs text-content-muted hover:bg-sunken hover:text-danger disabled:opacity-40"
        >
          {t('Xoá toàn bộ lịch sử')}
        </button>
      )}
    </Card>
  );
}

const MEMORY_KIND_LABELS: Record<string, string> = {
  LEVEL: 'Trình độ',
  GOAL: 'Mục tiêu',
  INTEREST: 'Sở thích',
  PREFERENCE: 'Cách học',
};

function MemoryList(): JSX.Element {
  const t = useT();
  const confirm = useConfirm();
  const toast = useToast();
  const memories = useAiMemories();
  const remove = useDeleteMemory();
  const clear = useClearMemories();
  const items = memories.data ?? [];

  const onClear = async (): Promise<void> => {
    const ok = await confirm({
      title: t('Xoá mọi điều trợ lý ghi nhớ?'),
      confirmLabel: t('Xoá tất cả'),
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await clear.mutateAsync();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <Card className="p-3">
      <div className="mb-1 flex items-center gap-2 px-1">
        <Brain className="h-4 w-4 text-brand-strong" aria-hidden />
        <h2 className="text-sm font-semibold text-content">{t('Trợ lý ghi nhớ')}</h2>
      </div>
      <p className="mb-2 px-1 text-[11px] leading-relaxed text-content-muted">
        {t('Trợ lý chỉ ghi nhớ khi bạn yêu cầu, vd "Hãy nhớ mình đang luyện IELTS". Bạn xoá được bất cứ lúc nào.')}
      </p>

      {memories.isLoading ? (
        <Skeleton className="h-9 w-full" />
      ) : !items.length ? (
        <p className="px-1 py-2 text-xs text-content-muted">{t('Trợ lý chưa ghi nhớ gì về bạn.')}</p>
      ) : (
        <>
          <ul className="space-y-1">
            {items.map((memory) => (
              <li key={memory.id} className="flex items-start gap-2 rounded-lg bg-sunken/60 px-2 py-1.5">
                <span className="min-w-0 flex-1 text-xs text-content-soft">
                  <span className="font-semibold text-content">{t(MEMORY_KIND_LABELS[memory.kind] ?? 'Khác')}: </span>
                  {memory.content}
                </span>
                <button
                  type="button"
                  onClick={() => remove.mutate(memory.id, { onError: (error) => toast.error(getErrorMessage(error)) })}
                  className="shrink-0 rounded p-1 text-content-muted hover:bg-surface hover:text-danger"
                  aria-label={t('Xoá ghi nhớ')}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void onClear()}
            disabled={clear.isPending}
            className="mt-2 w-full rounded-md px-2 py-1.5 text-xs text-content-muted hover:bg-sunken hover:text-danger disabled:opacity-40"
          >
            {t('Xoá tất cả ghi nhớ')}
          </button>
        </>
      )}
    </Card>
  );
}
