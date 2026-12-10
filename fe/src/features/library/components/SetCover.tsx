import { useRef, useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { Crop, ImagePlus, LayoutGrid, PanelTop, RefreshCw, Trash2, type LucideIcon } from 'lucide-react';
import {
  ALLOWED_STUDY_SET_COVER_MIME,
  STUDY_SET_COVER_ASPECT,
  STUDY_SET_COVER_MAX_BYTES,
  STUDY_SET_COVER_MAX_EDGE,
  parseStudySetCoverDataUrl,
  type CoverCrop,
  type StudySetCoverCrops,
  type StudySetCoverInput,
  type StudySetCoverView,
} from '@enghabit/shared';
import { Button, Card, ErrorMessage } from '../../../shared/components/ui';
import { Modal } from '../../../shared/components/Modal';
import { Logo } from '../../../shared/components/Logo';
import { useAuthedImageSrc } from '../../../shared/lib/authed-image';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useT } from '../../../shared/i18n/language';

/**
 * Ảnh bìa bộ thẻ: MỘT ảnh gốc, HAI vùng cắt độc lập — màn chi tiết (khung 3:1) và thẻ ở
 * danh sách (khung 5:2). Xem `STUDY_SET_COVER_ASPECT` ở shared.
 */

/** Class tỉ lệ khung của từng chế độ — phải khớp `STUDY_SET_COVER_ASPECT`. */
export const COVER_FRAME_CLASS: Record<StudySetCoverView, string> = {
  detail: 'aspect-[3/1]',
  card: 'aspect-[5/2]',
};

/**
 * Vẽ đúng vùng cắt của ảnh gốc vào khung cha (khung cha đặt tỉ lệ và `relative overflow-hidden`).
 *
 * Vùng cắt có đúng tỉ lệ của khung, nên phóng ảnh sao cho vùng cắt lấp đầy khung là đủ:
 * ảnh rộng `100/width` lần khung, lệch trái `x/width` lần khung. Không có vùng cắt (ảnh cũ)
 * thì cắt giữa bằng `object-cover`.
 */
export function CoverImage({ src, crop, alt = '' }: { src: string; crop: CoverCrop | null; alt?: string }): JSX.Element {
  if (!crop) return <img src={src} alt={alt} className="absolute inset-0 h-full w-full object-cover" />;
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className="absolute max-w-none"
      style={{
        width: `${(100 / crop.width) * 100}%`,
        height: `${(100 / crop.height) * 100}%`,
        left: `${(-crop.x / crop.width) * 100}%`,
        top: `${(-crop.y / crop.height) * 100}%`,
      }}
    />
  );
}

/**
 * Ảnh bìa mặc định của bộ "Hệ thống" (do quản trị viên soạn) khi chưa tải ảnh riêng: logo
 * mèo giữa nền chuyển sắc `brand-soft → accent-soft`.
 *
 * Màu nền là TOKEN, không phải mã màu: mỗi theme và chế độ sáng/tối tự đổi giá trị, nên
 * bìa luôn hợp với giao diện người xem đang dùng mà không phải rẽ nhánh theo tên theme.
 * Vẽ bằng CSS chứ không lưu thành ảnh: lưu ảnh là đóng cứng một bảng màu.
 *
 * Lấp đầy khung cha (khung cha đặt tỉ lệ và `relative`). Logo cao ~58% khung để cân ở cả
 * khung 3:1 lẫn 5:2.
 */
export function SystemSetCoverArt(): JSX.Element {
  return (
    <div className="absolute inset-0 overflow-hidden bg-gradient-to-br from-brand-soft via-surface to-accent-soft" aria-hidden>
      <span className="absolute -left-[8%] -top-1/2 aspect-square h-[150%] rounded-full bg-brand/10" />
      <span className="absolute -bottom-1/2 -right-[6%] aspect-square h-[130%] rounded-full bg-accent/15" />
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="aspect-square h-[58%] drop-shadow-md">
          <Logo size="fill" withText={false} />
        </div>
      </div>
    </div>
  );
}

/**
 * Ảnh bìa ở trang chi tiết bộ thẻ — CHỈ phần hiển thị, dùng chung cho Thư viện (chủ bộ
 * thẻ) và màn Nội dung học tập của quản trị viên. Mỗi phía tự nối API qua `onSave`/`onRemove`.
 *
 * Người không sửa được (`editable` false) chỉ thấy ảnh, và không thấy gì nếu bộ chưa có ảnh
 * — trừ bộ "Hệ thống" (`isSystem`), luôn có bìa mặc định `SystemSetCoverArt`.
 */
