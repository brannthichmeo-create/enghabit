import { Check, ChevronDown } from 'lucide-react';
import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import type {
  ChangeEvent,
  KeyboardEvent as ReactKeyboardEvent,
  OptionHTMLAttributes,
  ReactElement,
  ReactNode,
  SelectHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { CONTROL_CLASS } from './control-class';

/**
 * Ô chọn của cả app — thay `<select>` gốc của trình duyệt.
 *
 * Vì sao không dùng `<select>` gốc nữa: danh sách thả xuống của nó do HỆ ĐIỀU HÀNH vẽ, không
 * theo bảng màu, bo góc hay chế độ tối của theme; mũi tên mỗi trình duyệt một kiểu; và khi
 * mũi tên là icon tự đặt chồng lên thì phần mũi tên rất dễ nằm NGOÀI vùng bấm (bộ lọc ở Thư
 * viện từng như vậy: bấm vào mũi tên không mở gì cả).
 *
 * Giữ nguyên cách gọi của `<select>` để 27 chỗ đang dùng không phải sửa: con là `<option>`,
 * `value` + `onChange(e)` đọc `e.target.value`. `onChange` nhận một đối tượng chỉ có
 * `target.value`/`currentTarget.value` — đủ cho mọi chỗ gọi hiện tại; đừng đọc thuộc tính
 * khác của sự kiện.
 *
 * - **Vùng bấm là cả ô, kể cả mũi tên**: mũi tên nằm TRONG nút mở, không đặt chồng lên.
 * - **Bàn phím như `<select>`**: ↑/↓ chọn mục, Enter/Space mở hoặc chốt, Esc đóng, Home/End,
 *   gõ chữ cái để nhảy tới mục bắt đầu bằng chữ đó. Focus luôn ở nút mở
 *   (`aria-activedescendant`), nên Tab đi tiếp bình thường.
 * - **Danh sách vẽ qua portal, `position: fixed`**: nằm trong hộp thoại (thân hộp thoại có
 *   `overflow-y-auto`) mà vẽ tại chỗ thì danh sách bị cắt cụt. Portal vẫn nhận token theme vì
 *   thuộc tính theme nằm trên `<html>`. Danh sách là lớp nổi nên mang `surface-solid`.
 *   Không đủ chỗ phía dưới thì lật lên trên.
 */

type SelectVariant = 'field' | 'pill';

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  /**
   * `field` (mặc định): ô rộng đứng trong biểu mẫu, cùng dáng với Input.
   * `pill`: viên gọn cho thanh bộ lọc, chữ "Nhãn: giá trị".
   */
  variant?: SelectVariant;
  /** Nhãn đứng trước giá trị trong viên `pill`, vd "Trình độ". */
  inlineLabel?: ReactNode;
};

interface OptionItem {
  value: string;
  label: ReactNode;
  /** Chữ thuần để nhảy theo chữ cái đầu khi gõ. */
  text: string;
  disabled: boolean;
}

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

/** Gom các `<option>` con, kể cả nằm trong mảng (`.map`) hay Fragment. */
function collectOptions(children: ReactNode, into: OptionItem[] = []): OptionItem[] {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Fragment) {
      collectOptions((child as ReactElement<{ children?: ReactNode }>).props.children, into);
      return;
    }
    if (child.type !== 'option') return;
    const props = (child as ReactElement<OptionHTMLAttributes<HTMLOptionElement>>).props;
    const text = textOf(props.children);
    into.push({
      value: props.value === undefined ? text : String(props.value),
      label: props.children,
      text,
      disabled: Boolean(props.disabled),
    });
  });
  return into;
}

const LIST_MAX_HEIGHT = 288; // 18rem
const LIST_GAP = 6;
/** Trên mọi tầng hộp thoại (Modal bắt đầu từ 50 và cộng 10 mỗi tầng). */
const LIST_Z_INDEX = 1000;

interface ListPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

function measure(trigger: HTMLElement): ListPosition {
  const rect = trigger.getBoundingClientRect();
  const below = window.innerHeight - rect.bottom - LIST_GAP - 8;
  const above = rect.top - LIST_GAP - 8;
  const width = Math.max(rect.width, 176);
  const left = Math.min(rect.left, window.innerWidth - width - 8);
  if (below < Math.min(LIST_MAX_HEIGHT, 160) && above > below) {
    return { left, width, bottom: window.innerHeight - rect.top + LIST_GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, above) };
  }
  return { left, width, top: rect.bottom + LIST_GAP, maxHeight: Math.min(LIST_MAX_HEIGHT, below) };
}

