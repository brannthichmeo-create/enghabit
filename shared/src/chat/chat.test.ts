import { describe, expect, it } from 'vitest';
import { parseAttachmentDataUrl } from '../attachment/attachment.js';
import { sendChatMessageSchema, setChatReactionSchema } from '../schemas/chat.schema.js';
import { CHAT_ATTACHMENT_RULE, CHAT_REACTIONS, CHAT_REACTION_EMOJI, guessChatMimeType } from './chat.js';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function dataUrl(mimeType: string, bytes = 10): string {
  return `data:${mimeType};base64,${Buffer.alloc(bytes).toString('base64')}`;
}

describe('tệp đính kèm của tin nhắn', () => {
  it('nhận thêm tệp Word mà bài đăng không nhận', () => {
    expect(parseAttachmentDataUrl(dataUrl(DOCX), CHAT_ATTACHMENT_RULE).ok).toBe(true);
    expect(parseAttachmentDataUrl(dataUrl(DOCX)).ok).toBe(false);
  });

  it('vẫn chặn SVG và HTML', () => {
    expect(parseAttachmentDataUrl(dataUrl('image/svg+xml'), CHAT_ATTACHMENT_RULE).ok).toBe(false);
    expect(parseAttachmentDataUrl(dataUrl('text/html'), CHAT_ATTACHMENT_RULE).ok).toBe(false);
  });

  it('đoán định dạng theo đuôi tệp, không phân biệt hoa thường', () => {
    expect(guessChatMimeType('Bai-tap.DOCX')).toBe(DOCX);
    expect(guessChatMimeType('anh.jpg')).toBe('image/jpeg');
    expect(guessChatMimeType('virus.exe')).toBeNull();
    expect(guessChatMimeType('khong-duoi')).toBeNull();
  });
});

describe('sendChatMessageSchema', () => {
  it('từ chối tin không có chữ lẫn tệp', () => {
    expect(sendChatMessageSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(sendChatMessageSchema.safeParse({}).success).toBe(false);
  });

  it('nhận tin chỉ có tệp, không có chữ', () => {
    const parsed = sendChatMessageSchema.safeParse({ attachments: [{ fileName: 'a.png', dataUrl: 'x' }] });
    expect(parsed.success).toBe(true);
  });

  it('cắt khoảng trắng hai đầu nội dung', () => {
    const parsed = sendChatMessageSchema.parse({ body: '  hello  ' });
    expect(parsed.body).toBe('hello');
  });

  it('từ chối quá 3 tệp', () => {
    const file = { fileName: 'a.png', dataUrl: 'x' };
    expect(sendChatMessageSchema.safeParse({ attachments: [file, file, file, file] }).success).toBe(false);
  });
});

describe('cảm xúc thả vào tin', () => {
  it('mỗi khoá có đúng một emoji để vẽ', () => {
    expect(Object.keys(CHAT_REACTION_EMOJI).sort()).toEqual([...CHAT_REACTIONS].sort());
  });

  it('chỉ nhận khoá trong danh mục, không nhận emoji thô', () => {
    expect(setChatReactionSchema.safeParse({ reaction: 'love' }).success).toBe(true);
    expect(setChatReactionSchema.safeParse({ reaction: '❤️' }).success).toBe(false);
    expect(setChatReactionSchema.safeParse({ reaction: 'party' }).success).toBe(false);
  });
});
