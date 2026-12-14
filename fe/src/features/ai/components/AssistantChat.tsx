import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Database,
  Maximize2,
  RefreshCw,
  Send,
  Square,
  SquarePen,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AI_MESSAGE_MAX_LENGTH, type AiChatContext } from '@enghabit/shared';
import { ChibiMascot, type MascotMood } from '../../../shared/components/ChibiMascot';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useToast } from '../../../shared/components/Toast';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useT } from '../../../shared/i18n/language';
import { useAiHealth, useAssistantChat, useDeleteConversation, type AssistantChat as Chat, type ChatMessage } from '../ai.hooks';
import { aiLabel } from '../ai.labels';
import { MarkdownMessage } from './MarkdownMessage';

/** Câu gợi ý cho hội thoại mới — mỗi câu đi đúng một năng lực của trợ lý. */
const STARTERS = [
  'Tuần này tôi học được bao nhiêu từ?',
  'Hôm nay tôi nên ôn gì?',
  'Phân biệt thì hiện tại hoàn thành và quá khứ đơn',
  'Làm sao tạo bộ thẻ mới?',
];

/** Ngữ cảnh trang đang mở — gợi ý cho trợ lý, backend vẫn tự kiểm quyền. */
export function useChatContext(): () => AiChatContext {
  const location = useLocation();
  return useCallback(() => {
    const set = /^\/library\/(\d+)/.exec(location.pathname);
    return { page: location.pathname, ...(set?.[1] ? { setId: Number(set[1]) } : {}) };
  }, [location.pathname]);
}

/** Khung chat tự giữ trạng thái — dùng cho khung nổi. */
export function AssistantChat({ onClose, onExpand }: { onClose?: () => void; onExpand?: () => void }): JSX.Element {
  const chat = useAssistantChat(useChatContext());
  return <AssistantChatView variant="panel" chat={chat} onClose={onClose} onExpand={onExpand} />;
}

/**
 * Phần hiển thị của khung chat — dùng cho cả khung nổi (`panel`) lẫn trang `/assistant`
 * (`page`). Trang tự giữ `chat` để danh sách hội thoại bên cạnh điều khiển cùng trạng thái.
 */