export function SetCover({
  coverUrl,
  coverCrop,
  editable,
  onSave,
  onRemove,
  saving = false,
  removing = false,
  isSystem = false,
}: {
  coverUrl: string | null;
  coverCrop: StudySetCoverCrops | null;
  editable: boolean;
  isSystem?: boolean;
  onSave: (input: StudySetCoverInput) => Promise<void>;
  onRemove: () => Promise<void>;
  saving?: boolean;
  removing?: boolean;
}): JSX.Element | null {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  /** Ảnh đang mở trong trình cắt: ảnh mới chọn (data URL) hoặc ảnh đang có (chỉ chỉnh vùng cắt). */
  const [editing, setEditing] = useState<{ src: string; newImage: string | null } | null>(null);
  const src = useAuthedImageSrc(coverUrl);

  if (!editable && !coverUrl && !isSystem) return null;

  const pick = async (file: File): Promise<void> => {
    setError(null);
    let dataUrl: string;
    try {
      dataUrl = await shrinkImage(file);
    } catch {
      setError(t('Không đọc được ảnh này. Hãy chọn ảnh khác.'));
      return;
    }
    const parsed = parseStudySetCoverDataUrl(dataUrl);
    if (!parsed.ok) {
      setError(t(parsed.reason));
      return;
    }
    setEditing({ src: dataUrl, newImage: dataUrl });
  };

  const save = async (crops: { detail: CoverCrop; card: CoverCrop }): Promise<void> => {
    if (!editing) return;
    await onSave({
      ...(editing.newImage ? { imageDataUrl: editing.newImage } : {}),
      detailCrop: crops.detail,
      cardCrop: crops.card,
    });
    setEditing(null);
  };

  const remove = async (): Promise<void> => {
    setError(null);
    try {
      await onRemove();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Card className="overflow-hidden !p-0">
      <div className={`relative w-full overflow-hidden bg-sunken ${COVER_FRAME_CLASS.detail}`}>
        {src ? (
          <CoverImage src={src} crop={coverCrop?.detail ?? null} alt={t('Ảnh bìa bộ thẻ')} />
        ) : isSystem ? (
          <SystemSetCoverArt />
        ) : (
          coverUrl === null && (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-content-muted">
              <ImagePlus className="h-8 w-8" aria-hidden />
              <p className="text-sm">{t('Bộ thẻ chưa có ảnh bìa')}</p>
            </div>
          )
        )}
      </div>

      {editable && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line p-3">
          {coverUrl ? (
            <>
              <Button size="sm" icon={Crop} disabled={!src} onClick={() => src && setEditing({ src, newImage: null })}>
                {t('Chỉnh ảnh')}
              </Button>
              <Button size="sm" variant="secondary" icon={RefreshCw} onClick={() => inputRef.current?.click()}>
                {t('Đổi ảnh bìa')}
              </Button>
              <Button size="sm" variant="secondary" icon={Trash2} loading={removing} onClick={() => void remove()}>
                {t('Gỡ ảnh bìa')}
              </Button>
            </>
          ) : (
            <Button size="sm" icon={ImagePlus} onClick={() => inputRef.current?.click()}>
              {t('Thêm ảnh bìa')}
            </Button>
          )}
          {error && (
            <div className="w-full">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
          <input
            ref={inputRef}
            type="file"
            accept={ALLOWED_STUDY_SET_COVER_MIME.join(',')}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void pick(file);
            }}
          />
        </div>
      )}

      {editing && (
        <CoverEditor
          src={editing.src}
          // Ảnh mới thì vùng cắt cũ không còn nghĩa — bắt đầu lại từ cắt giữa.
          initial={editing.newImage ? null : coverCrop}
          saving={saving}
          onCancel={() => setEditing(null)}
          onSave={save}
        />
      )}
    </Card>
  );
}

const VIEWS: { view: StudySetCoverView; label: string; hint: string; icon: LucideIcon }[] = [
  {
    view: 'detail',
    label: 'Màn chi tiết',
    hint: 'Băng ảnh rộng ở đầu trang chi tiết bộ thẻ.',
    icon: PanelTop,
  },
  {
    view: 'card',
    label: 'Màn danh sách',
    hint: 'Đầu thẻ trong lưới Thư viện và khi chọn bộ để học.',
    icon: LayoutGrid,
  },
];

/**
 * Trình cắt ảnh hai chế độ. Mỗi chế độ giữ vùng cắt riêng; chuyển qua lại không làm mất
 * vùng đã chỉnh ở chế độ kia. Chế độ chưa mở lần nào thì giữ vùng cũ, hoặc cắt giữa nếu
 * chưa có.
 */
