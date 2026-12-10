import { useEffect, useState } from 'react';
import { Download, FileText, ImageOff } from 'lucide-react';
import type { ChatAttachmentInfo, ChatAttachmentInput } from '@enghabit/shared';
import { useT } from '../../../shared/i18n/language';
import { useToast } from '../../../shared/components/Toast';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { fetchAttachmentUrl } from '../chat.api';

/**
 * Tệp trong một tin. Nằm NGOÀI bong bóng chữ, như Messenger: ảnh đứng riêng, tệp là một
 * thẻ nền sáng — nhờ vậy chữ trong thẻ tệp luôn là chữ thường trên nền thẻ, không phải
 * tính lại cặp màu cho bong bóng màu thương hiệu.
 */
export function ChatAttachments({
  attachments,
  mine,
  onMediaLoad,
}: {
  attachments: ChatAttachmentInfo[];
  mine: boolean;
  /** Ảnh tải xong làm khung cao thêm — khung chat cần biết để giữ cuộn ở đáy. */
  onMediaLoad?: () => void;
}): JSX.Element | null {
  if (attachments.length === 0) return null;
  const images = attachments.filter((file) => file.isImage);
  const files = attachments.filter((file) => !file.isImage);

  return (
    <div className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
      {images.length > 0 && (
        <div className={`flex flex-wrap gap-1 ${mine ? 'justify-end' : 'justify-start'}`}>
          {images.map((image) => (
            <ChatImage
              key={image.id}
              attachment={image}
              single={images.length === 1}
              onLoad={onMediaLoad}
            />
          ))}
        </div>
      )}
      {files.map((file) => (
        <ChatFile key={file.id} attachment={file} />
      ))}
    </div>
  );
}

/**
 * Ảnh tải bằng token. `thumb`: ô vuông lấp đầy ô lưới (mục "Ảnh và tệp" của bảng thông tin).
 */
export function ChatImage({
  attachment,
  single,
  thumb = false,
  onLoad,
}: {
  attachment: ChatAttachmentInfo;
  single: boolean;
  thumb?: boolean;
  onLoad?: () => void;
}): JSX.Element {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    fetchAttachmentUrl(attachment.id)
      .then((created) => {
        objectUrl = created;
        if (cancelled) {
          URL.revokeObjectURL(created);
          return;
        }
        setUrl(created);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    // Thu hồi blob URL khi rời khung chat — không thì mỗi lần mở lại là thêm một bản ảnh trong bộ nhớ tab.
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.id]);

  const box = thumb
    ? 'aspect-square w-full object-cover'
    : single
      ? 'max-h-64 max-w-[15rem]'
      : 'h-28 w-28 object-cover';
  const placeholder = thumb ? 'aspect-square w-full' : single ? 'h-40 w-56' : 'h-28 w-28';

  if (failed) {
    return (
      <span
        className={`flex flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-sunken text-content-muted ${thumb ? 'aspect-square w-full' : 'h-28 w-28'}`}
      >
        <ImageOff className="h-5 w-5" aria-hidden />
        <span className="text-xs">{t('Không tải được ảnh')}</span>
      </span>
    );
  }
  if (!url) return <span className={`block animate-pulse rounded-2xl bg-sunken ${placeholder}`} />;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="block shrink-0"
      title={attachment.fileName}
    >
      <img
        src={url}
        alt={attachment.fileName}
        onLoad={onLoad}
        className={`${thumb ? 'rounded-lg' : 'rounded-2xl'} border border-line ${box}`}
      />
    </a>
  );
}

export function ChatFile({ attachment }: { attachment: ChatAttachmentInfo }): JSX.Element {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const download = async (): Promise<void> => {
    setBusy(true);
    try {
      const url = await fetchAttachmentUrl(attachment.id);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void download()}
      disabled={busy}
      className="flex max-w-[16rem] items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-2 text-left transition-colors hover:bg-sunken disabled:opacity-60"
      aria-label={t('Tải tệp {name}', { name: attachment.fileName })}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
        <FileText className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-content">
          {attachment.fileName}
        </span>
        <span className="block text-xs text-content-muted">{formatSize(attachment.sizeBytes)}</span>
      </span>
      <Download className="h-4 w-4 shrink-0 text-content-muted" aria-hidden />
    </button>
  );
}

/**
 * Một tệp đang gửi, vẽ đúng chỗ và đúng dáng nó sẽ có sau khi gửi xong (mỗi tệp một tin).
 * Ảnh xem trước bằng chính data URL trong máy — chưa có id nên chưa tải được từ máy chủ.
 */
export function PendingAttachment({ file }: { file: ChatAttachmentInput }): JSX.Element {
  // Danh sách trắng không có SVG, nên data URL ảnh ở đây luôn là ảnh raster an toàn để vẽ.
  if (file.dataUrl.startsWith('data:image/')) {
    return (
      <img
        src={file.dataUrl}
        alt={file.fileName}
        className="max-h-64 max-w-[15rem] rounded-2xl border border-line opacity-60"
      />
    );
  }
  const base64 = file.dataUrl.slice(file.dataUrl.indexOf(',') + 1);
  return (
    <span className="flex max-w-[16rem] items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-2 opacity-60">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-strong">
        <FileText className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-content">{file.fileName}</span>
        <span className="block text-xs text-content-muted">
          {formatSize(Math.floor((base64.length * 3) / 4))}
        </span>
      </span>
    </span>
  );
}

export function formatSize(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}
