import { useRef, useState, type ReactNode } from 'react';
import { Check, Eye, Flame, Moon, RotateCcw, Sparkles, Sun, Target } from 'lucide-react';
import { Badge, Button, Input, PageHeader, ProgressBar, SectionTitle } from '../../../shared/components/ui';
import { ChibiMascot, MASCOT_MOOD_LABELS, type MascotMood } from '../../../shared/components/ChibiMascot';
import { ProgressRing } from '../../../shared/components/ProgressRing';
import { useToast } from '../../../shared/components/Toast';
import { useT } from '../../../shared/i18n/language';
import { useTheme } from '../../../shared/theme/ThemeProvider';
import {
  DEFAULT_THEME,
  THEMES,
  findTheme,
  resolveMode,
  themeAttributes,
  type ResolvedMode,
  type ThemeDefinition,
  type ThemeId,
} from '../../../shared/theme/themes';

/**
 * Theme Studio — xem trước và chọn giao diện của ứng dụng.
 *
 * Hai thao tác tách bạch:
 *  - **Xem thử** chỉ đổi vùng xem thử bên phải. Vùng đó mang thuộc tính theme RIÊNG
 *    (`themeAttributes`), nên cả nhánh bên trong đổi token mà phần còn lại của app và
 *    theme đã lưu không bị động tới.
 *  - **Áp dụng** gọi `ThemeProvider`: đổi cả app và lưu vào localStorage, tải lại trang
 *    vẫn giữ.
 *
 * Vùng xem thử dựng bằng CHÍNH các component thật (Button, Card, ProgressBar…) chứ không
 * phải ảnh chụp, nên nó luôn đúng với giao diện thật — đổi một component là bản xem thử
 * đổi theo. Số liệu trong đó là dữ liệu minh hoạ và được ghi rõ như vậy.
 */