export function AssistantChatView({
  variant,
  chat,
  onClose,
  onExpand,
}: {
  variant: 'panel' | 'page';
  chat: Chat;
  onClose?: () => void;
  onExpand?: () => void;
}): JSX.Element {
  const t = useT();
  const confirm = useConfirm();
  const toast = useToast();
  const health = useAiHealth();
  const deleteConversation = useDeleteConversation();
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  const notConfigured = health.data?.configured === false;
  const last = chat.messages[chat.messages.length - 1];
  const lastAssistant = last?.role === 'ASSISTANT' ? last : undefined;

  // Tự cuộn theo chữ đang chảy về — trừ khi người dùng đã cuộn lên đọc đoạn trước.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.messages, chat.phase]);

  useEffect(() => {
    if (variant === 'panel') inputRef.current?.focus();
  }, [variant]);

  const onScroll = (): void => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const submit = (text: string): void => {
    if (!text.trim() || chat.busy || notConfigured) return;
    stickToBottom.current = true;
    chat.send(text);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // Enter gửi, Shift+Enter xuống dòng. Bỏ qua lúc đang gõ dấu bằng bộ gõ (IME).
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
  };

  const clearCurrent = async (): Promise<void> => {
    if (chat.conversationId === null) return;
    const ok = await confirm({
      title: t('Xoá hội thoại này?'),
      message: t('Toàn bộ tin nhắn trong hội thoại sẽ bị xoá và không khôi phục được.'),
      confirmLabel: t('Xoá hội thoại'),
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteConversation.mutateAsync(chat.conversationId);
      chat.newConversation();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const mood: MascotMood = notConfigured
    ? 'sleeping'
    : chat.phase === 'thinking' || chat.phase === 'tool'
      ? 'thinking'
      : chat.phase === 'answering'
        ? 'learning'
        : lastAssistant?.error
          ? 'encouraging'
          : lastAssistant
            ? 'happy'
            : 'welcome';

  const status =
    chat.phase === 'tool'
      ? t('Đang {action}…', { action: chat.toolLabel ? aiLabel(t, chat.toolLabel).toLowerCase() : t('tra cứu dữ liệu') })
      : chat.phase === 'thinking'
        ? t('Đang suy nghĩ…')
        : chat.phase === 'answering'
          ? t('Đang trả lời…')
          : notConfigured
            ? t('Chưa sẵn sàng')
            : t('Sẵn sàng giúp bạn học');

  const iconButton =
    'rounded-lg p-2 text-content-muted transition-colors hover:bg-sunken hover:text-content disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* --- Tiêu đề ------------------------------------------------------ */}
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <ChibiMascot mood={mood} size="xs" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-content">{t('Trợ lý AI')}</p>
          <p className="truncate text-xs text-content-muted" role="status" aria-live="polite">
            {status}
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            className={iconButton}
            onClick={chat.newConversation}
            disabled={chat.busy || !chat.messages.length}
            title={t('Hội thoại mới')}
            aria-label={t('Hội thoại mới')}
          >
            <SquarePen className="h-4 w-4" aria-hidden />
          </button>
          {chat.conversationId !== null && (
            <button
              type="button"
              className={iconButton}
              onClick={() => void clearCurrent()}
              disabled={chat.busy}
              title={t('Xoá hội thoại')}
              aria-label={t('Xoá hội thoại')}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          )}
          {onExpand && (
            <button
              type="button"
              className={`${iconButton} hidden sm:block`}
              onClick={onExpand}
              disabled={chat.busy}
              title={t('Mở rộng')}
              aria-label={t('Mở rộng')}
            >
              <Maximize2 className="h-4 w-4" aria-hidden />
            </button>
          )}
          {onClose && (
            <button type="button" className={iconButton} onClick={onClose} title={t('Đóng')} aria-label={t('Đóng trợ lý')}>
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* --- Tin nhắn ----------------------------------------------------- */}
      <div ref={scrollRef} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {notConfigured ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <ChibiMascot mood="sleeping" size="sm" />
            <p className="font-medium text-content-soft">{t('Trợ lý AI chưa sẵn sàng')}</p>
            <p className="max-w-xs text-sm text-content-muted">
              {t('Máy chủ chưa được kết nối với mô hình AI. Hãy báo quản trị viên để bật trợ lý.')}
            </p>
          </div>
        ) : chat.loadingHistory ? (
          <div className="flex h-full items-center justify-center text-sm text-content-muted">{t('Đang tải hội thoại…')}</div>
        ) : !chat.messages.length ? (
          <Welcome onPick={submit} />
        ) : (
          <ol className="space-y-4" aria-label={t('Hội thoại với trợ lý')}>
            {chat.messages.map((message) => (
              <li key={message.id}>
                {message.role === 'USER' ? (
                  <UserBubble message={message} />
                ) : (
                  <AssistantBubble
                    message={message}
                    chat={chat}
                    isLast={message === lastAssistant}
                    onCopied={() => toast.success(t('Đã chép câu trả lời'))}
                  />
                )}
              </li>
            ))}
          </ol>
        )}

        {lastAssistant && !chat.busy && !lastAssistant.error && lastAssistant.suggestions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2" aria-label={t('Gợi ý câu hỏi tiếp')}>
            {lastAssistant.suggestions.map((s) => (
              <SuggestionChip key={s} text={s} onPick={submit} />
            ))}
          </div>
        )}
      </div>

      {/* --- Ô nhập ------------------------------------------------------- */}
      <form
        className="border-t border-line p-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit(draft);
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border border-line bg-surface px-3 py-2 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
          <textarea
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, AI_MESSAGE_MAX_LENGTH))}
            onKeyDown={onKeyDown}
            rows={1}
            disabled={notConfigured}
            placeholder={t('Hỏi về tiếng Anh, cách dùng app hoặc tiến độ của bạn…')}
            aria-label={t('Câu hỏi cho trợ lý')}
            className="max-h-32 min-h-[24px] flex-1 resize-none bg-transparent py-1 text-sm text-content outline-none [field-sizing:content] placeholder:text-content-muted disabled:cursor-not-allowed"
          />
          {chat.busy ? (
            <button
              type="button"
              onClick={chat.stop}
              className="ui-press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-content-soft hover:bg-sunken"
              title={t('Dừng')}
              aria-label={t('Dừng trả lời')}
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!draft.trim() || notConfigured}
              className="ui-press ui-button flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand text-on-brand hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
              title={t('Gửi')}
              aria-label={t('Gửi câu hỏi')}
            >
              <Send className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[11px] text-content-muted">
          <span>{t('Trợ lý có thể nhầm, hãy kiểm tra lại.')}</span>
          <span className={`shrink-0 tabular-nums ${draft.length >= AI_MESSAGE_MAX_LENGTH ? 'text-danger' : ''}`}>
            {draft.length}/{AI_MESSAGE_MAX_LENGTH}
          </span>
        </p>
      </form>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }): JSX.Element {
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <ChibiMascot mood="welcome" size="sm" />
      <div>
        <p className="font-semibold text-content">{t('Chào bạn! Mình là Bé Habit')}</p>
        <p className="mx-auto mt-1 max-w-xs text-sm text-content-muted">
          {t('Mình giải đáp tiếng Anh, chỉ cách dùng ENG//HABIT và xem tiến độ học thật của bạn để gợi ý nên học gì.')}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {STARTERS.map((s) => (
          <SuggestionChip key={s} text={t(s)} onPick={onPick} />
        ))}
      </div>
    </div>
  );
}

