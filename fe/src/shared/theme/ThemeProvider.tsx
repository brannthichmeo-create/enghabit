import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  DEFAULT_THEME,
  applyThemeTo,
  readStoredMode,
  readStoredTheme,
  resolveMode,
  storeChoice,
  systemPrefersDark,
  type ModeChoice,
  type ResolvedMode,
  type ThemeId,
} from './themes';

/**
 * Nơi DUY NHẤT giữ theme đang dùng của cả app.
 *
 * Component không tự đọc localStorage hay tự đặt thuộc tính lên `<html>`: nút sáng/tối
 * trên thanh trên cùng và Theme Studio cùng gọi vào đây, nên hai chỗ không thể lệch nhau.
 * Component cũng không rẽ nhánh theo tên theme — mọi khác biệt về màu, bo góc, font nằm
 * trong token của index.css.
 */

interface ThemeContextValue {
  theme: ThemeId;
  mode: ModeChoice;
  /** Chế độ thật đang hiện sau khi xét theme ép chế độ và cài đặt hệ điều hành. */
  resolvedMode: ResolvedMode;
  /** Chế độ hệ điều hành — Theme Studio cần nó để vẽ bản xem thử "theo hệ thống". */
  systemDark: boolean;
  setTheme: (theme: ThemeId) => void;
  setMode: (mode: ModeChoice) => void;
  /** Về theme mặc định, chế độ theo hệ thống. */
  reset: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }): JSX.Element {
  const [theme, setThemeState] = useState<ThemeId>(readStoredTheme);
  const [mode, setModeState] = useState<ModeChoice>(readStoredMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  // Theo dõi hệ điều hành đổi sáng/tối trong lúc app đang mở
  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!query) return;
    const onChange = (event: MediaQueryListEvent): void => setSystemDark(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  const resolvedMode = resolveMode(theme, mode, systemDark);

  useEffect(() => {
    applyThemeTo(document.documentElement, theme, resolvedMode);
    storeChoice(theme, mode);
  }, [theme, mode, resolvedMode]);

  const setTheme = useCallback((next: ThemeId) => setThemeState(next), []);

  const setMode = useCallback((next: ModeChoice) => {
    setModeState(next);
    /*
      Chibi Dark luôn tối. Người đang dùng nó mà chọn "Sáng" là muốn thấy giao diện
      sáng — chuyển sang Chibi Pastel, bản sáng của cùng bảng màu, thay vì để nút bấm
      không có tác dụng gì.
    */
    if (next === 'light') setThemeState((current) => (current === 'chibi-dark' ? 'chibi-pastel' : current));
  }, []);

  const reset = useCallback(() => {
    setThemeState(DEFAULT_THEME);
    setModeState('system');
  }, []);

  const value = useMemo(
    () => ({ theme, mode, resolvedMode, systemDark, setTheme, setMode, reset }),
    [theme, mode, resolvedMode, systemDark, setTheme, setMode, reset],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme phải nằm trong ThemeProvider');
  return value;
}
