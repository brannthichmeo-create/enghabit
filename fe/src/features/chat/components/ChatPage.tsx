import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useCurrentUser } from '../../auth/auth.store';
import { useMediaQuery, useStoredFlag } from '../chat.layout';
import { ChatThread, NoThreadSelected } from './ChatThread';
import { ConversationList } from './ConversationList';

/**
 * Trang Trò chuyện — bố cục như Messenger: hộp thư bên trái, khung chat ở giữa, bảng
 * thông tin cuộc trò chuyện bên phải (mở bằng nút "…").
 *
 * Màn hình hẹp chỉ hiện MỘT cột: `/chat` là hộp thư, `/chat/:userId` là khung chat có nút
 * quay lại. Cuộc trò chuyện nằm trên URL nên nút Quay lại của trình duyệt và thông báo
 * dẫn thẳng tới cuộc đều chạy đúng.
 *
 * Cột danh sách thu hẹp được về dạng chỉ còn avatar (từ `md`, nơi có hai cột). Dưới `md`
 * danh sách chiếm cả màn hình nên thu hẹp không có nghĩa — bỏ qua lựa chọn đã lưu.
 *
 * Vừa khít cửa sổ: `AppLayout` cho khu `/chat` một cột nội dung cao đúng phần còn lại dưới
 * thanh trên cùng (`h-dvh`, để thanh địa chỉ di động không che ô soạn tin), trang này chỉ
 * việc lấp đầy nó. Chỉ các cột cuộn bên trong, trang không cuộn — ô soạn tin luôn ở đáy.
 */
export function ChatPage(): JSX.Element {
  const params = useParams();
  const me = useCurrentUser()?.id ?? 0;
  const parsed = Number(params.userId);
  const peerId = Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
  const twoColumns = useMediaQuery('(min-width: 768px)');
  const [listCollapsed, setListCollapsed] = useStoredFlag('enghabit-chat-list-collapsed', false);
  const compact = twoColumns && listCollapsed;

  /*
    Bảng thông tin: từ `xl` nó là một cột cạnh khung chat nên nhớ lựa chọn qua các lần mở.
    Hẹp hơn thì nó PHỦ lên khung chat — nhớ lại là mỗi lần mở cuộc nào cũng bị che mất tin
    nhắn, nên ở đó chỉ mở theo từng lần bấm và tự đóng khi đổi cuộc.
  */
  const wide = useMediaQuery('(min-width: 1280px)');
  const [pinnedInfo, setPinnedInfo] = useStoredFlag('enghabit-chat-info-open', false);
  const [overlayInfo, setOverlayInfo] = useState(false);
  useEffect(() => setOverlayInfo(false), [peerId]);
  const infoOpen = wide ? pinnedInfo : overlayInfo;
  const setInfoOpen = wide ? setPinnedInfo : setOverlayInfo;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-surface">
      <div
        className={`${peerId ? 'hidden md:flex' : 'flex'} min-w-0 flex-col border-line md:shrink-0 md:border-r ${
          compact ? 'md:w-[76px]' : 'w-full md:w-80'
        }`}
      >
        <ConversationList
          activePeerId={peerId}
          me={me}
          compact={compact}
          onToggleCompact={twoColumns ? () => setListCollapsed(!listCollapsed) : undefined}
        />
      </div>
      <div className={`${peerId ? 'flex' : 'hidden md:flex'} min-w-0 flex-1 flex-col`}>
        {/* `key`: đổi người là dựng lại khung chat — tin đang gửi dở, vị trí cuộn không lẫn sang cuộc khác. */}
        {peerId ? (
          <ChatThread
            key={peerId}
            peerId={peerId}
            me={me}
            infoOpen={infoOpen}
            onToggleInfo={setInfoOpen}
          />
        ) : (
          <NoThreadSelected />
        )}
      </div>
    </div>
  );
}