export function ThemeStudioPage(): JSX.Element {
  const t = useT();
  const toast = useToast();
  const { theme, mode, resolvedMode, systemDark, setTheme, setMode, reset } = useTheme();
  const [previewId, setPreviewId] = useState<ThemeId>(theme);
  const [previewMode, setPreviewMode] = useState<ResolvedMode>(resolvedMode);
  const previewRef = useRef<HTMLDivElement>(null);

  const preview = findTheme(previewId);
  const shownMode = preview.forcedMode ?? previewMode;

  const startPreview = (id: ThemeId): void => {
    setPreviewId(id);
    // Màn hẹp: vùng xem thử nằm dưới danh sách — đưa người dùng tới đó, nếu không bấm
    // "Xem thử" xong chẳng thấy gì thay đổi trong khung nhìn.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const apply = (id: ThemeId): void => {
    const target = findTheme(id);
    setTheme(id);
    /*
      Áp dụng đúng thứ đang thấy: xem thử ở chế độ tối thì áp dụng cũng tối. Chế độ
      người dùng đang để "theo hệ thống" mà trùng với chế độ xem thử thì giữ nguyên
      "theo hệ thống" — không lặng lẽ khoá cứng một chế độ họ không hề chọn.
    */
    if (!target.forcedMode && id === previewId && previewMode !== resolveMode(id, mode, systemDark)) {
      setMode(previewMode);
    }
    setPreviewId(id);
    toast.success(t('Đã áp dụng giao diện {name}', { name: t(target.name) }));
  };

  const resetToDefault = (): void => {
    reset();
    setPreviewId(DEFAULT_THEME);
    setPreviewMode(systemDark ? 'dark' : 'light');
    toast.success(t('Đã khôi phục giao diện mặc định'));
  };

  const isDefault = theme === DEFAULT_THEME && mode === 'system';

  return (
    <div>
      <PageHeader
        title={t('Theme Studio')}
        description={t('Xem trước và chọn giao diện cho Enghabit. Xem thử không đổi giao diện đang dùng cho tới khi bạn bấm Áp dụng.')}
        action={
          <Button variant="secondary" icon={RotateCcw} onClick={resetToDefault} disabled={isDefault}>
            {t('Khôi phục mặc định')}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        {/* Danh sách theme */}
        <div>
          <SectionTitle>{t('Giao diện')}</SectionTitle>
          <ul className="space-y-3">
            {THEMES.map((item) => (
              <li key={item.id}>
                <ThemeOption
                  theme={item}
                  applied={item.id === theme}
                  previewing={item.id === previewId}
                  onPreview={() => startPreview(item.id)}
                  onApply={() => apply(item.id)}
                />
              </li>
            ))}
          </ul>
        </div>

        {/* Vùng xem thử — dính trên màn rộng để luôn thấy trong lúc lướt danh sách */}
        <div ref={previewRef} className="scroll-mt-20 lg:sticky lg:top-20 lg:self-start">
          <SectionTitle
            action={
              <ModeSwitch
                value={shownMode}
                locked={Boolean(preview.forcedMode)}
                onChange={setPreviewMode}
              />
            }
          >
            {t('Xem thử: {name}', { name: t(preview.name) })}
          </SectionTitle>

          <div
            {...themeAttributes(previewId, shownMode)}
            className="theme-scope overflow-hidden rounded-2xl border border-line p-3 shadow-card sm:p-4"
          >
            <ThemeDemo />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            {previewId === theme ? (
              <Badge tone="green" icon={Check}>
                {t('Đang dùng giao diện này')}
              </Badge>
            ) : (
              <Button icon={Check} onClick={() => apply(previewId)}>
                {t('Áp dụng {name}', { name: t(preview.name) })}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeOption({
  theme,
  applied,
  previewing,
  onPreview,
  onApply,
}: {
  theme: ThemeDefinition;
  applied: boolean;
  previewing: boolean;
  onPreview: () => void;
  onApply: () => void;
}): JSX.Element {
  const t = useT();

  return (
    <div
      className={`ui-lift flex gap-4 rounded-xl border bg-surface p-3 shadow-card sm:p-4 ${
        previewing ? 'border-brand ring-2 ring-brand/30' : 'border-line'
      }`}
    >
      <ThemeThumbnail id={theme.id} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="font-semibold text-content">{t(theme.name)}</p>
          {applied && <Badge tone="green">{t('Đang dùng')}</Badge>}
          {previewing && !applied && <Badge tone="brand">{t('Đang xem thử')}</Badge>}
        </div>
        <p className="mt-0.5 text-xs text-content-muted">{t(theme.description)}</p>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <Button variant="secondary" size="sm" icon={Eye} onClick={onPreview} aria-pressed={previewing}>
            {t('Xem thử')}
          </Button>
          <Button size="sm" icon={Check} onClick={onApply} disabled={applied}>
            {applied ? t('Đã áp dụng') : t('Áp dụng')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Ảnh thu nhỏ của một theme — dựng bằng token thật của chính theme đó (nền, thẻ, nút,
 * linh vật) chứ không phải ảnh tĩnh, nên không bao giờ lệch với theme thật.
 */
export function ThemeThumbnail({ id, className = '' }: { id: ThemeId; className?: string }): JSX.Element {
  const definition = findTheme(id);
  const mode = definition.forcedMode ?? 'light';

  return (
    <div
      {...themeAttributes(id, mode)}
      className={`theme-scope relative flex h-24 w-28 shrink-0 gap-1.5 overflow-hidden rounded-xl border border-line p-1.5 sm:w-32 ${className}`}
      aria-hidden
    >
      {/* Thanh điều hướng thu nhỏ */}
      <div className="app-sidebar flex w-4 flex-col gap-1 rounded-md bg-page pt-1">
        <span className="mx-auto h-1.5 w-1.5 rounded-full bg-brand" />
        <span className="mx-auto h-1 w-2 rounded-full bg-line-strong" />
        <span className="mx-auto h-1 w-2 rounded-full bg-line-strong" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="welcome-banner flex flex-1 items-center justify-between rounded-lg border border-line px-1.5">
          <span className="space-y-1">
            <span className="block h-1.5 w-8 rounded-full bg-content/70" />
            <span className="block h-1 w-6 rounded-full bg-content/30" />
          </span>
          <ChibiMascot mood="happy" size="2xs" />
        </div>
        <div className="flex gap-1.5">
          <span className="h-6 flex-1 rounded-lg border border-line bg-surface shadow-card" />
          <span className="h-6 flex-1 rounded-lg border border-line bg-surface shadow-card" />
        </div>
        <span className="h-2 w-12 rounded-full bg-brand" />
      </div>
    </div>
  );
}

function ModeSwitch({
  value,
  locked,
  onChange,
}: {
  value: ResolvedMode;
  /** Theme ép chế độ (Chibi Dark) — chỉ hiện, không đổi được. */
  locked: boolean;
  onChange: (mode: ResolvedMode) => void;
}): JSX.Element {
  const t = useT();
  const options: { value: ResolvedMode; icon: typeof Sun; label: string }[] = [
    { value: 'light', icon: Sun, label: 'Sáng' },
    { value: 'dark', icon: Moon, label: 'Tối' },
  ];

  return (
    <div className="flex gap-0.5 rounded-lg border border-line-page p-0.5" role="radiogroup" aria-label={t('Chế độ xem thử')}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={locked && !active}
            onClick={() => onChange(option.value)}
            className={`ui-press inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
              active ? 'bg-brand text-on-brand' : 'text-on-page-muted hover:text-on-page'
            }`}
          >
            <option.icon className="h-3.5 w-3.5" aria-hidden />
            {t(option.label)}
          </button>
        );
      })}
    </div>
  );
}

/** Thẻ của vùng xem thử — cùng dáng với `Card` nhưng đệm gọn hơn cho khung nhỏ. */
function DemoCard({ className = '', children }: { className?: string; children: ReactNode }): JSX.Element {
  return <div className={`rounded-xl border border-line bg-surface p-4 shadow-card ${className}`}>{children}</div>;
}

const DEMO_MOODS: MascotMood[] = ['welcome', 'happy', 'learning', 'thinking', 'encouraging', 'celebrating', 'sleeping'];

/**
 * Nội dung của vùng xem thử: một màn tổng quan thu nhỏ đủ các thành phần chính — băng
 * chào, chỉ số, tiến độ, câu trắc nghiệm, nút, nhãn, ô nhập và bộ biểu cảm linh vật.
 *
 * Lưới `.demo-grid` (index.css) đổi bố cục theo theme đúng như trang Tổng quan thật:
 * Bento thành ô to ô nhỏ, các theme khác xếp hai cột.
 */
function ThemeDemo(): JSX.Element {
  const t = useT();
  const [chosen, setChosen] = useState<number | null>(1);
  const options = ['to forget', 'to remember', 'to borrow', 'to arrive'];

  return (
    <div className="demo-grid">
      <section className="demo-welcome welcome-banner relative overflow-hidden rounded-2xl border border-line p-4 shadow-card">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-brand-strong">{t('Chào buổi sáng')}</p>
            <p className="text-lg font-bold text-content">{t('Xin chào, {name}', { name: 'Linh' })}</p>
            <p className="mt-0.5 text-xs text-content-soft">
              {t('Tuyệt lắm! Chuỗi {n} ngày của bạn đã được giữ cho hôm nay.', { n: 12 })}
            </p>
          </div>
          <ChibiMascot mood="welcome" size="sm" />
        </div>
      </section>

      <DemoCard className="demo-streak">
        <p className="flex items-center gap-1.5 text-xs text-content-muted">
          <Flame className="h-3.5 w-3.5 text-accent" aria-hidden />
          {t('Chuỗi hiện tại')}
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums text-content">
          12 <span className="text-sm font-medium text-content-muted">{t('ngày')}</span>
        </p>
        <p className="mt-1 text-xs font-semibold text-success">{t('Hôm nay đã được tính')}</p>
      </DemoCard>

      <DemoCard className="demo-ring flex items-center gap-3">
        <ProgressRing percent={68} size={64} stroke={7} label={t('Tiến độ lên cấp')}>
          <span className="text-sm">68%</span>
        </ProgressRing>
        <div>
          <p className="flex items-center gap-1 text-sm font-semibold text-content">
            <Sparkles className="h-3.5 w-3.5 text-brand-strong" aria-hidden />
            {t('Cấp {n}', { n: 7 })}
          </p>
          <p className="text-xs text-content-muted">{t('{n} XP', { n: 1240 })}</p>
        </div>
      </DemoCard>

      <DemoCard className="demo-goal">
        <p className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-content">
          <Target className="h-4 w-4 text-brand-strong" aria-hidden />
          {t('Tiến độ mục tiêu')}
        </p>
        <div className="space-y-2.5">
          <ProgressBar percent={70} label={t('Mục tiêu minh hoạ')} />
          <ProgressBar percent={100} done label={t('Mục tiêu minh hoạ')} />
        </div>
      </DemoCard>

      <DemoCard className="demo-quiz">
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-content-muted">
          {t('Chọn nghĩa đúng')}
        </p>
        <p className="mt-1 text-center text-2xl font-bold text-content">ghi nhớ</p>
        <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {options.map((option, index) => (
            <button
              key={option}
              type="button"
              onClick={() => setChosen(index)}
              className={`ui-press rounded-xl border-2 px-3 py-2 text-left text-sm ${
                chosen === index
                  ? index === 1
                    ? 'animate-pop border-success bg-success-soft text-success'
                    : 'animate-shake border-danger bg-danger-soft text-danger'
                  : 'border-line text-content-soft hover:border-line-strong'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </DemoCard>

      <DemoCard className="demo-controls">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm">{t('Học ngay')}</Button>
          <Button size="sm" variant="secondary">
            {t('Để sau')}
          </Button>
          <Badge tone="brand">{t('Mới')}</Badge>
          <Badge tone="green">{t('Đã xong')}</Badge>
          <Badge tone="amber">{t('Cần ôn')}</Badge>
        </div>
        <Input className="mt-3" placeholder={t('Tìm bộ thẻ…')} aria-label={t('Tìm bộ thẻ…')} />
      </DemoCard>

      <DemoCard className="demo-mascots">
        <p className="mb-2 text-sm font-semibold text-content">{t('Linh vật')}</p>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {DEMO_MOODS.map((mood) => (
            <li key={mood} className="flex flex-col items-center gap-1 text-center">
              <ChibiMascot mood={mood} size="sm" />
              <span className="text-xs leading-tight text-content-muted">{t(MASCOT_MOOD_LABELS[mood])}</span>
            </li>
          ))}
        </ul>
      </DemoCard>

      <p className="demo-note text-center text-xs text-content-muted">{t('Số liệu trong khung này là dữ liệu minh hoạ.')}</p>
    </div>
  );
}
