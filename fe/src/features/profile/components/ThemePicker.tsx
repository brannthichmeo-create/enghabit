import { Check } from 'lucide-react';
import { ChibiMascot } from '../../../shared/components/ChibiMascot';
import { Badge } from '../../../shared/components/ui';
import { useToast } from '../../../shared/components/Toast';
import { useT } from '../../../shared/i18n/language';
import { useTheme } from '../../../shared/theme/ThemeProvider';
import { THEMES, findTheme, themeAttributes, type ResolvedMode, type ThemeId } from '../../../shared/theme/themes';

/**
 * Chọn giao diện ở mục "Giao diện" của trang cá nhân.
 *
 * Bấm là áp dụng luôn: chỉ có hai theme, ảnh thu nhỏ đã cho thấy mỗi theme trông thế nào,
 * nên không cần bước xem thử riêng như Theme Studio cũ.
 */
export function ThemePicker(): JSX.Element {
  const t = useT();
  const toast = useToast();
  const { theme, resolvedMode, setTheme } = useTheme();

  const choose = (id: ThemeId): void => {
    if (id === theme) return;
    setTheme(id);
    toast.success(t('Đã áp dụng giao diện {name}', { name: t(findTheme(id).name) }));
  };

  return (
    <ul className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('Giao diện')}>
      {THEMES.map((item) => {
        const selected = item.id === theme;
        return (
          <li key={item.id}>
            <button
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => choose(item.id)}
              className={`ui-lift ui-press flex h-full w-full flex-col gap-3 rounded-xl border bg-surface p-3 text-left shadow-card sm:p-4 ${
                selected ? 'border-brand ring-2 ring-brand/30' : 'border-line hover:border-line-strong'
              }`}
            >
              <ThemeThumbnail id={item.id} mode={resolvedMode} className="w-full sm:w-full" />
              <span className="block">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-content">{t(item.name)}</span>
                  {selected && (
                    <Badge tone="green" icon={Check}>
                      {t('Đang dùng')}
                    </Badge>
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-content-muted">{t(item.description)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Ảnh thu nhỏ của một theme — dựng bằng token thật của chính theme đó (nền, thẻ, nút,
 * linh vật) chứ không phải ảnh tĩnh, nên không bao giờ lệch với theme thật.
 */
export function ThemeThumbnail({
  id,
  mode,
  className = '',
}: {
  id: ThemeId;
  mode: ResolvedMode;
  className?: string;
}): JSX.Element {
  return (
    <span
      {...themeAttributes(id, mode)}
      className={`theme-scope relative flex h-24 w-28 shrink-0 gap-1.5 overflow-hidden rounded-xl border border-line p-1.5 sm:w-32 ${className}`}
      aria-hidden
    >
      {/* Thanh điều hướng thu nhỏ */}
      <span className="app-sidebar flex w-4 flex-col gap-1 rounded-md bg-page pt-1">
        <span className="mx-auto h-1.5 w-1.5 rounded-full bg-brand" />
        <span className="mx-auto h-1 w-2 rounded-full bg-line-strong" />
        <span className="mx-auto h-1 w-2 rounded-full bg-line-strong" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="welcome-banner flex flex-1 items-center justify-between rounded-lg border border-line px-1.5">
          <span className="space-y-1">
            <span className="block h-1.5 w-8 rounded-full bg-content/70" />
            <span className="block h-1 w-6 rounded-full bg-content/30" />
          </span>
          <ChibiMascot mood="happy" size="2xs" />
        </span>
        <span className="flex gap-1.5">
          <span className="h-6 flex-1 rounded-lg border border-line bg-surface shadow-card" />
          <span className="h-6 flex-1 rounded-lg border border-line bg-surface shadow-card" />
        </span>
        <span className="h-2 w-12 rounded-full bg-brand" />
      </span>
    </span>
  );
}
