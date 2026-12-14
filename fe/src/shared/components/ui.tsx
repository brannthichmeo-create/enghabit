import { Eye, EyeOff, Loader2, RotateCcw, type LucideIcon } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';
import { CONTROL_CLASS } from './control-class';
import { useT } from '../i18n/language';
import { ChibiMascot, type MascotMood } from './ChibiMascot';

/**
 * Bộ UI cơ bản dùng chung cho mọi feature.
 * Đặt ở shared/ vì dùng ở >= 2 feature — không copy style vào từng feature.
 *
 * Các class `ui-button`, `ui-control`, `ui-badge` không mang style nào: chúng là móc để
 * theme đổi dáng control bằng CSS (vd viền đậm của Neo Brutal) mà component không phải
 * rẽ nhánh theo tên theme.
 */

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  // Rê chuột thì nền SÁNG lên (brand-hover), không đậm xuống brand-strong: chữ on-brand
  // tối trên brand-strong chỉ còn 1.97:1 ở chế độ sáng.
  primary: 'bg-brand text-on-brand hover:bg-brand-hover shadow-sm hover:shadow-md',
  secondary: 'bg-surface text-content-soft border border-line hover:bg-sunken',
  danger: 'bg-danger text-on-fill hover:bg-danger/85',
  ghost: 'text-content-muted hover:bg-sunken hover:text-content',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'px-2.5 py-1.5 text-xs gap-1.5',
  md: 'px-4 py-2 text-sm gap-2',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  /** Hiện spinner và khoá nút — dùng khi mutation đang chạy. */
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  loading = false,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps): JSX.Element {
  return (
    <button
      {...props}
      disabled={disabled ?? loading}
      className={`ui-press ui-button ui-button-${variant} inline-flex items-center justify-center rounded-lg font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden />
      )}
      {children}
    </button>
  );
}

export function Card({
  children,
  className = '',
  interactive = false,
}: {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}): JSX.Element {
  return (
    <div
      className={`rounded-xl border border-line bg-surface p-5 shadow-card ${interactive ? 'ui-lift' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}): JSX.Element {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-on-page">{title}</h1>
        {description && <p className="mt-1 text-sm text-on-page-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }): JSX.Element {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-on-page-muted">{children}</h2>
      {action}
    </div>
  );
}

/** Dấu `*` đỏ sau nhãn của trường bắt buộc — màu cố định, không theo theme. */
export function RequiredMark(): JSX.Element {
  const t = useT();
  return (
    <span className="required-mark ml-0.5" aria-label={t('bắt buộc')} title={t('Bắt buộc')}>
      *
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  required = false,
  children,
}: {
  label: string;
  hint?: string;
  /** Trường bắt buộc: thêm dấu `*` đỏ sau nhãn. */
  required?: boolean;
  /**
   * Lỗi của riêng ô này, hiện ngay dưới nó.
   *
   * Có lỗi thì THAY chỗ của `hint`: hai dòng chữ nhỏ chồng nhau dưới một ô nhập khiến
   * người đọc phải tự đoán dòng nào là thứ cần sửa.
   */
  error?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <label className="block">
      <span className="text-sm font-medium text-content-soft">
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-danger" role="alert">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1 block text-xs text-content-muted">{hint}</span>
      )}
    </label>
  );
}


/**
 * Đếm ký tự cho ô có `maxLength`. Ô có `value` thì đếm theo nó; ô không điều khiển thì
 * tự giữ độ dài theo sự kiện gõ.
 */
