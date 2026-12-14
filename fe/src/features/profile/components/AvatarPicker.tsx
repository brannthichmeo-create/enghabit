import { useEffect, useRef, useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import {
  ALLOWED_AVATAR_MIME,
  AVATAR_DIMENSION,
  UserRole,
  parseImageDataUrl,
  type PublicUser,
} from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import { Button, ErrorMessage } from '../../../shared/components/ui';
import { Modal } from '../../../shared/components/Modal';
import { Avatar } from '../../../shared/components/Sidebar';
import { useToast } from '../../../shared/components/Toast';
import { useT } from '../../../shared/i18n/language';
import { useRemoveAvatar, useUpdateAvatar } from '../profile.hooks';
import { useMyFrameUrl } from '../../shop/shop.hooks';

export function AvatarPicker({ user }: { user: PublicUser }): JSX.Element {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const update = useUpdateAvatar();
  const remove = useRemoveAvatar();
  const toast = useToast();
  const myFrame = useMyFrameUrl(user.role !== UserRole.ADMIN);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Bấm ra ngoài hoặc Esc thì đóng menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const closeCrop = (): void => {
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    setSourceUrl(null);
    setCropOpen(false);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
  };

  const openFile = (file: File): void => {
    setError(null);
    if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    const nextUrl = URL.createObjectURL(file);
    setSourceUrl(nextUrl);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setCroppedAreaPixels(null);
    setCropOpen(true);
  };

  const saveCroppedImage = async (): Promise<void> => {
    if (!sourceUrl || !croppedAreaPixels) return;
    setError(null);

    try {
      const dataUrl = await cropCircle(sourceUrl, croppedAreaPixels, AVATAR_DIMENSION);
      const parsed = parseImageDataUrl(dataUrl);
      if (!parsed.ok) {
        setError(t(parsed.reason));
        return;
      }

      update.mutate(dataUrl, {
        onSuccess: () => {
          toast.success(t('Đã đổi ảnh đại diện'));
          closeCrop();
        },
        onError: (mutationError) => setError(getErrorMessage(mutationError)),
      });
    } catch {
      setError(t('Không cắt được ảnh này. Hãy thử điều chỉnh lại vùng cắt.'));
    }
  };

  const removeAvatar = (): void => {
    setMenuOpen(false);
    remove.mutate(undefined, {
      onSuccess: () => toast.success(t('Đã gỡ ảnh đại diện')),
      onError: (mutationError) => toast.error(getErrorMessage(mutationError)),
    });
  };

  const pickFile = (): void => {
    setMenuOpen(false);
    inputRef.current?.click();
  };

  return (
    /*
      Bố cục kiểu Zalo: nút máy ảnh tròn gắn ở góc dưới phải avatar thay cho hàng nút bên
      dưới — avatar đè lên mép ảnh bìa nên bên dưới nó là tên, không còn chỗ cho nút.
    */
    <div ref={menuRef} className="relative inline-flex">
      <Avatar name={user.name} src={user.avatarDataUrl} frameUrl={myFrame} size="xl" />

      <button
        type="button"
        onClick={() => (user.avatarDataUrl ? setMenuOpen((open) => !open) : pickFile())}
        disabled={update.isPending || remove.isPending}
        className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface text-content-soft shadow-card hover:bg-sunken hover:text-content disabled:opacity-60"
        aria-label={user.avatarDataUrl ? t('Đổi ảnh đại diện') : t('Tải ảnh đại diện lên')}
        title={user.avatarDataUrl ? t('Đổi ảnh đại diện') : t('Tải ảnh đại diện lên')}
        aria-haspopup={user.avatarDataUrl ? 'menu' : undefined}
        aria-expanded={user.avatarDataUrl ? menuOpen : undefined}
      >
        {update.isPending || remove.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Camera className="h-4 w-4" aria-hidden />
        )}
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute left-1/2 top-full z-30 mt-2 min-w-44 -translate-x-1/2 rounded-lg border border-line bg-surface surface-solid p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            onClick={pickFile}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-content hover:bg-sunken"
          >
            <Camera className="h-4 w-4" aria-hidden />
            {t('Đổi ảnh')}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={removeAvatar}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-sunken"
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {t('Gỡ ảnh')}
          </button>
        </div>
      )}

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
        open={cropOpen && sourceUrl !== null}
        onClose={() => { if (!update.isPending) closeCrop(); }}
        title={t('Cắt ảnh đại diện')}
        size="md"
        footer={
          <div className="flex w-full flex-wrap justify-start gap-2">
            <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={update.isPending}>
              {t('Chọn ảnh khác')}
            </Button>
            <Button variant="secondary" onClick={closeCrop} disabled={update.isPending}>
              {t('Huỷ')}
            </Button>
            <Button onClick={() => void saveCroppedImage()} loading={update.isPending} disabled={!croppedAreaPixels}>
              {t('Lưu')}
            </Button>
          </div>
        }
      >
        {sourceUrl && (
          <div>
            <div className="relative h-72 w-full overflow-hidden rounded-xl bg-black/90">
              <Cropper
                image={sourceUrl}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={(_, pixels) => setCroppedAreaPixels(pixels)}
              />
            </div>

            <label className="mt-4 flex items-center gap-3 text-xs text-content-muted">
              <span>{t('Thu nhỏ')}</span>
              <input
                className="min-w-0 flex-1 accent-brand"
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                disabled={update.isPending}
                aria-label={t('Phóng to ảnh')}
              />
              <span>{t('Phóng to')}</span>
            </label>

            {error && <div className="mt-3"><ErrorMessage>{error}</ErrorMessage></div>}
          </div>
        )}
      </Modal>
    </div>
  );
}

async function cropCircle(sourceUrl: string, crop: Area, size: number): Promise<string> {
  const image = await loadImage(sourceUrl);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Trình duyệt không hỗ trợ canvas');

  context.clearRect(0, 0, size, size);
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  context.clip();
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, size, size);
  return canvas.toDataURL('image/png');
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Không đọc được ảnh'));
    image.src = src;
  });
}
