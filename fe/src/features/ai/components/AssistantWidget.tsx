import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FeatureKey, UserRole } from '@enghabit/shared';
import { useCurrentUser } from '../../auth/auth.store';
import { useFeatureQueryEnabled } from '../../feature-flags/feature-flag.hooks';
import { ChibiMascot } from '../../../shared/components/ChibiMascot';
import { FeatureErrorBoundary } from '../../../shared/components/FeatureErrorBoundary';
import { useT } from '../../../shared/i18n/language';
import { useAssistantStore } from '../ai.store';
import { AssistantChat } from './AssistantChat';

/**
 * Nút trợ lý nổi ở góc phải và khung chat mở ra từ nó — có mặt trên mọi màn hình của
 * người học, để hỏi ngay về thứ đang xem mà không phải rời trang.
 *
 * Không hiện với quản trị viên (trợ lý là tính năng của người học), khi tính năng đang
 * tắt, và trên chính trang `/assistant` (ở đó đã có khung chat lớn).
 *
 * Nút nằm TRÊN nút "Lên đầu trang" (cùng cột bên phải) chứ không đè lên nó.
 */
export function AssistantWidget(): JSX.Element | null {
  const user = useCurrentUser();
  const enabled = useFeatureQueryEnabled(FeatureKey.AI_ASSISTANT);
  const location = useLocation();
  const open = useAssistantStore((s) => s.open);
  const setOpen = useAssistantStore((s) => s.setOpen);

  const visible = user?.role === UserRole.USER && enabled && location.pathname !== '/assistant';

  useEffect(() => {
    if (!visible && open) setOpen(false);
  }, [visible, open, setOpen]);

  if (!visible) return null;

  return (
    <FeatureErrorBoundary feature="Trợ lý AI">
      {open ? <Panel onClose={() => setOpen(false)} /> : <Launcher onOpen={() => setOpen(true)} />}
    </FeatureErrorBoundary>
  );
}

function Launcher({ onOpen }: { onOpen: () => void }): JSX.Element {
  const t = useT();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ui-press fixed bottom-[4.5rem] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full border border-line bg-surface surface-solid shadow-lg transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30 sm:bottom-[5.5rem] sm:right-6"
      title={t('Hỏi trợ lý AI')}
      aria-label={t('Mở trợ lý AI')}
      aria-haspopup="dialog"
    >
      <ChibiMascot mood="welcome" size="xs" />
    </button>
  );
}

function Panel({ onClose }: { onClose: () => void }): JSX.Element {
  const t = useT();
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    /*
      Điện thoại: phủ kín màn hình — khung 400px nổi trên màn hình 375px chỉ còn một khe
      để đọc. Từ `sm`: khung nổi góc phải, không che phần nội dung bên trái để người học
      vừa nhìn bộ thẻ vừa hỏi.

      Không phải hộp thoại chặn (`aria-modal` false): trên màn hình rộng trang phía sau
      vẫn dùng được. `bg-surface surface-solid` để khung luôn đặc trong theme Glass.
    */
    <section
      role="dialog"
      aria-modal="false"
      aria-label={t('Trợ lý AI')}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-surface surface-solid shadow-2xl sm:inset-auto sm:bottom-6 sm:right-6 sm:h-[min(640px,calc(100vh-3rem))] sm:w-[400px] sm:rounded-2xl sm:border sm:border-line"
    >
      <AssistantChat
        onClose={onClose}
        onExpand={() => {
          onClose();
          navigate('/assistant');
        }}
      />
    </section>
  );
}