function useCharCount(
  value: InputHTMLAttributes<HTMLInputElement>['value'],
  defaultValue: InputHTMLAttributes<HTMLInputElement>['defaultValue'],
): [number, (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void] {
  const [typed, setTyped] = useState(() => String(defaultValue ?? '').length);
  const length = value !== undefined && value !== null ? String(value).length : typed;
  return [length, (event) => setTyped(event.target.value.length)];
}

/** Dòng `12/120` dưới ô nhập. Đỏ khi chạm trần. */
export function CharCount({ length, max }: { length: number; max: number }): JSX.Element {
  return (
    <span
      className={`mt-1 block text-right text-xs tabular-nums ${length >= max ? 'text-danger' : 'text-content-muted'}`}
    >
      {length}/{max}
    </span>
  );
}

interface CountProps {
  /** Hiện bộ đếm ký tự khi có `maxLength`. Tắt cho ô tìm kiếm, ô mã, ô số. */
  showCount?: boolean;
}

export function Input({
  showCount = true,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & CountProps): JSX.Element {
  const [length, track] = useCharCount(props.value, props.defaultValue);
  const counted = showCount && props.maxLength !== undefined && props.type !== 'number';
  const input = (
    <input
      {...props}
      onChange={(event) => {
        track(event);
        props.onChange?.(event);
      }}
      className={`${CONTROL_CLASS} ${props.className ?? ''}`}
    />
  );
  if (!counted) return input;
  return (
    // `w-full min-w-0`: trong hàng flex, khối bọc co giãn y như ô nhập trần trước đây.
    <span className="block w-full min-w-0">
      {input}
      <CharCount length={length} max={props.maxLength as number} />
    </span>
  );
}

/**
 * Ô mật khẩu kèm nút hiện/ẩn.
 *
 * Gõ mù một chuỗi không đọc lại được là lý do phổ biến nhất khiến người dùng nhập sai
 * rồi phải gõ lại từ đầu — nhất là ô "nhập lại mật khẩu mới".
 *
 * Nút là `type="button"`: trong một `form`, nút không khai kiểu mặc định là `submit`,
 * nên bấm để xem mật khẩu sẽ gửi luôn cả biểu mẫu.
 *
 * Bản của màn đăng nhập (`features/auth/components/AuthField`) là một thứ khác: nó tự
 * vẽ cả nhãn và icon bên trái cho bố cục riêng của màn đó. Ô này chỉ là `Input`, dùng
 * bên trong `Field` như mọi ô khác của app.
 */
export function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  const t = useT();
  const [visible, setVisible] = useState(false);

  return (
    // `relative` bọc riêng ô nhập, không bọc cả `Field` — nút phải neo theo ô, nếu neo
    // theo cả khối thì nhãn và dòng gợi ý sẽ kéo nó lệch khỏi giữa ô.
    <span className="relative block">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        // Chừa chỗ bên phải cho nút, nếu không chữ dài sẽ chạy xuống dưới biểu tượng.
        className={`${CONTROL_CLASS} pr-10 ${props.className ?? ''}`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        // `mt-1.5` của CONTROL_CLASS đẩy ô xuống, nên tâm nút phải bù lại đúng chừng đó.
        className="absolute right-2 top-1/2 mt-[3px] -translate-y-1/2 rounded p-1.5 text-content-muted transition-colors hover:text-content-soft"
        aria-label={visible ? t('Ẩn mật khẩu') : t('Hiện mật khẩu')}
      >
        {/* Biểu tượng nói TRẠNG THÁI đang có, không nói hành động sắp xảy ra: mắt mở =
            đang hiện, mắt gạch chéo = đang ẩn. Mặc định là ẩn. */}
        {visible ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
      </button>
    </span>
  );
}

// Ô chọn tự dựng (danh sách theo theme, cả ô kể cả mũi tên đều bấm được) — xem Select.tsx.
export { Select } from './Select';

export function Textarea({
  showCount = true,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & CountProps): JSX.Element {
  const [length, track] = useCharCount(props.value, props.defaultValue);
  const textarea = (
    <textarea
      {...props}
      onChange={(event) => {
        track(event);
        props.onChange?.(event);
      }}
      className={`${CONTROL_CLASS} resize-y ${props.className ?? ''}`}
    />
  );
  if (!showCount || props.maxLength === undefined) return textarea;
  return (
    // `w-full min-w-0`: trong hàng flex, khối bọc co giãn y như ô nhập trần trước đây.
    <span className="block w-full min-w-0">
      {textarea}
      <CharCount length={length} max={props.maxLength} />
    </span>
  );
}

export function ErrorMessage({ children }: { children: ReactNode }): JSX.Element | null {
  if (!children) return null;
  return (
    <p className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-2 text-sm text-danger" role="alert">
      {children}
    </p>
  );
}

/**
 * Khối nội dung tải hỏng, kèm lối thoát.
 *
 * Khác `ErrorMessage` (một dòng chữ đỏ): dùng khi cả một thẻ/danh sách không có dữ liệu
 * để vẽ. Bắt buộc nói RÕ hỏng gì (`getErrorMessage`) và cho bấm thử lại — không có nút
 * này thì người dùng chỉ còn cách tải lại cả trang, và phần lớn sẽ bỏ đi thay vì làm vậy.
 *
 * Tuyệt đối không thay khối này bằng trạng thái rỗng: "chưa có gì" và "không tải được"
 * là hai chuyện khác nhau, gộp lại là nói dối người dùng.
 */
export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}): JSX.Element {
  const t = useT();

  return (
    <div
      className="rounded-lg border border-danger/40 bg-danger-soft px-3 py-4 text-center"
      role="alert"
    >
      <p className="text-sm text-danger">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" icon={RotateCcw} onClick={onRetry} className="mt-2.5">
          {t('Thử lại')}
        </Button>
      )}
    </div>
  );
}

