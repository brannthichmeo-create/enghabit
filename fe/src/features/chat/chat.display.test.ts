import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '@enghabit/shared';
import { layoutMessages } from './chat.display';

function message(id: number, senderId: number, minute: number): ChatMessage {
  return {
    id,
    senderId,
    body: 'x',
    createdAt: new Date(2026, 11, 10, 9, minute).toISOString(),
    attachments: [],
    unsent: false,
    reactions: [],
  };
}

describe('layoutMessages', () => {
  it('gộp tin liên tiếp cùng người gửi thành một cụm', () => {
    const rows = layoutMessages([message(1, 1, 0), message(2, 1, 1), message(3, 1, 2)]);
    expect(rows.map((row) => [row.first, row.last])).toEqual([
      [true, false],
      [false, false],
      [false, true],
    ]);
  });

  it('đổi người gửi là bắt đầu cụm mới', () => {
    const rows = layoutMessages([message(1, 1, 0), message(2, 2, 1)]);
    expect(rows[0]).toMatchObject({ first: true, last: true });
    expect(rows[1]).toMatchObject({ first: true, last: true });
  });

  it('cách nhau 30 phút thì chèn dòng thời gian và tách cụm', () => {
    const rows = layoutMessages([message(1, 1, 0), message(2, 1, 30)]);
    expect(rows[0]!.divider).toBe(true);
    expect(rows[1]).toMatchObject({ divider: true, first: true });
    expect(rows[0]!.last).toBe(true);
  });

  it('cùng người nhưng cách 5 phút trở lên thì tách cụm, chưa cần dòng thời gian', () => {
    const rows = layoutMessages([message(1, 1, 0), message(2, 1, 6)]);
    expect(rows[1]).toMatchObject({ divider: false, first: true });
  });
});
