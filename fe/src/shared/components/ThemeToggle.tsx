import { Check, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n/language';
import { useTheme } from '../theme/ThemeProvider';
import type { ModeChoice } from '../theme/themes';

/**
 * Chọn chế độ giao diện: Sáng / Tối / Theo hệ thống, kèm lối vào Theme Studio.
 *
 * Ba trạng thái chứ không phải hai: "theo hệ thống" là mặc định và đi theo cài đặt
 * của hệ điều hành. Trạng thái nằm ở `ThemeProvider` — nút này chỉ là một cách bấm.
 */

const OPTIONS: { value: ModeChoice; icon: typeof Sun; label: string }[] = [
  { value: 'light', icon: Sun, label: 'Sáng' },
  { value: 'dark', icon: Moon, label: 'Tối' },
  { value: 'system', icon: Monitor, label: 'Theo hệ thống' },
];

export function ThemeToggle(): JSX.Element {
  const t = useT();
  const { mode: choice, setMode: setChoice, resolvedMode, theme } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Bấm ra ngoài hoặc nhấn Esc thì đóng menu
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Theme ép chế độ (Chibi Dark) thì lựa chọn đã lưu không còn nói đúng thứ đang hiện —
  // biểu tượng và dấu chọn đi theo chế độ thật.
  const shown: ModeChoice = theme === 'chibi-dark' ? resolvedMode : choice;
  const current = OPTIONS.find((o) => o.value === shown) ?? OPTIONS[2]!;
  const CurrentIcon = current.icon;

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-on-page-muted transition-colors hover:bg-hover hover:text-on-page"
        aria-label={t('Chọn chế độ giao diện')}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <CurrentIcon className="h-4 w-4" aria-hidden />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1.5 w-48 animate-slide-up overflow-hidden rounded-xl border border-line bg-surface-raised py-1 shadow-lg"
        >
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = option.value === shown;

            return (
              <button
                key={option.value}
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => {
                  setChoice(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-sunken ${
                  selected ? 'text-brand-strong' : 'text-content-soft'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex-1 text-left">{t(option.label)}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              </button>
            );
          })}

          <div className="my-1 border-t border-line" />
          <Link
            to="/profile/theme-studio"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-content-soft transition-colors hover:bg-sunken"
          >
            <Palette className="h-4 w-4 shrink-0" aria-hidden />
            <span className="flex-1 text-left">{t('Theme Studio')}</span>
          </Link>
        </div>
      )}
    </div>
  );
}