/**
 * Trạng thái rỗng: linh vật Chibi kèm biểu tượng của nội dung đang thiếu.
 *
 * Linh vật làm khoảng trống bớt lạnh, còn biểu tượng (nằm trong bong bóng cạnh linh vật)
 * vẫn nói rõ CÁI GÌ đang rỗng — bỏ biểu tượng thì mọi trạng thái rỗng trông như nhau.
 * `mascot={false}` cho chỗ chật (trong ngăn kéo, bảng thả xuống) chỉ cần biểu tượng.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  mascot = 'thinking',
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  mascot?: MascotMood | false;
}): JSX.Element {
  return (
    <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-12 text-center">
      {mascot ? (
        <div className="relative mx-auto mb-3 w-fit">
          <ChibiMascot mood={mascot} size="md" />
          {Icon && (
            <span className="absolute -right-3 top-1 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface surface-solid shadow-sm">
              <Icon className="h-4 w-4 text-brand-strong" aria-hidden />
            </span>
          )}
        </div>
      ) : (
        Icon && (
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-sunken">
            <Icon className="h-5 w-5 text-content-muted" aria-hidden />
          </div>
        )
      )}
      <p className="font-medium text-content-soft">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-content-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/**
 * Khung xám thay cho chữ "Đang tải...".
 * Giữ đúng chỗ nội dung sắp hiện nên trang không bị nhảy layout khi dữ liệu về.
 */
export function Skeleton({ className = '' }: { className?: string }): JSX.Element {
  return <div className={`animate-pulse rounded-lg bg-sunken ${className}`} />;
}

export function SkeletonList({ rows = 3 }: { rows?: number }): JSX.Element {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-[86px] w-full" />
      ))}
    </div>
  );
}

type BadgeTone = 'slate' | 'green' | 'brand' | 'amber' | 'red';

const BADGE_TONES: Record<BadgeTone, string> = {
  slate: 'bg-sunken text-content-soft',
  green: 'bg-success-soft text-success',
  brand: 'bg-brand-soft text-brand-strong',
  amber: 'bg-accent-soft text-accent-ink',
  // Đối xứng với `green`: cùng cặp <màu>-soft làm nền và <màu> làm chữ. Cần cho các
  // trạng thái phủ định (bị từ chối, thất bại) — trước đây phải mượn tạm `amber`,
  // nhưng vàng nghĩa là "chú ý", không phải "bị bác".
  red: 'bg-danger-soft text-danger',
};