function SuggestionChip({ text, onPick }: { text: string; onPick: (text: string) => void }): JSX.Element {
  return (
    <button
      type="button"
      onClick={() => onPick(text)}
      className="ui-press rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs font-medium text-content-soft transition-colors hover:border-brand hover:text-content"
    >
      {text}
    </button>
  );
}

function UserBubble({ message }: { message: ChatMessage }): JSX.Element {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand px-3.5 py-2 text-sm text-on-brand">
        {message.content}
      </p>
    </div>
  );
}

function AssistantBubble({
  message,
  chat,
  isLast,
  onCopied,
}: {
  message: ChatMessage;
  chat: Chat;
  isLast: boolean;
  onCopied: () => void;
}): JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const waiting = message.streaming && !message.content;

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      onCopied();
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* trình duyệt chặn clipboard — không có gì để làm */
    }
  };

  const actionClass =
    'inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-content-muted transition-colors hover:bg-sunken hover:text-content';

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="max-w-full rounded-2xl rounded-bl-md border border-line bg-sunken/60 px-3.5 py-2.5 text-content-soft sm:max-w-[92%]">
        {waiting ? (
          <span className="flex items-center gap-1 py-1" aria-label={t('Đang trả lời…')}>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:300ms]" />
          </span>
        ) : (
          <MarkdownMessage content={message.content} />
        )}
        {message.isPartial && !message.streaming && !message.error && (
          <p className="mt-2 text-xs italic text-content-muted">{t('Câu trả lời đã dừng giữa chừng.')}</p>
        )}
      </div>

      {message.error && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-danger" role="alert">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
          <span>{message.error}</span>
          {isLast && (
            <button type="button" onClick={chat.regenerate} disabled={chat.busy} className={actionClass}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              {t('Thử lại')}
            </button>
          )}
        </div>
      )}

      {!message.streaming && message.toolUsage.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-content-muted">
          <Wrench className="h-3 w-3" aria-hidden />
          <span>{t('Đã dùng:')}</span>
          {message.toolUsage.map((tool, i) => (
            <span
              key={`${tool.name}-${i}`}
              className={`rounded-full px-1.5 py-0.5 ${tool.ok ? 'bg-sunken text-content-soft' : 'bg-danger-soft text-danger'}`}
              title={tool.ok ? undefined : t('Không lấy được dữ liệu')}
            >
              {aiLabel(t, tool.label)}
            </span>
          ))}
        </div>
      )}

      {!message.streaming && message.sources.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-content-muted">{t('Nguồn:')}</span>
          {message.sources.map((source) => {
            const Icon = source.kind === 'DATA' ? Database : BookOpen;
            const body = (
              <>
                <Icon className="h-3 w-3" aria-hidden />
                {source.kind === 'DATA' ? aiLabel(t, source.title) : source.title}
              </>
            );
            return source.route ? (
              <Link
                key={source.title}
                to={source.route}
                className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-brand-strong hover:border-brand"
              >
                {body}
              </Link>
            ) : (
              <span key={source.title} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-content-soft">
                {body}
              </span>
            );
          })}
        </div>
      )}

      {!message.streaming && message.content && (
        <div className="flex items-center gap-0.5">
          <button type="button" onClick={() => void copy()} className={actionClass} aria-label={t('Chép câu trả lời')}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            {t('Chép')}
          </button>
          {isLast && !message.error && (
            <button type="button" onClick={chat.regenerate} disabled={chat.busy} className={actionClass}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              {t('Tạo lại')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
