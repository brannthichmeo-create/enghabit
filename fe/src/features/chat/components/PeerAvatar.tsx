import type { ChatPeer } from '@enghabit/shared';
import { Avatar } from '../../../shared/components/Sidebar';
import { useIsOnline } from '../chat.hooks';

/** Avatar kèm chấm xanh khi người đó đang trực tuyến. Khung viền vẫn do `Avatar` vẽ. */
export function PeerAvatar({
  peer,
  size = 'md',
}: {
  peer: ChatPeer;
  size?: 'sm' | 'md' | 'lg';
}): JSX.Element {
  const online = useIsOnline(peer);
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar
        name={peer.name}
        src={peer.avatarDataUrl}
        frameUrl={peer.avatarFrameUrl}
        size={size}
      />
      {online && size !== 'sm' && (
        <span
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface bg-success"
          aria-hidden
        />
      )}
    </span>
  );
}
