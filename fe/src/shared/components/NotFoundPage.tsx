import { Compass, Home, RotateCw } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { UserRole } from '@enghabit/shared';
import { useCurrentUser } from '../../features/auth/auth.store';
import { useT } from '../i18n/language';
import { Button, Card } from './ui';
import { ChibiMascot } from './ChibiMascot';
import { useBreadcrumbTail } from './Breadcrumb';

/**
 * Trang 404 của hệ thống.
 *
 * Nằm TRONG khung app (sidebar + thanh trên cùng) chứ không phải một màn hình trắng
 * riêng: người dùng gõ nhầm địa chỉ vẫn còn đủ lối đi tiếp, không phải bấm nút lùi
 * của trình duyệt.
 *
 * Trước đây địa chỉ lạ bị đẩy thẳng về "/" — im lặng như vậy khiến người dùng tưởng
 * mình bấm hụt, và lỗi gõ sai đường dẫn trong code cũng lặng lẽ trôi qua.
 */
export function NotFoundPage(): JSX.Element {
  const t = useT();
  const location = useLocation();
  const navigate = useNavigate();
  const user = useCurrentUser();

  /*
    Route này không có đường dẫn cố định nên breadcrumb phải tự nối cấp cuối.

    `replaceTrail` vì trang 404 còn hiện ra ở một đường dẫn CÓ trong bản đồ: tính năng bị
    quản trị viên tắt (xem `Gated` trong AppRoutes). Giữ lại tên màn hình đó trên
    breadcrumb là nói với người dùng rằng họ đang ở trong một trang không tồn tại.
  */
  useBreadcrumbTail(t('Không tìm thấy trang'), true);

  const home = user?.role === UserRole.ADMIN ? '/admin' : '/';

  return (
    <Card className="mx-auto max-w-lg text-center">
      <div className="relative mx-auto mb-2 w-fit">
        <ChibiMascot mood="thinking" size="lg" />
        <span className="absolute -right-2 bottom-4 flex h-9 w-9 items-center justify-center rounded-full border border-line bg-surface surface-solid shadow-sm">
          <Compass className="h-4 w-4 text-brand-strong" aria-hidden />
        </span>
      </div>

      <p className="text-4xl font-bold tabular-nums tracking-tight text-content">404</p>
      <h1 className="mt-1 text-lg font-semibold text-content">{t('Không tìm thấy trang này')}</h1>

      <p className="mt-2 text-sm text-content-muted">
        {t('Đường dẫn dưới đây không tồn tại, hoặc đã được đổi sang chỗ khác.')}
      </p>

      {/* Đường dẫn tách khỏi câu văn: nhét biến vào giữa câu thì mỗi ngôn ngữ một
          trật tự từ, dịch xong sẽ vỡ. */}
      <p className="mt-1 break-all text-sm font-medium text-content-soft">{location.pathname}</p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {/*
          Tải lại thật (không phải điều hướng lại trong app): 404 hay xảy ra khi bản
          web đang mở đã cũ hơn bản vừa deploy — lúc đó chỉ tải lại mới lấy được
          bảng route mới, còn chuyển trang trong app vẫn dùng bản cũ và vẫn 404.
        */}
        <Button icon={RotateCw} onClick={() => window.location.reload()}>
          {t('Làm mới')}
        </Button>

        {/* Điều hướng bằng hook thay vì bọc Button trong Link: <button> nằm trong <a>
            là HTML không hợp lệ và trình đọc màn hình đọc thành hai phần tử bấm được. */}
        <Button variant="secondary" icon={Home} onClick={() => navigate(home)}>
          {t('Về trang chủ')}
        </Button>
      </div>
    </Card>
  );
}