export function Badge({
  children,
  tone = 'slate',
  icon: Icon,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  icon?: LucideIcon;
}): JSX.Element {
  return (
    <span
      className={`ui-badge inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_TONES[tone]}`}
    >
      {Icon && <Icon className="h-3 w-3" aria-hidden />}
      {children}
    </span>
  );
}

/**
 * Thanh tiến độ dùng chung cho mục tiêu và tỷ lệ hoàn thành.
 *
 * `label` bắt buộc: không có nó, trình đọc màn hình chỉ thấy một ô vô danh. Phần trăm
 * thường đã hiện thành chữ ngay cạnh, nhưng chữ đó là một phần tử khác — không có gì
 * nối nó với thanh này, nên thanh phải tự khai tên và giá trị của mình.
 */
export function ProgressBar({
  percent,
  done = false,
  label,
}: {
  percent: number;
  done?: boolean;
  label: string;
}): JSX.Element {
  const clamped = Math.min(100, Math.max(0, percent));

  return (
    <div
      className="h-2 overflow-hidden rounded-full bg-sunken"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {/* `animate-bar-grow`: lần đầu hiện thì thanh chạy từ 0 lên, các lần đổi sau
          thì `transition` của `width` lo. */}
      <div
        className={`h-full origin-left animate-bar-grow rounded-full transition-[width] duration-500 ${done ? 'bg-success' : 'bg-brand'}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

/**
 * Công tắc bật/tắt.
 *
 * Thay cho nút chữ "Bật"/"Tắt" trước đây: nút chữ luôn mơ hồ ở chỗ nó ghi TRẠNG THÁI
 * HIỆN TẠI hay HÀNH ĐỘNG sẽ xảy ra khi bấm — người dùng phải đoán. Công tắc thì vị trí
 * núm nói lên trạng thái, không cần đọc chữ.
 *
 * Núm đặt bằng FLEX chứ không phải `absolute` thiếu `left`: trình duyệt đặt sẵn
 * `text-align: center` cho thẻ `button` và Tailwind preflight không ghi đè, nên một
 * phần tử `absolute` không khai báo `left` sẽ neo vào GIỮA track chứ không phải mép
 * trái. Cộng thêm phép dịch ngang, núm rơi hẳn ra ngoài track và biến mất.
 *
 * Màu núm đổi theo trạng thái để tương phản ở cả hai: trên nền thương hiệu dùng `on-brand`
 * (tối ở cả chế độ sáng lẫn tối — đúng cặp token mà bảng màu định nghĩa cho "thứ nằm
 * trên nền thương hiệu"), còn khi tắt thì track chìm nên núm lấy màu `line-control`.
 * Track luôn có viền để phân biệt được với nền thẻ ngay cả lúc tắt.
 *
 * Dùng ở cài đặt nhắc nhở và ở màn quản lý tính năng.
 */
export function Switch({
  checked,
  onChange,
  label,
  busy = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  /** Đọc cho trình đọc màn hình. Trạng thái bật/tắt đã nằm ở `aria-checked`. */
  label: string;
  busy?: boolean;
}): JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={busy}
      onClick={() => onChange(!checked)}
      className={`flex h-6 w-11 shrink-0 items-center rounded-full border px-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/20 ${
        checked ? 'border-brand bg-brand' : 'border-line-control bg-sunken'
      }`}
    >
      {/* Quãng chạy 18px = 44 (track) − 2 (viền) − 4 (đệm) − 20 (núm) */}
      <span
        className={`h-5 w-5 rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-[18px] bg-on-brand' : 'translate-x-0 bg-line-control'
        }`}
        aria-hidden
      />
    </button>
  );
}
