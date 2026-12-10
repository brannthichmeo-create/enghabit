import { useEffect, useState } from 'react';

/**
 * Hai lựa chọn bố cục của trang Trò chuyện, nhớ trong localStorage như sidebar của app:
 * thu hẹp cột danh sách và mở bảng thông tin bên phải. Đặt một lần rồi thôi, không đáng
 * lưu lên máy chủ.
 */
export function useStoredFlag(key: string, initial: boolean): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : stored === '1';
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch {
      /* trình duyệt chặn lưu — vẫn dùng được trong phiên này */
    }
  }, [key, value]);
  return [value, setValue];
}

/** Khớp điều kiện CSS media — để chế độ thu hẹp chỉ có hiệu lực ở cỡ có hai cột. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = (): void => setMatches(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}
