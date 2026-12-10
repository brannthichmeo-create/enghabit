import { useRef, useState, type ReactNode } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import {
  ALLOWED_AVATAR_MIME,
  PROFILE_COVER_ASPECT,
  PROFILE_COVER_MAX_BYTES,
  PROFILE_COVER_WIDTH,
  parseProfileCoverDataUrl,
} from '@enghabit/shared';
import { Button, ErrorMessage } from '../../../shared/components/ui';
import { Modal } from '../../../shared/components/Modal';
import { useToast } from '../../../shared/components/Toast';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { useT } from '../../../shared/i18n/language';
import { useRemoveCover, useUpdateCover } from '../profile.hooks';

/**
 * Ảnh bìa trang cá nhân — băng ảnh ngang ở đầu thẻ hồ sơ, avatar tròn đè lên mép dưới
 * (bố cục kiểu Zalo). Ảnh được cắt SẴN ở client theo `PROFILE_COVER_ASPECT` (3:1).
 *
 * Khung trên màn hẹp cao hơn (5:2) để băng ảnh không mỏng như sợi chỉ trên điện thoại;
 * ảnh 3:1 vẽ bằng `object-cover` nên chỉ hụt một ít ở hai mép trái phải. Đổi tỉ lệ ở
 * `PROFILE_COVER_ASPECT` (shared) thì đổi cả `sm:aspect-[3/1]` ở đây.
 */
export const PROFILE_COVER_FRAME_CLASS = 'aspect-[5/2] sm:aspect-[3/1]';

/**
 * Băng ảnh bìa. Chưa có ảnh thì là dải màu chuyển nhẹ theo token thương hiệu — luôn có gì
 * để nhìn, không bao giờ là một ô xám trống. `children` là lớp nút nằm đè lên ảnh.
 */