function CoverEditor({
  src,
  initial,
  saving,
  onCancel,
  onSave,
}: {
  src: string;
  initial: StudySetCoverCrops | null;
  saving: boolean;
  onCancel: () => void;
  onSave: (crops: { detail: CoverCrop; card: CoverCrop }) => Promise<void>;
}): JSX.Element {
  const t = useT();
  const [view, setView] = useState<StudySetCoverView>('detail');
  const [crops, setCrops] = useState<StudySetCoverCrops>({
    detail: initial?.detail ?? null,
    card: initial?.card ?? null,
  });
  const [media, setMedia] = useState<{ width: number; height: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (!media) return;
    setError(null);
    try {
      await onSave({
        detail: crops.detail ?? centerCrop(media, STUDY_SET_COVER_ASPECT.detail),
        card: crops.card ?? centerCrop(media, STUDY_SET_COVER_ASPECT.card),
      });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const hint = VIEWS.find((item) => item.view === view)?.hint ?? '';

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onCancel();
      }}
      title={t('Chỉnh ảnh bìa')}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            {t('Huỷ')}
          </Button>
          <Button onClick={() => void submit()} loading={saving} disabled={!media}>
            {t('Lưu')}
          </Button>
        </div>
      }
    >
      <div
        className="ui-segment inline-flex gap-0.5 rounded-xl border border-line-strong bg-surface p-1"
        role="tablist"
        aria-label={t('Chế độ hiển thị')}
      >
        {VIEWS.map(({ view: item, label, icon: Icon }) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={view === item}
            onClick={() => setView(item)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              view === item ? 'bg-content text-surface' : 'text-content-soft hover:bg-sunken'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {t(label)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-content-muted">
        {t(hint)} {t('Kéo ảnh để chọn vùng hiển thị, cuộn hoặc dùng thanh trượt để phóng to.')}
      </p>

      {/* key theo chế độ: đổi chế độ là dựng lại trình cắt với khung và vùng cắt của chế độ đó */}
      <CropPane
        key={view}
        src={src}
        aspect={STUDY_SET_COVER_ASPECT[view]}
        initial={crops[view]}
        onMedia={setMedia}
        onChange={(area) => setCrops((prev) => ({ ...prev, [view]: area }))}
      />

      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Modal>
  );
}

function CropPane({
  src,
  aspect,
  initial,
  onMedia,
  onChange,
}: {
  src: string;
  aspect: number;
  initial: CoverCrop | null;
  onMedia: (size: { width: number; height: number }) => void;
  onChange: (area: CoverCrop) => void;
}): JSX.Element {
  const t = useT();
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  return (
    <>
      <div className="relative mt-3 h-72 w-full overflow-hidden rounded-xl bg-black/90 sm:h-80">
        <Cropper
          image={src}
          crop={crop}
          zoom={zoom}
          aspect={aspect}
          maxZoom={4}
          showGrid
          initialCroppedAreaPercentages={initial ?? undefined}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onMediaLoaded={(size) => onMedia({ width: size.naturalWidth, height: size.naturalHeight })}
          onCropComplete={(area: Area) => onChange(clampArea(area))}
        />
      </div>
      <label className="mt-4 flex items-center gap-3 text-xs text-content-muted">
        <span>{t('Thu nhỏ')}</span>
        <input
          className="min-w-0 flex-1 accent-brand"
          type="range"
          min={1}
          max={4}
          step={0.05}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          aria-label={t('Phóng to ảnh')}
        />
        <span>{t('Phóng to')}</span>
      </label>
    </>
  );
}

/** react-easy-crop đôi khi trả số lệch vài phần nghìn ra ngoài 0–100 — kẹp lại trước khi gửi. */
function clampArea(area: Area): CoverCrop {
  const width = Math.min(100, Math.max(0.01, area.width));
  const height = Math.min(100, Math.max(0.01, area.height));
  return {
    x: Math.min(100 - width, Math.max(0, area.x)),
    y: Math.min(100 - height, Math.max(0, area.y)),
    width,
    height,
  };
}

/** Vùng cắt giữa lớn nhất có đúng tỉ lệ `aspect` — dùng cho chế độ người dùng chưa mở. */
function centerCrop(media: { width: number; height: number }, aspect: number): CoverCrop {
  const ratio = media.width / media.height;
  if (ratio > aspect) {
    const width = (aspect / ratio) * 100;
    return { x: (100 - width) / 2, y: 0, width, height: 100 };
  }
  const height = (ratio / aspect) * 100;
  return { x: 0, y: (100 - height) / 2, width: 100, height };
}

/**
 * Thu nhỏ ảnh gốc về cạnh dài tối đa `STUDY_SET_COVER_MAX_EDGE`, xuất JPEG. Lưu ảnh gốc
 * (không cắt) để chỉnh lại vùng cắt về sau mà không phải tải ảnh lên lần nữa.
 *
 * Nền trắng trước khi vẽ: PNG trong suốt xuất sang JPEG sẽ thành nền đen. Quá ngưỡng dung
 * lượng thì hạ chất lượng thêm một nấc.
 */
async function shrinkImage(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const scale = Math.min(1, STUDY_SET_COVER_MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas');

    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.85, 0.72, 0.6]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      // base64 dài hơn dữ liệu thật khoảng 4/3 lần
      if ((dataUrl.length * 3) / 4 <= STUDY_SET_COVER_MAX_BYTES) return dataUrl;
    }
    return canvas.toDataURL('image/jpeg', 0.5);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = src;
  });
}