export function Select({
  variant = 'field',
  inlineLabel,
  value,
  defaultValue,
  onChange,
  children,
  className = '',
  disabled,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  onBlur,
  onFocus,
}: SelectProps): JSX.Element {
  const options = collectOptions(children);
  const [uncontrolled, setUncontrolled] = useState(() => String(defaultValue ?? options[0]?.value ?? ''));
  const current = value === undefined ? uncontrolled : String(value);
  const selectedIndex = options.findIndex((option) => option.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<ListPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typeahead = useRef({ text: '', at: 0 });
  const baseId = useId();
  const listId = `${baseId}-list`;
  const optionId = (index: number): string => `${baseId}-opt-${index}`;

  const commit = useCallback(
    (index: number) => {
      const option = options[index];
      if (!option || option.disabled) return;
      if (value === undefined) setUncontrolled(option.value);
      if (option.value !== current) {
        const target = { value: option.value, name: name ?? '' };
        onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
      }
      setOpen(false);
      triggerRef.current?.focus();
    },
    [options, value, current, name, onChange],
  );

  const openList = (startIndex = selectedIndex): void => {
    if (disabled || options.length === 0) return;
    setActive(startIndex >= 0 ? startIndex : nextEnabled(-1, 1));
    setOpen(true);
  };

  const nextEnabled = (from: number, step: 1 | -1): number => {
    for (let i = from + step; i >= 0 && i < options.length; i += step) {
      if (!options[i]!.disabled) return i;
    }
    return from;
  };

  // Vị trí đo ngay trước khi vẽ để danh sách không nháy ở góc màn hình một nhịp.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    setPosition(measure(triggerRef.current));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const update = (): void => {
      if (triggerRef.current) setPosition(measure(triggerRef.current));
    };
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };
    // Bắt ở pha capture: cuộn trong thân hộp thoại cũng phải kéo danh sách theo.
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  // Mục đang trỏ luôn nằm trong vùng nhìn thấy của danh sách khi đi bằng phím.
  useEffect(() => {
    if (!open || active < 0) return;
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
    // optionId ổn định theo baseId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>): void => {
    if (disabled) return;
    const key = event.key;

    if (!open) {
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
        event.preventDefault();
        openList();
      }
      return;
    }

    if (key === 'Escape') {
      // Chặn để Esc chỉ đóng danh sách, không đóng luôn hộp thoại đang chứa ô chọn.
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    } else if (key === 'Tab') {
      setOpen(false);
    } else if (key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => nextEnabled(index, 1));
    } else if (key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => nextEnabled(index, -1));
    } else if (key === 'Home') {
      event.preventDefault();
      setActive(nextEnabled(-1, 1));
    } else if (key === 'End') {
      event.preventDefault();
      setActive(nextEnabled(options.length, -1));
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      commit(active);
    } else if (key.length === 1 && /\S/.test(key)) {
      const now = Date.now();
      const buffer = now - typeahead.current.at < 600 ? typeahead.current.text + key : key;
      typeahead.current = { text: buffer, at: now };
      const match = options.findIndex(
        (option) => !option.disabled && option.text.toLocaleLowerCase().startsWith(buffer.toLocaleLowerCase()),
      );
      if (match >= 0) setActive(match);
    }
  };

  const triggerClass =
    variant === 'pill'
      ? `ui-control inline-flex max-w-full items-center gap-1 rounded-xl border border-line-strong bg-surface py-1.5 pl-3 pr-2.5 text-sm text-content-soft outline-none transition-colors hover:bg-sunken focus-visible:ring-4 focus-visible:ring-brand/15 ${className}`
      : `${CONTROL_CLASS} flex items-center gap-2 text-left hover:border-line-strong ${className}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        onBlur={onBlur as never}
        onFocus={onFocus as never}
        className={`${triggerClass} cursor-pointer disabled:cursor-not-allowed disabled:bg-sunken disabled:text-content-muted`}
      >
        {inlineLabel !== undefined && <span className="shrink-0">{inlineLabel}:</span>}
        {/*
          Mọi nhãn xếp chồng vào CÙNG một ô lưới, chỉ nhãn đang chọn hiện ra: ô rộng theo nhãn
          DÀI NHẤT như `<select>` gốc, nên đổi lựa chọn không làm ô co giãn và xô lệch hàng bộ
          lọc. `minmax(0,1fr)` cho phép co lại và cắt chữ khi chỗ hẹp.
        */}
        <span
          className={`grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] ${variant === 'pill' ? 'font-semibold text-content' : ''}`}
        >
          {options.length === 0 && <span className="col-start-1 row-start-1">{'\u00a0'}</span>}
          {options.map((option, index) => (
            <span
              key={`${option.value}-${index}`}
              className={`col-start-1 row-start-1 truncate ${option === selected ? '' : 'invisible'}`}
              aria-hidden={option === selected ? undefined : true}
            >
              {option.label}
            </span>
          ))}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-content-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open &&
        position &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            tabIndex={-1}
            // Bấm vào danh sách không được lấy focus khỏi nút mở — focus mất là Tab hỏng.
            onMouseDown={(event) => event.preventDefault()}
            className="fixed animate-slide-up overflow-y-auto rounded-xl border border-line bg-surface surface-solid p-1 shadow-lg"
            style={{
              left: position.left,
              width: position.width,
              top: position.top,
              bottom: position.bottom,
              maxHeight: position.maxHeight,
              zIndex: LIST_Z_INDEX,
            }}
          >
            {options.map((option, index) => {
              const isSelected = index === selectedIndex;
              const isActive = index === active;
              return (
                <li
                  key={`${option.value}-${index}`}
                  id={optionId(index)}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  onMouseEnter={() => !option.disabled && setActive(index)}
                  onClick={() => commit(index)}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                    option.disabled
                      ? 'cursor-not-allowed text-content-muted'
                      : isSelected
                        ? 'cursor-pointer font-semibold text-brand-strong'
                        : 'cursor-pointer text-content'
                  } ${isActive && !option.disabled ? 'bg-sunken' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {isSelected && <Check className="h-4 w-4 shrink-0" aria-hidden />}
                </li>
              );
            })}
          </ul>,
          document.body,
        )}
    </>
  );
}
