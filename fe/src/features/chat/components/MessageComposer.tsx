import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { FileText, Paperclip, SendHorizontal, X } from 'lucide-react';
import {
  CHAT_ATTACHMENT_MIME,
  CHAT_ATTACHMENT_RULE,
  CHAT_TYPING_THROTTLE_MS,
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_CHAT_MESSAGE_LENGTH,
  base64ByteLength,
  guessChatMimeType,
  isImageMime,
  parseAttachmentDataUrl,
  type ChatAttachmentInput,
} from '@enghabit/shared';
import { useT } from '../../../shared/i18n/language';
import { CharCount } from '../../../shared/components/ui';
import { emitTyping } from '../chat.realtime';
import { formatSize } from './ChatAttachments';

/** `accept` của ô chọn tệp: kiểu MIME cộng đuôi tệp, vì Windows không cài Office thì không biết kiểu của .docx. */
const ACCEPT = [...CHAT_ATTACHMENT_MIME, '.docx', '.xlsx', '.pptx'].join(',');

/**
 * Ô soạn tin. Enter gửi, Shift+Enter xuống dòng — như Messenger. Dán ảnh từ bộ nhớ tạm
 * cũng thành tệp đính kèm.
 *
 * Gửi xong là xoá ô NGAY, không chờ máy chủ: khung chat tự vẽ tin "đang gửi" và lo việc
 * thử lại nếu hỏng (xem ChatThread). Ô soạn chỉ lo nhập liệu.
 */
