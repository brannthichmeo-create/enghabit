import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from './api-client';

/**
 * Ảnh cần token để tải (ảnh bìa bộ thẻ — bộ riêng tư cũng có ảnh).
 *
 * Thẻ `<img>` không gửi được header `Authorization`, nên tải bằng `apiClient` thành Blob
 * rồi đổi sang object URL. `url` là đường dẫn DƯỚI GỐC API kèm `?v=<updatedAt>`, nên Blob
 * được giữ trong cache của TanStack Query mãi mãi: đổi ảnh là đổi URL, thành khoá mới.
 *
 * Object URL tạo trong component và thu hồi khi ảnh đổi hoặc component rời màn — để trong
 * cache thì không biết lúc nào thu hồi được, và mỗi lần thu hồi sớm là một ảnh vỡ.
 *
 * Trả `null` khi chưa có ảnh, đang tải hoặc tải lỗi — nơi dùng tự vẽ ảnh thay thế.
 */
export function useAuthedImageSrc(url: string | null | undefined): string | null {
  const blob = useQuery({
    queryKey: ['authed-image', url],
    queryFn: async () => {
      const { data } = await apiClient.get<Blob>(url as string, { responseType: 'blob' });
      return data;
    },
    enabled: Boolean(url),
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    retry: 1,
  });

  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!blob.data || !url) {
      setSrc(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob.data);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob.data, url]);

  return src;
}
