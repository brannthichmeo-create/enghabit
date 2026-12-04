import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes } from './routes/AppRoutes';
import { ToastProvider } from './shared/components/Toast';
import { ConfirmProvider } from './shared/components/ConfirmDialog';
import { LanguageProvider } from './shared/i18n/language';
import { initTheme } from './shared/theme/themes';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import './index.css';

// Áp theme và chế độ sáng/tối đã lưu trước khi render, tránh nháy bảng màu một nhịp
initTheme();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Không tự retry lỗi 4xx — đó là lỗi dữ liệu/quyền, thử lại cũng vô ích.
      retry: (failureCount, error) => {
        const status = (error as { response?: { status?: number } }).response?.status;
        if (status && status >= 400 && status < 500) return false;
        return failureCount < 2;
      },
    },
  },
});

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Không tìm thấy phần tử #root trong index.html');

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Ngôn ngữ bọc ngoài cùng: Toast và mọi màn hình bên trong đều cần dịch chữ */}
      <LanguageProvider>
        {/* Theme bọc ngoài mọi màn hình, kể cả màn đăng nhập: theme áp lên cả <html> */}
        <ThemeProvider>
          <ToastProvider>
            {/* Hộp thoại xác nhận bọc trong Router: nội dung của nó có thể chứa liên kết */}
            <BrowserRouter>
              <ConfirmProvider>
                <AppRoutes />
              </ConfirmProvider>
            </BrowserRouter>
          </ToastProvider>
        </ThemeProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </StrictMode>,
);
