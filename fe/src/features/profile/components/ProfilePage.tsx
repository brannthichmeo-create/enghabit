import { useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  Flame,
  KeyRound,
  Layers,
  LayoutDashboard,
  Palette,
  Save,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { UserRole, changePasswordSchema, updateProfileSchema } from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import {
  Badge,
  Button,
  Card,
  ErrorMessage,
  Field,
  Input,
  PageHeader,
  PasswordInput,
  ProgressBar,
  Skeleton,
} from '../../../shared/components/ui';
import { Avatar } from '../../../shared/components/Sidebar';
import { useBreadcrumbTail } from '../../../shared/components/Breadcrumb';
import { AvatarPicker } from './AvatarPicker';
import { ProfileCoverBanner, ProfileCoverControls } from './ProfileCover';
import { ThemeThumbnail } from './ThemeStudioPage';
import { useTheme } from '../../../shared/theme/ThemeProvider';
import { findTheme } from '../../../shared/theme/themes';
import { EquippedMascot } from '../../shop/components/EquippedMascot';
import { useToast } from '../../../shared/components/Toast';
import { useCurrentUser } from '../../auth/auth.store';
import { useChangePassword, useMyCover, useUpdateProfile } from '../profile.hooks';
import { useLevel, useStatsSummary, useStreak } from '../../statistics/statistics.hooks';
import { ReminderSettings } from '../../notifications/components/ReminderSettings';
import { useLocale, useT } from '../../../shared/i18n/language';

/**
 * Trang cá nhân: thẻ hồ sơ ở trên cùng, bên dưới là các MỤC riêng biệt — Tổng quan,
 * Thông tin cá nhân, Bảo mật, Giao diện, Nhắc nhở — mỗi lúc chỉ hiện một mục.
 *
 * Trước đây mọi thứ xếp chồng trên một trang dài: muốn đổi giờ nhắc phải cuộn qua hai
 * biểu mẫu không liên quan, và không nhìn ra trang có những chức năng gì. Giờ thanh mục
 * liệt kê đủ các chức năng ngay từ đầu, bấm vào mục nào chỉ thấy đúng mục đó.
 *
 * Mục đang xem nằm trên URL (`?tab=security`), không nằm trong state — để gửi được liên
 * kết thẳng tới một mục (trang Thông báo trỏ tới `?tab=reminders`) và để tải lại trang
 * không bị đá về Tổng quan. Liên kết cũ `/profile#nhac-nho` vẫn mở đúng mục Nhắc nhở.
 *
 * Đây là trang DÙNG CHUNG cho hai vai trò, nên phải tự lọc: quản trị viên vận hành
 * hệ thống chứ không đi học, họ không có cấp độ, XP, chuỗi ngày hay nhắc nhở học tập
 * (xem CLAUDE.md > Chức năng cho quản trị viên). Hiện những số đó cho admin thì lúc
 * nào cũng là 0 — vừa vô nghĩa vừa làm người xem tưởng hệ thống đếm sai.
 */

type SectionKey = 'overview' | 'info' | 'security' | 'appearance' | 'reminders';

interface SectionDef {
  key: SectionKey;
  icon: LucideIcon;
  label: string;
  description: string;
  /** Mô tả riêng cho quản trị viên, khi nội dung mục khác với người học. */
  adminDescription?: string;
  /** Chỉ người học có mục này. */
  learnerOnly?: boolean;
}

/** Nhãn để nguyên tiếng Việt tại đây và dịch ở chỗ hiển thị (xem CLAUDE.md > Ngôn ngữ). */
const SECTIONS: SectionDef[] = [
  {
    key: 'overview',
    icon: LayoutDashboard,
    label: 'Tổng quan',
    description: 'Điểm, chuỗi ngày và hoạt động của bạn',
    adminDescription: 'Lối tắt tới các khu quản trị',
  },
  { key: 'info', icon: UserRound, label: 'Thông tin cá nhân', description: 'Họ tên, email và múi giờ' },
  { key: 'security', icon: ShieldCheck, label: 'Bảo mật', description: 'Đổi mật khẩu đăng nhập' },
  { key: 'appearance', icon: Palette, label: 'Giao diện', description: 'Chủ đề màu và Theme Studio' },
  {
    key: 'reminders',
    icon: Bell,
    label: 'Nhắc nhở',
    description: 'Giờ nhắc học và các loại cảnh báo',
    learnerOnly: true,
  },
];

/** Mục hợp lệ cho vai trò đang đăng nhập; lạ hoặc không được phép thì về Tổng quan. */
function parseSection(value: string | null, isLearner: boolean): SectionKey {
  const found = SECTIONS.find((section) => section.key === value);
  if (!found || (found.learnerOnly && !isLearner)) return 'overview';
  return found.key;
}

export function ProfilePage(): JSX.Element {
  const t = useT();
  const user = useCurrentUser();
  const isLearner = user?.role !== UserRole.ADMIN;
  const [params, setParams] = useSearchParams();
  const { hash } = useLocation();

  // `#nhac-nho` là liên kết cũ của trang Thông báo, giữ để dấu trang cũ không gãy.
  const section = parseSection(params.get('tab') ?? (hash === '#nhac-nho' ? 'reminders' : null), isLearner);
  const sections = SECTIONS.filter((item) => isLearner || !item.learnerOnly);
  const current = sections.find((item) => item.key === section) ?? sections[0]!;

  // Tổng quan là mục mặc định nên không cần cấp breadcrumb thứ hai.
  useBreadcrumbTail(section === 'overview' ? null : t(current.label));

  // `replace`: đổi mục không chồng thêm lịch sử — Quay lại phải rời trang cá nhân.
  const selectSection = (key: SectionKey): void => {
    setParams(key === 'overview' ? {} : { tab: key }, { replace: true });
  };

  return (
    <div>
      <PageHeader
        title={t('Trang cá nhân')}
        description={
          isLearner ? t('Thông tin tài khoản và tiến độ học tập') : t('Thông tin tài khoản quản trị')
        }
      />

      <ProfileHeader isLearner={isLearner} />

      {/*
        Màn rộng: thanh mục dọc bên trái, nội dung bên phải. Màn hẹp: thanh mục thành
        hàng ngang cuộn được nằm trên nội dung — năm mục không vừa bề ngang điện thoại.
      */}
      <div className="mt-6 grid gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        <SectionNav sections={sections} active={section} onSelect={selectSection} />

        <div
          role="tabpanel"
          id={`profile-panel-${section}`}
          aria-labelledby={`profile-tab-${section}`}
          className="min-w-0"
        >
          <SectionHeading
            icon={current.icon}
            title={t(current.label)}
            description={t(!isLearner && current.adminDescription ? current.adminDescription : current.description)}
          />

          {/* `key` để mục mới hiện ra bằng hiệu ứng mờ dần thay vì thay chữ tại chỗ. */}
          <div key={section} className="animate-fade-in">
            {section === 'overview' && (isLearner ? <LearnerOverview /> : <AdminShortcuts />)}
            {section === 'info' && <ProfileForm />}
            {section === 'security' && <PasswordForm />}
            {section === 'appearance' && <AppearanceCard />}
            {/*
              Cài đặt nhắc nhở ở đây chứ không ở trang Thông báo: giờ nhắc gắn với múi giờ
              của tài khoản, và đây là chỗ chứa mọi thiết lập tài khoản. Trang Thông báo
              chỉ để đọc. Chỉ người học có mục này — nội dung nhắc là "hôm nay bạn chưa
              học", vô nghĩa với tài khoản quản trị.
            */}
            {section === 'reminders' && isLearner && <ReminderSettings />}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Thẻ hồ sơ, bố cục kiểu Zalo: ảnh bìa trải ngang trên cùng, avatar tròn đè lên mép dưới
 * ảnh bìa ở giữa, tên và thông tin căn giữa bên dưới; linh vật ở góc phải; thanh lên cấp
 * ở đáy thẻ.
 */
function ProfileHeader({ isLearner }: { isLearner: boolean }): JSX.Element {
  const t = useT();
  const locale = useLocale();
  const user = useCurrentUser();
  // Không gọi API của người học khi là admin — gọi rồi bỏ đi chỉ tốn request và làm
  // log server nhiễu (cùng cách làm với Sidebar và QuickStats).
  const level = useLevel(isLearner);
  const cover = useMyCover();

  return (
    <Card className="overflow-hidden !p-0">
      <ProfileCoverBanner src={cover.src} alt={t('Ảnh bìa')}>
        {user && <ProfileCoverControls hasCover={cover.hasCover} />}
      </ProfileCoverBanner>

      {/*
        `flex flex-col`: margin âm của hàng avatar KHÔNG collapse ra khối cha — collapse thì
        cả khối (và linh vật `top-3`) bị kéo lên đè ảnh bìa, che mất nút đổi ảnh bìa.
      */}
      <div className="relative flex flex-col px-5 pb-5">
        {/*
          Kéo avatar lên nửa chiều cao để đè lên mép ảnh bìa. Hàng này rộng hết thẻ nên
          `pointer-events-none` — không thì phần trống hai bên avatar nuốt mất cú bấm vào
          nút ảnh bìa nằm bên dưới; chỉ riêng avatar nhận bấm.
        */}
        <div className="pointer-events-none -mt-12 flex justify-center sm:-mt-14">
          <div className="pointer-events-auto">
            {user ? <AvatarPicker user={user} /> : <Avatar name="?" size="xl" />}
          </div>
        </div>

        <div className="mt-3 text-center">
          <h2 className="flex flex-wrap items-center justify-center gap-2 text-xl font-bold text-content">
            {user?.name}
            {!isLearner && <Badge tone="brand">{t('Quản trị viên')}</Badge>}
            {isLearner && level.data && <Badge tone="brand" icon={Sparkles}>{t('Cấp {n}', { n: level.data.level })}</Badge>}
          </h2>
          <p className="text-sm text-content-muted">{user?.email}</p>
          <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-content-muted">
            {user?.createdAt && (
              <span className="flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                {t('Tham gia từ {date}', { date: new Date(user.createdAt).toLocaleDateString(locale) })}
              </span>
            )}
            {user?.publicId && <span className="font-mono">{t('Mã người dùng: {id}', { id: user.publicId })}</span>}
          </div>
        </div>

        {/*
          Linh vật: góc phải ngang hàng avatar trên màn rộng; màn hẹp không đủ chỗ hai bên
          avatar nên xuống dưới, căn giữa. Quản trị viên không có vật phẩm nên KHÔNG gọi API.
        */}
        <div className="mt-3 flex justify-center sm:absolute sm:right-5 sm:top-3 sm:mt-0">
          <EquippedMascot size="lg" enabled={isLearner} />
        </div>
      </div>

      {isLearner && level.data && (
        <div className="border-t border-line px-5 py-4">
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex items-center gap-1.5 text-content-soft">
              <Sparkles className="h-3.5 w-3.5 text-brand-strong" aria-hidden />
              {t('Cấp {from} → {to}', { from: level.data.level, to: level.data.level + 1 })}
            </span>
            <span className="tabular-nums text-content-muted">
              {t('còn {n} XP', { n: level.data.xpToNextLevel })}
            </span>
          </div>
          <ProgressBar
            percent={level.data.progressPercent}
            label={t('Tiến độ lên cấp {n}', { n: level.data.level + 1 })}
          />
        </div>
      )}
    </Card>
  );
}

/**
 * Thanh chọn mục. Dọc trên màn rộng (kèm mô tả ngắn dưới mỗi nhãn để người dùng biết
 * mục chứa gì trước khi bấm), ngang và chỉ có nhãn trên màn hẹp.
 */
function SectionNav({
  sections,
  active,
  onSelect,
}: {
  sections: SectionDef[];
  active: SectionKey;
  onSelect: (key: SectionKey) => void;
}): JSX.Element {
  const t = useT();
  const user = useCurrentUser();
  const isLearner = user?.role !== UserRole.ADMIN;

  return (
    <div
      role="tablist"
      aria-label={t('Mục cài đặt')}
      className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface p-1.5 shadow-card lg:sticky lg:top-20 lg:flex-col lg:overflow-visible"
    >
      {sections.map((item) => {
        const selected = item.key === active;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            id={`profile-tab-${item.key}`}
            aria-selected={selected}
            aria-controls={`profile-panel-${item.key}`}
            onClick={() => onSelect(item.key)}
            className={`flex shrink-0 items-start gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition lg:whitespace-normal ${
              selected ? 'bg-brand-soft text-brand-strong' : 'text-content-soft hover:bg-sunken hover:text-content'
            }`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="min-w-0">
              <span className={`block ${selected ? 'font-semibold' : 'font-medium'}`}>{t(item.label)}</span>
              <span className="hidden text-xs font-normal text-content-muted lg:block">
                {t(!isLearner && item.adminDescription ? item.adminDescription : item.description)}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Tiêu đề của mục đang xem — nằm trên nền hệ thống nên dùng bộ token `on-page`. */
function SectionHeading({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
}): JSX.Element {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-brand-soft">
        <Icon className="h-4 w-4 text-brand-strong" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold text-on-page">{title}</h2>
        <p className="text-sm text-on-page-muted">{description}</p>
      </div>
    </div>
  );
}

/** Mục Tổng quan của người học: bốn con số tiến độ. */
function LearnerOverview(): JSX.Element {
  const t = useT();
  const level = useLevel(true);
  const streak = useStreak(true);
  const summary = useStatsSummary('month', true);

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Stat icon={Sparkles} label={t('Tổng điểm')} value={level.data ? `${level.data.xp}` : null} unit="XP" />
      <Stat
        icon={Flame}
        label={t('Chuỗi hiện tại')}
        value={streak.data ? `${streak.data.currentStreak}` : null}
        unit={t('ngày')}
      />
      <Stat
        icon={Award}
        label={t('Kỷ lục')}
        value={streak.data ? `${streak.data.longestStreak}` : null}
        unit={t('ngày')}
      />
      <Stat
        icon={Layers}
        label={t('Hoạt động tháng này')}
        value={
          summary.data ? String(Object.values(summary.data.totals).reduce((sum, n) => sum + n, 0)) : null
        }
      />
    </div>
  );
}

/**
 * Giao diện đang dùng, kèm lối vào Theme Studio. Dùng chung cho hai vai trò: chọn giao
 * diện là cài đặt của tài khoản trên máy này, không phải tính năng học.
 */
function AppearanceCard(): JSX.Element {
  const t = useT();
  const { theme } = useTheme();
  const current = findTheme(theme);

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-4">
        <ThemeThumbnail id={theme} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-content">{t('Đang dùng: {name}', { name: t(current.name) })}</p>
          <p className="mt-0.5 text-sm text-content-muted">{t(current.description)}</p>
        </div>
        <Link
          to="/profile/theme-studio"
          className="ui-press ui-button inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-on-brand shadow-sm hover:bg-brand-hover"
        >
          <Palette className="h-4 w-4" aria-hidden />
          {t('Mở Theme Studio')}
        </Link>
      </div>
    </Card>
  );
}

/**
 * Mục Tổng quan của quản trị viên. Họ vào trang này chỉ để sửa thông tin tài khoản,
 * nhưng để trống mục này thì trang trông như bị hỏng — thay bằng lối tắt tới đúng bốn
 * khu họ dùng.
 */
function AdminShortcuts(): JSX.Element {
  const t = useT();

  const items: { to: string; icon: LucideIcon; label: string }[] = [
    { to: '/admin', icon: LayoutDashboard, label: 'Tổng quan hệ thống' },
    { to: '/admin/users', icon: Users, label: 'Quản lý tài khoản' },
    { to: '/admin/access', icon: Activity, label: 'Lượt truy cập' },
    { to: '/admin/content', icon: BookOpen, label: 'Nội dung học tập' },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <Link key={item.to} to={item.to}>
          <Card interactive className="h-full">
            <span className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft">
                <item.icon className="h-4 w-4 text-brand-strong" aria-hidden />
              </span>
              <span className="text-sm font-medium text-content">{t(item.label)}</span>
            </span>
          </Card>
        </Link>
      ))}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  unit,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  unit?: string;
}): JSX.Element {
  if (value === null) return <Skeleton className="h-[88px] w-full" />;

  return (
    <Card>
      <span className="flex items-center gap-1.5 text-sm text-content-muted">
        <Icon className="h-4 w-4" aria-hidden />
        {label}
      </span>
      <p className="mt-1 text-2xl font-bold tabular-nums text-content">
        {value}
        {unit && <span className="ml-1 text-base font-medium text-content-muted">{unit}</span>}
      </p>
    </Card>
  );
}

/**
 * Hai tên múi giờ có trỏ về cùng một nơi không.
 *
 * So sánh chuỗi là không đủ: "Asia/Saigon" và "Asia/Ho_Chi_Minh" là cùng một
 * múi giờ, chỉ khác tên cũ/mới. So chuỗi sẽ báo lệch giả và khiến người dùng đi
 * "sửa" thứ vốn không hỏng. So bằng độ lệch giờ thực tế mới đúng.
 */
function sameZone(a: string, b: string): boolean {
  if (a === b) return true;
  try {
    const now = new Date();
    const format = (tz: string): string =>
      new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(now);
    return format(a) === format(b);
  } catch {
    // Tên múi giờ không hợp lệ thì coi như khác nhau để người dùng còn sửa được
    return false;
  }
}

/** Sửa tên hiển thị và múi giờ. Tiêu đề do `SectionHeading` vẽ, thẻ không lặp lại. */
function ProfileForm(): JSX.Element {
  const t = useT();
  const user = useCurrentUser();
  const toast = useToast();
  const update = useUpdateProfile();
  const [name, setName] = useState(user?.name ?? '');
  const [error, setError] = useState<string | null>(null);

  const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezoneMismatch = user?.timezone ? !sameZone(user.timezone, browserTimezone) : false;

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setError(null);

    const parsed = updateProfileSchema.safeParse({ name });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('Dữ liệu không hợp lệ'));
      return;
    }

    update.mutate(parsed.data, {
      onSuccess: () => toast.success(t('Đã lưu thông tin')),
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  return (
    <Card className="max-w-2xl">
      <form noValidate onSubmit={submit} className="space-y-4">
        <ErrorMessage>{error}</ErrorMessage>

        <Field label={t('Họ tên')}>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>

        <Field label="Email" hint={t('Không đổi được email sau khi đăng ký')}>
          <Input value={user?.email ?? ''} disabled />
        </Field>

        <Field
          label={t('Múi giờ')}
          hint={t('Quyết định mốc kết thúc một ngày học, ảnh hưởng tới chuỗi ngày và thống kê')}
        >
          <Input value={user?.timezone ?? ''} disabled />
        </Field>

        {/* Đi du lịch hay chuyển chỗ ở thì múi giờ lệch, mà lệch thì streak tính sai ngày */}
        {timezoneMismatch && (
          <div className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-2.5 text-sm text-accent-ink">
            {t('Trình duyệt đang ở múi giờ')}<strong>{browserTimezone}</strong>{t(', khác với cài đặt tài khoản.')}
            <button
              type="button"
              onClick={() =>
                update.mutate(
                  { timezone: browserTimezone },
                  {
                    onSuccess: () => toast.success(t('Đã cập nhật múi giờ')),
                    onError: (e) => toast.error(getErrorMessage(e)),
                  },
                )
              }
              className="ml-1 font-semibold underline"
            >
              {t('Cập nhật theo trình duyệt')}
            </button>
          </div>
        )}

        <Button type="submit" icon={Save} loading={update.isPending}>
          {t('Lưu thay đổi')}
        </Button>
      </form>
    </Card>
  );
}

/** Đổi mật khẩu. Tiêu đề do `SectionHeading` vẽ, thẻ không lặp lại. */
function PasswordForm(): JSX.Element {
  const t = useT();
  const toast = useToast();
  const change = useChangePassword();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    setError(null);

    if (form.newPassword !== form.confirm) {
      setError(t('Mật khẩu mới nhập lại không khớp'));
      return;
    }

    const parsed = changePasswordSchema.safeParse({
      currentPassword: form.currentPassword,
      newPassword: form.newPassword,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? t('Dữ liệu không hợp lệ'));
      return;
    }

    change.mutate(parsed.data, {
      onSuccess: () => {
        toast.success(t('Đã đổi mật khẩu'));
        setForm({ currentPassword: '', newPassword: '', confirm: '' });
      },
      onError: (e) => toast.error(getErrorMessage(e)),
    });
  };

  return (
    <Card className="max-w-2xl">
      <form noValidate onSubmit={submit} className="space-y-4">
        <ErrorMessage>{error}</ErrorMessage>

        <Field label={t('Mật khẩu hiện tại')}>
          <PasswordInput
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            autoComplete="current-password"
          />
        </Field>

        <Field label={t('Mật khẩu mới')} hint={t('Ít nhất 8 ký tự, gồm cả chữ và số')}>
          <PasswordInput
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            autoComplete="new-password"
          />
        </Field>

        <Field label={t('Nhập lại mật khẩu mới')}>
          <PasswordInput
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            autoComplete="new-password"
          />
        </Field>

        <p className="text-xs text-content-muted">
          {t('Đổi mật khẩu sẽ đăng xuất tài khoản này khỏi mọi thiết bị khác.')}
        </p>

        <Button type="submit" icon={KeyRound} loading={change.isPending}>
          {t('Đổi mật khẩu')}
        </Button>
      </form>
    </Card>
  );
}