export function ProfileCoverBanner({
  src,
  alt,
  children,
}: {
  src: string | null;
  alt: string;
  children?: ReactNode;
}): JSX.Element {
  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-br from-brand-soft via-sunken to-accent-soft ${PROFILE_COVER_FRAME_CLASS}`}
    >
      {src && <img src={src} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
      {children}
    </div>
  );
}

/**
 * Nút đổi/gỡ ảnh bìa nằm ở góc dưới phải băng ảnh, kèm hộp thoại cắt ảnh. Chỉ dùng ở trang
 * cá nhân của CHÍNH MÌNH — hồ sơ người khác chỉ có `ProfileCoverBanner`.
 */
export function ProfileCoverControls({ hasCover }: { hasCover: boolean }): JSX.Element {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const inputRef = useRef<HTMLInputElement>(null);
  const update = useUpdateCover();
  const remove = useRemoveCover();
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [error, setError] = useState<string | null>(null);

  const close = (): void => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setError(null);
  };

  const openFile = (file: File): void => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setError(null);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setArea(null);
    setSourceUrl(URL.createObjectURL(file));
  };

  const save = async (): Promise<void> => {
    if (!sourceUrl || !area) return;
    setError(null);

    let dataUrl: string;
    try {
      dataUrl = await cropCover(sourceUrl, area);
    } catch {
      setError(t('Không đọc được ảnh này. Hãy chọn ảnh khác.'));
      return;
    }
    const parsed = parseProfileCoverDataUrl(dataUrl);
    if (!parsed.ok) {
      setError(t(parsed.reason));
      return;
    }

    update.mutate(dataUrl, {
      onSuccess: () => {
        toast.success(t('Đã đổi ảnh bìa'));
        close();
      },
      onError: (mutationError) => setError(getErrorMessage(mutationError)),
    });
  };

  const removeCover = async (): Promise<void> => {
    const ok = await confirm({
      title: t('Gỡ ảnh bìa?'),
      message: t('Trang cá nhân sẽ trở về dải màu mặc định.'),
      confirmLabel: t('Gỡ ảnh bìa'),
      tone: 'danger',
    });
    if (!ok) return;
    remove.mutate(undefined, {
      onSuccess: () => toast.success(t('Đã gỡ ảnh bìa')),
      onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
    });
  };

  return (
    <>
      {/*
        `z-10`: avatar đè lên đáy ảnh bìa và được vẽ SAU, không nâng tầng thì nút nằm dưới
        nó. Màn hẹp chỉ hiện biểu tượng để nút không đụng avatar ở giữa.
      */}
      <div className="absolute bottom-3 right-3 z-10 flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          icon={Camera}
          aria-label={hasCover ? t('Đổi ảnh bìa') : t('Thêm ảnh bìa')}
          title={hasCover ? t('Đổi ảnh bìa') : t('Thêm ảnh bìa')}
          onClick={() => inputRef.current?.click()}
        >
          <span className="hidden sm:inline">{hasCover ? t('Đổi ảnh bìa') : t('Thêm ảnh bìa')}</span>
        </Button>
        {hasCover && (
          <Button
            size="sm"
            variant="secondary"
            icon={Trash2}
            loading={remove.isPending}
            aria-label={t('Gỡ ảnh bìa')}
            title={t('Gỡ ảnh bìa')}
            onClick={() => void removeCover()}
          />
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_AVATAR_MIME.join(',')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) openFile(file);
        }}
      />

      <Modal
        open={sourceUrl !== null}
        onClose={() => {
          if (!update.isPending) close();
        }}
        title={t('Cắt ảnh bìa')}
        size="lg"
        footer={
          <div className="flex w-full flex-wrap justify-end gap-2">
            <Button
              variant="secondary"
              icon={ImagePlus}
              onClick={() => inputRef.current?.click()}
              disabled={update.isPending}
            >
              {t('Chọn ảnh khác')}
            </Button>
            <Button variant="secondary" onClick={close} disabled={update.isPending}>
              {t('Huỷ')}
            </Button>
            <Button onClick={() => void save()} loading={update.isPending} disabled={!area}>
              {t('Lưu')}
            </Button>
          </div>
        }
      >
        {sourceUrl && (
          <div>
            <p className="text-xs text-content-muted">
              {t('Kéo ảnh để chọn vùng hiển thị, cuộn hoặc dùng thanh trượt để phóng to.')}
            </p>
            <div className="relative mt-3 h-64 w-full overflow-hidden rounded-xl bg-black/90 sm:h-80">
              <Cropper
                image={sourceUrl}
                crop={crop}
                zoom={zoom}
                aspect={PROFILE_COVER_ASPECT}
                maxZoom={4}
                showGrid
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_, pixels) => setArea(pixels)}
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
                disabled={update.isPending}
                aria-label={t('Phóng to ảnh')}
              />
              <span>{t('Phóng to')}</span>
            </label>

            {error && (
              <div className="mt-3">
                <ErrorMessage>{error}</ErrorMessage>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}

/**
 * Cắt vùng đã chọn ra ảnh JPEG rộng tối đa `PROFILE_COVER_WIDTH` (không phóng to ảnh nhỏ).
 * Nền trắng trước khi vẽ: PNG trong suốt xuất JPEG sẽ thành nền đen. Quá ngưỡng dung
 * lượng thì hạ chất lượng từng nấc.
 */
async function cropCover(sourceUrl: string, area: Area): Promise<string> {
  const image = await loadImage(sourceUrl);
  const width = Math.max(1, Math.round(Math.min(PROFILE_COVER_WIDTH, area.width)));
  const height = Math.max(1, Math.round(width / PROFILE_COVER_ASPECT));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('canvas');

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, width, height);

  for (const quality of [0.85, 0.72, 0.6]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    // base64 dài hơn dữ liệu thật khoảng 4/3 lần
    if ((dataUrl.length * 3) / 4 <= PROFILE_COVER_MAX_BYTES) return dataUrl;
  }
  return canvas.toDataURL('image/jpeg', 0.5);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('image'));
    image.src = src;
  });
}
