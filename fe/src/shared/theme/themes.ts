/**
 * Danh mục giao diện (theme) của Enghabit và cách áp một theme lên cây DOM.
 *
 * Một theme KHÔNG phải một bộ component riêng — mọi màn hình vẫn dùng đúng các class
 * token (`bg-surface`, `text-content`, `rounded-xl`…). Theme chỉ đổi GIÁ TRỊ của token
 * bằng ba thuộc tính đặt trên một phần tử (thường là `<html>`):
 *
 *   data-theme   = light | dark      — chế độ sáng/tối đã quyết xong
 *   data-palette = classic | chibi | cafe | brutal — bảng màu, font, độ bo góc
 *   data-skin    = pastel | bento | glass | dark | cafe | brutal — nét riêng của từng theme
 *
 * Bộ giá trị cho từng tổ hợp nằm trong `fe/src/index.css`. Vì selector là thuộc tính
 * chứ không phải `:root`, đặt ba thuộc tính này lên MỘT `div` là cả nhánh bên trong
 * đổi theme — Theme Studio dùng đúng cách đó để xem thử mà không đụng theme đã lưu.
 *
 * Thêm theme mới: thêm một dòng vào `THEMES` + một khối token trong index.css + chạy
 * `node fe/scripts/check-contrast.mjs`. Không component nào phải sửa.
 */

export type ThemeId = 'brutal' | 'cafe' | 'chibi-pastel' | 'chibi-bento' | 'chibi-glass' | 'chibi-dark' | 'classic';

/** Lựa chọn sáng/tối của người dùng. `system` = theo hệ điều hành. */
export type ModeChoice = 'light' | 'dark' | 'system';

export type ResolvedMode = 'light' | 'dark';

export interface ThemeDefinition {
  id: ThemeId;
  /** Tên hiển thị — câu gốc tiếng Việt, dịch ở chỗ hiển thị bằng `t()`. */
  name: string;
  description: string;
  palette: 'classic' | 'chibi' | 'cafe' | 'brutal';
  skin?: 'pastel' | 'bento' | 'glass' | 'dark' | 'cafe' | 'brutal';
  /**
   * Theme ép một chế độ cố định. Bỏ trống nghĩa là theme theo lựa chọn sáng/tối của
   * người dùng (Pastel, Bento, Glass đều có bản tối dùng bảng màu Chibi Dark).
   */
  forcedMode?: ResolvedMode;
}

export const DEFAULT_THEME: ThemeId = 'brutal';

export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'brutal',
    name: 'Neo Brutal',
    description: 'Viền đậm, bóng đổ khối, ba sắc xanh Periwinkle, Atlantis, Phthalo điểm vàng tươi. Thanh bên xanh Phthalo, chữ tiêu đề dày.',
    palette: 'brutal',
    skin: 'brutal',
  },
  {
    id: 'cafe',
    name: 'Quán cà phê',
    description: 'Nâu espresso, caramel và đồng thau. Quầy gỗ, đèn treo ấm và tách cà phê còn bốc khói.',
    palette: 'cafe',
    skin: 'cafe',
  },
  {
    id: 'chibi-pastel',
    name: 'Chibi Pastel',
    description: 'Tím lavender, xanh baby và hồng phấn trên nền sáng. Nhẹ nhàng, dễ thương.',
    palette: 'chibi',
    skin: 'pastel',
  },
  {
    id: 'chibi-bento',
    name: 'Chibi Bento',
    description: 'Trang tổng quan xếp thành lưới ô bento, mỗi ô một mảng thông tin học tập.',
    palette: 'chibi',
    skin: 'bento',
  },
  {
    id: 'chibi-glass',
    name: 'Chibi Glass',
    description: 'Nền chuyển sắc, thẻ trong mờ như kính và ánh sáng dịu tạo chiều sâu.',
    palette: 'chibi',
    skin: 'glass',
  },
  {
    id: 'chibi-dark',
    name: 'Chibi Dark',
    description: 'Nền tím than sâu, điểm lavender, xanh cyan và hồng. Dịu mắt khi học buổi tối.',
    palette: 'chibi',
    skin: 'dark',
    forcedMode: 'dark',
  },
  {
    id: 'classic',
    name: 'Cổ điển',
    description: 'Bảng màu xanh dương pastel ban đầu của Enghabit.',
    palette: 'classic',
  },
];

export function findTheme(id: ThemeId): ThemeDefinition {
  return THEMES.find((theme) => theme.id === id) ?? (THEMES[0] as ThemeDefinition);
}

function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

// ---------------------------------------------------------------------------
// Lưu trữ
// ---------------------------------------------------------------------------

/** Khoá cũ của nút sáng/tối — giữ nguyên tên để người dùng cũ không mất lựa chọn. */
const MODE_KEY = 'enghabit-theme';
const THEME_KEY = 'enghabit-skin';

export function readStoredMode(): ModeChoice {
  try {
    const value = localStorage.getItem(MODE_KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    // Trình duyệt chặn lưu (chế độ ẩn danh) — cứ theo hệ thống
    return 'system';
  }
}

export function readStoredTheme(): ThemeId {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isThemeId(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function storeChoice(theme: ThemeId, mode: ModeChoice): void {
  try {
    if (mode === 'system') localStorage.removeItem(MODE_KEY);
    else localStorage.setItem(MODE_KEY, mode);
    if (theme === DEFAULT_THEME) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* không lưu được thì vẫn áp dụng cho phiên hiện tại */
  }
}

// ---------------------------------------------------------------------------
// Áp theme
// ---------------------------------------------------------------------------

export function systemPrefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
}

export function resolveMode(theme: ThemeId, mode: ModeChoice, systemDark: boolean): ResolvedMode {
  const forced = findTheme(theme).forcedMode;
  if (forced) return forced;
  if (mode === 'system') return systemDark ? 'dark' : 'light';
  return mode;
}

/** Ba thuộc tính mà index.css dùng để chọn bộ token. */
export function themeAttributes(theme: ThemeId, resolved: ResolvedMode): Record<string, string> {
  const definition = findTheme(theme);
  return {
    'data-theme': resolved,
    'data-palette': definition.palette,
    'data-skin': definition.skin ?? 'none',
  };
}

export function applyThemeTo(element: HTMLElement, theme: ThemeId, resolved: ResolvedMode): void {
  for (const [name, value] of Object.entries(themeAttributes(theme, resolved))) {
    element.setAttribute(name, value);
  }
}

/**
 * Áp theme đã lưu NGAY khi app khởi động.
 *
 * Gọi trước khi React render để tránh nháy bảng màu mặc định một nhịp rồi mới đổi.
 */
export function initTheme(): void {
  const theme = readStoredTheme();
  applyThemeTo(document.documentElement, theme, resolveMode(theme, readStoredMode(), systemPrefersDark()));
}
