import { CalendarDays, Flame, MessageCircle, Sparkles, Users, X } from 'lucide-react';
import { FeatureKey } from '@enghabit/shared';
import { Avatar } from '../../../shared/components/Sidebar';
import { Button, Card, Skeleton } from '../../../shared/components/ui';
import { useT, useLocale } from '../../../shared/i18n/language';
import { useAcceptFriendRequest, useFriendProfile, useRemoveFriend, useRemoveFriendRequest, useSendFriendRequest } from '../friends.hooks';
import { useFeature } from '../../feature-flags/feature-flag.hooks';
import { useNavigate } from 'react-router-dom';
import { timeAgo } from '../../notifications/components/notification-display';
import { useAuthedImageSrc } from '../../../shared/lib/authed-image';
import { ProfileCoverBanner } from '../../profile/components/ProfileCover';

export function UserProfileDialog({ publicId, onClose }: { publicId: string; onClose: () => void }) {
  const t = useT();
  const locale = useLocale();
  const profile = useFriendProfile(publicId);
  const send = useSendFriendRequest();
  const accept = useAcceptFriendRequest();
  const removeRequest = useRemoveFriendRequest();
  const removeFriend = useRemoveFriend();
  const friendsEnabled = useFeature(FeatureKey.FRIENDS);
  const navigate = useNavigate();
  // TẠM ẨN: Trò chuyện — nút Nhắn tin dẫn tới /chat, route đó đang gỡ. Hiện lại:
  // const chatEnabled = useFeature(FeatureKey.CHAT);
  const chatEnabled = false;
  const coverSrc = useAuthedImageSrc(profile.data?.coverUrl);
  const activeAt = profile.data?.lastActiveAt ? new Date(profile.data.lastActiveAt) : null;
  const activeStatus = !activeAt
    ? t('Chưa có hoạt động gần đây')
    : Date.now() - activeAt.getTime() < 5 * 60 * 1000
      ? t('Đang hoạt động')
      : t('Hoạt động {ago}', { ago: timeAgo(activeAt.toISOString(), t, locale) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      {/* Bố cục kiểu Zalo, cùng dáng với thẻ hồ sơ ở trang cá nhân: ảnh bìa, avatar đè mép dưới. */}
      <Card className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto !p-0">
        <button
          className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface surface-solid text-content-muted shadow-card hover:text-content"
          onClick={onClose}
          aria-label={t('Đóng')}
        >
          <X className="h-4 w-4" />
        </button>
        <ProfileCoverBanner src={coverSrc} alt={profile.data ? t('Ảnh bìa của {name}', { name: profile.data.name }) : ''} />
        <div className="px-5 pb-5">
        {profile.isLoading && <div className="pt-5"><Skeleton /></div>}
        {profile.isError && <p className="py-8 text-center text-sm text-danger">{t('Không thể tải hồ sơ người dùng')}</p>}
        {profile.data && <>
          <div className="-mt-12 flex flex-col items-center text-center">
            <Avatar name={profile.data.name} src={profile.data.avatarDataUrl} frameUrl={profile.data.avatarFrameUrl} size="xl" />
            <h2 className="mt-2 max-w-full truncate text-xl font-bold text-content">{profile.data.name}</h2>
            {friendsEnabled && <p className="font-mono text-xs text-content-muted">ID: {profile.data.publicId}</p>}
            <p className="mt-1 flex items-center gap-1 text-xs text-content-muted"><CalendarDays className="h-3.5 w-3.5" />{t('Tham gia từ {date}', { date: new Date(profile.data.createdAt).toLocaleDateString(locale) })}</p>
            <p className={`mt-1 text-xs ${activeAt && Date.now() - activeAt.getTime() < 5 * 60 * 1000 ? 'text-success' : 'text-content-muted'}`}>{activeStatus}</p>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-sunken p-3"><Sparkles className="mx-auto h-4 w-4 text-brand" /><strong className="block text-content">{t('Cấp {n}', { n: profile.data.level })}</strong></div>
            <div className="rounded-lg bg-sunken p-3"><Flame className="mx-auto h-4 w-4 text-brand" /><strong className="block text-content">{profile.data.currentStreak}</strong><span className="text-xs text-content-muted">{t('ngày chuỗi')}</span></div>
            <div className="rounded-lg bg-sunken p-3"><Users className="mx-auto h-4 w-4 text-brand" /><strong className="block text-content">{profile.data.monthlyActivities}</strong><span className="text-xs text-content-muted">{t('hoạt động tháng')}</span></div>
          </div>
          {friendsEnabled && <div className="mt-5 flex items-center justify-between gap-2">
            {/* Chỉ nhắn được với bạn bè (xem chat.service). Ô trống giữ chỗ để nhóm nút bên phải không nhảy sang trái. */}
            {chatEnabled && profile.data.relation === 'FRIENDS'
              ? <Button size="sm" variant="secondary" aria-label={t('Nhắn tin với {name}', { name: profile.data.name })} title={t('Nhắn tin')} onClick={() => { onClose(); navigate(`/chat/${profile.data!.userId}`); }}><MessageCircle className="h-4 w-4" /></Button>
              : <span />}
            <div className="flex justify-end gap-2">
              {profile.data.relation === 'NONE' && <Button onClick={() => send.mutate(profile.data.publicId)} disabled={send.isPending}>{t('Thêm bạn bè')}</Button>}
              {profile.data.relation === 'OUTGOING_PENDING' && <Button variant="secondary" onClick={() => removeRequest.mutate(profile.data.friendshipId!)}>{t('Thu hồi lời mời')}</Button>}
              {profile.data.relation === 'INCOMING_PENDING' && <><Button variant="secondary" onClick={() => removeRequest.mutate(profile.data.friendshipId!)}>{t('Từ chối')}</Button><Button onClick={() => accept.mutate(profile.data.friendshipId!)}>{t('Chấp nhận')}</Button></>}
              {profile.data.relation === 'FRIENDS' && <Button variant="danger" onClick={() => removeFriend.mutate(profile.data.userId)}>{t('Hủy kết bạn')}</Button>}
            </div>
          </div>}
        </>}
        </div>
      </Card>
    </div>
  );
}