export function MessageComposer({
  peerId,
  disabled,
  onSend,
}: {
  peerId: number;
  disabled: boolean;
  onSend: (body: string, attachments: ChatAttachmentInput[]) => void;
}): JSX.Element {
  const t = useT();
  const [text, setText] = useState('');
  const [files, setFiles] = useState<ChatAttachmentInput[]>([]);
  const [error, setError] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastTypingAt = useRef(0);

  const stopTyping = (): void => {
    if (lastTypingAt.current === 0) return;
    lastTypingAt.current = 0;
    emitTyping(peerId, false);
  };

  // Rời khung chat giữa lúc đang gõ: báo ngừng, không để chỉ báo treo ở bên kia tới khi hết giờ.
  useEffect(() => () => stopTyping(), [peerId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ô tự cao theo nội dung, tới trần `max-h-32` thì cuộn.
  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const changeText = (value: string): void => {
    setText(value);
    if (value.trim() === '') {
      stopTyping();
      return;
    }
    const now = Date.now();
    if (now - lastTypingAt.current > CHAT_TYPING_THROTTLE_MS) {
      lastTypingAt.current = now;
      emitTyping(peerId, true);
    }
  };

  const addFiles = async (list: FileList | File[]): Promise<void> => {
    setError('');
    const room = MAX_ATTACHMENTS_PER_MESSAGE - files.length;
    if (room <= 0) {
      setError(t('Mỗi lần chỉ gửi tối đa {n} tệp', { n: MAX_ATTACHMENTS_PER_MESSAGE }));
      return;
    }
    const picked: ChatAttachmentInput[] = [];
    for (const file of Array.from(list).slice(0, room)) {
      // Ảnh dán từ bộ nhớ tạm không có tên — đặt một tên để còn hiện và tải về được.
      const fileName = file.name || `anh-${Date.now()}.png`;
      const dataUrl = withKnownMime(await readAsDataUrl(file), file.type, fileName);
      const parsed = parseAttachmentDataUrl(dataUrl, CHAT_ATTACHMENT_RULE);
      if (!parsed.ok) {
        setError(`${fileName}: ${parsed.reason}`);
        continue;
      }
      picked.push({ fileName, dataUrl });
    }
    setFiles((current) => [...current, ...picked]);
    if (fileInput.current) fileInput.current.value = '';
    textarea.current?.focus();
  };

  const submit = (): void => {
    const body = text.trim();
    if (disabled || (body === '' && files.length === 0)) return;
    if (body.length > MAX_CHAT_MESSAGE_LENGTH) {
      setError(t('Tin nhắn tối đa {n} ký tự', { n: MAX_CHAT_MESSAGE_LENGTH }));
      return;
    }
    onSend(body, files);
    setText('');
    setFiles([]);
    setError('');
    stopTyping();
    textarea.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // `isComposing`: Enter của bộ gõ (chọn chữ) không được tính là gửi.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>): void => {
    if (event.clipboardData.files.length === 0) return;
    event.preventDefault();
    void addFiles(event.clipboardData.files);
  };

  const canSend = !disabled && (text.trim() !== '' || files.length > 0);

  return (
    <div className="border-t border-line px-3 py-2.5">
      {files.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-2" aria-label={t('Tệp sẽ gửi')}>
          {files.map((file, index) => (
            <li key={`${file.fileName}-${index}`} className="relative">
              {isImageMime(mimeOf(file.dataUrl)) ? (
                <img
                  src={file.dataUrl}
                  alt={file.fileName}
                  className="h-16 w-16 rounded-lg border border-line object-cover"
                />
              ) : (
                <span className="flex h-16 max-w-[11rem] items-center gap-2 rounded-lg border border-line bg-sunken px-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-content-muted" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-content">
                      {file.fileName}
                    </span>
                    <span className="block text-[11px] text-content-muted">
                      {formatSize(estimateBytes(file.dataUrl))}
                    </span>
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-line bg-surface surface-solid text-content-muted shadow-sm hover:text-danger"
                aria-label={t('Gỡ tệp {name}', { name: file.fileName })}
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className="mb-2 text-xs text-danger" role="alert">
          {error}
        </p>
      )}

      <div className="flex items-end gap-2">
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPT}
          onChange={(event) => event.target.files && void addFiles(event.target.files)}
          className="hidden"
          id={`chat-files-${peerId}`}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={disabled || files.length >= MAX_ATTACHMENTS_PER_MESSAGE}
          className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand-strong transition-colors hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t('Đính kèm ảnh hoặc tệp')}
          title={t('Đính kèm ảnh hoặc tệp (tối đa {n} tệp, mỗi tệp 900KB)', {
            n: MAX_ATTACHMENTS_PER_MESSAGE,
          })}
        >
          <Paperclip className="h-5 w-5" aria-hidden />
        </button>

        <label htmlFor={`chat-input-${peerId}`} className="sr-only">
          {t('Nội dung tin nhắn')}
        </label>
        <textarea
          id={`chat-input-${peerId}`}
          ref={textarea}
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(event) => changeText(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={stopTyping}
          placeholder={
            disabled ? t('Không thể gửi tin trong cuộc trò chuyện này') : t('Nhập tin nhắn…')
          }
          maxLength={MAX_CHAT_MESSAGE_LENGTH + 100}
          className="ui-control max-h-32 min-h-[38px] flex-1 resize-none rounded-2xl border border-line bg-sunken px-3.5 py-2 text-sm text-content placeholder:text-content-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30 disabled:cursor-not-allowed disabled:opacity-60"
        />

        <button
          type="button"
          onClick={submit}
          disabled={!canSend}
          className="ui-button mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={t('Gửi tin nhắn')}
        >
          <SendHorizontal className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {!disabled && <CharCount length={text.length} max={MAX_CHAT_MESSAGE_LENGTH} />}
    </div>
  );
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp'));
    reader.readAsDataURL(file);
  });
}

/**
 * Trình duyệt không biết kiểu tệp (`type` rỗng hoặc octet-stream) thì đoán theo đuôi.
 * Máy chủ vẫn kiểm lại bằng danh sách trắng, nên đoán sai cũng chỉ bị từ chối.
 */
function withKnownMime(dataUrl: string, browserType: string, fileName: string): string {
  if (browserType && browserType !== 'application/octet-stream') return dataUrl;
  const guessed = guessChatMimeType(fileName);
  if (!guessed) return dataUrl;
  return `data:${guessed};base64,${dataUrl.slice(dataUrl.indexOf(',') + 1)}`;
}

function mimeOf(dataUrl: string): string {
  return dataUrl.slice(5, dataUrl.indexOf(';'));
}

function estimateBytes(dataUrl: string): number {
  return base64ByteLength(dataUrl.slice(dataUrl.indexOf(',') + 1));
}
