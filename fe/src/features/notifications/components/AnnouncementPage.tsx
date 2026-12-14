import { useState, type FormEvent } from 'react';
import { Megaphone, Send } from 'lucide-react';
import { AuditTargetType, UserRole, createAnnouncementSchema } from '@enghabit/shared';
import { getErrorMessage } from '../../../shared/lib/api-client';
import {
  Button,
  Card,
  ErrorMessage,
  Field,
  Input,
  PageHeader,
  SectionTitle,
  Select,
  Textarea,
} from '../../../shared/components/ui';
import { useToast } from '../../../shared/components/Toast';
import { useConfirm } from '../../../shared/components/ConfirmDialog';
import { useAudienceCount, useSendAnnouncement } from '../notification.hooks';
import { displayFor, timeAgo } from './notification-display';
import { useLocale, useT } from '../../../shared/i18n/language';
import { AdminLogTabs } from '../../admin/components/AdminLogTabs';

type Audience = 'all' | 'USER' | 'ADMIN';

/**
 * Quản trị viên gửi thông báo tới người dùng.
 *
 * Có ô xem trước và số người nhận hiện ngay trên nút gửi: thông báo đã gửi thì không
 * thu hồi được, nên phải thấy rõ mình sắp gửi cái gì cho bao nhiêu người.
 */
export function AnnouncementPage(): JSX.Element {
  const locale = useLocale();
  const t = useT();
  const confirm = useConfirm();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('all');
  const [link, setLink] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const role = audience === 'all' ? undefined : (audience as UserRole);
  const audienceCount = useAudienceCount(role);
  const send = useSendAnnouncement();
  const toast = useToast();

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();

    const parsed = createAnnouncementSchema.safeParse({
      title,
      body,
      audience: audience === 'all' ? 'all' : 'role',
      role,
      link: link.trim() || undefined,
    });

    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? t('Dữ liệu không hợp lệ'));
      return;
    }
    setValidationError(null);

    const recipients = audienceCount.data ?? 0;
    const ok = await confirm({
      title: t('Gửi thông báo tới {n} người dùng?', { n: recipients }),
      message: t('Đã gửi thì không thu hồi được.'),
      confirmLabel: t('Gửi thông báo'),
    });
    if (!ok) return;

    send.mutate(parsed.data, {
      onSuccess: (result) => {
        toast.success(t('Đã gửi tới {n} người dùng', { n: result.recipients }));
        setTitle('');
        setBody('');
        setLink('');
      },
    });
  };

  const { icon: PreviewIcon, tone } = displayFor('ANNOUNCEMENT');

  return (
    <div>
      <PageHeader
        title={t('Gửi thông báo')}
        description={t('Gửi thông báo tới chuông của người dùng')}
      />
      <AdminLogTabs targetTypes={[AuditTargetType.ANNOUNCEMENT]} mainLabel="Soạn thông báo">
        <div className="grid gap-6 lg:grid-cols-2">
          <form noValidate onSubmit={submit}>
            <Card>
              {validationError && <ErrorMessage>{validationError}</ErrorMessage>}
              {send.isError && <ErrorMessage>{getErrorMessage(send.error)}</ErrorMessage>}

              <Field label={t('Tiêu đề')} required>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t('Nhập tiêu đề thông báo')}
                  maxLength={150}
                />
              </Field>

              <div className="mt-4">
                <Field label={t('Nội dung')} required>
                  <Textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    rows={4}
                    maxLength={500}
                    placeholder={t('Nhập nội dung thông báo.')}
                  />
                </Field>
              </div>

              <div className="mt-4">
                <Field label={t('Gửi cho')} required>
                  <Select value={audience} onChange={(e) => setAudience(e.target.value as Audience)}>
                    <option value="all">{t('Tất cả người dùng')}</option>
                    <option value={UserRole.USER}>{t('Chỉ người học')}</option>
                    <option value={UserRole.ADMIN}>{t('Chỉ quản trị viên')}</option>
                  </Select>
                </Field>
              </div>

              <div className="mt-4">
                <Field
                  label={t('Đường dẫn (không bắt buộc)')}
                  hint={t('Trang trong app, vd "/learn".')}
                >
                  <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/learn" maxLength={120} />
                </Field>
              </div>

              <div className="mt-5 flex items-center gap-3 border-t border-line pt-4">
                <Button type="submit" icon={Send} loading={send.isPending}>
                  {t('Gửi tới {n} người', { n: audienceCount.data ?? '…' })}
                </Button>
              </div>
            </Card>
          </form>

          <section>
            <SectionTitle>{t('Xem trước')}</SectionTitle>
            <Card>
              <p className="mb-3 text-xs text-content-muted">
                {t('Đây là cách thông báo hiện ra trong chuông của người nhận.')}
              </p>
              <div className="flex gap-2.5 rounded-lg border border-line bg-brand-soft/50 p-3">
                <PreviewIcon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-content">
                    {title || t('Tiêu đề thông báo')}
                  </p>
                  <p className="mt-0.5 text-xs text-content-soft">
                    {body || t('Nội dung thông báo sẽ hiện ở đây.')}
                  </p>
                  <p className="mt-0.5 text-xs text-content-muted">{timeAgo(new Date().toISOString(), t, locale)}</p>
                </div>
              </div>

              <div className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-xs text-content-muted">
                <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                <p>
                  {t('Thông báo thủ công gửi ngay, không phụ thuộc giờ nhắc của người dùng và không bị tắt bởi cài đặt nhắc nhở tự động — vì vậy chỉ dùng cho việc thật sự cần báo.')}
                </p>
              </div>
            </Card>
          </section>
        </div>
      </AdminLogTabs>
    </div>
  );
}
