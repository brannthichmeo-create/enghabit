import { useT } from '../../../shared/i18n/language';
import { CoverControls } from '../../../shared/components/CoverBanner';
import { useRemoveCover, useUpdateCover } from '../profile.hooks';

export { CoverBanner as ProfileCoverBanner, COVER_FRAME_CLASS as PROFILE_COVER_FRAME_CLASS } from '../../../shared/components/CoverBanner';

/** Đổi/gỡ ảnh bìa trang cá nhân của CHÍNH MÌNH — hồ sơ người khác chỉ có băng ảnh. */
export function ProfileCoverControls({ hasCover }: { hasCover: boolean }): JSX.Element {
  const t = useT();
  const update = useUpdateCover();
  const remove = useRemoveCover();

  return (
    <CoverControls
      hasCover={hasCover}
      onSave={(dataUrl) => update.mutateAsync(dataUrl)}
      saving={update.isPending}
      onRemove={() => remove.mutateAsync()}
      removing={remove.isPending}
      removeMessage={t('Trang cá nhân sẽ trở về dải màu mặc định.')}
    />
  );
}
