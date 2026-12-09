import { describe, expect, it } from 'vitest';
import { AiIntent } from '@enghabit/shared';
import { detectIntents, intentsFromTools, needsLearningData } from './intent.js';

const intentsOf = (message: string, options?: Parameters<typeof detectIntents>[1]): AiIntent[] =>
  detectIntents(message, options).intents;

describe('nhận diện ý định', () => {
  it('nhận nhiều ý định trong một câu', () => {
    const intents = intentsOf('Tuần này tôi học được bao nhiêu từ và nên ôn gì tiếp?');
    expect(intents).toContain(AiIntent.PROGRESS_ANALYSIS);
    expect(intents).toContain(AiIntent.STUDY_PLAN);
  });

  it('gõ không dấu vẫn nhận đúng', () => {
    expect(intentsOf('thi hien tai hoan thanh dung khi nao')).toContain(AiIntent.GRAMMAR_HELP);
    expect(intentsOf('Thì hiện tại hoàn thành dùng khi nào')).toContain(AiIntent.GRAMMAR_HELP);
  });

  it('hỏi kế hoạch học thì kéo theo phân tích tiến độ để lấy số liệu thật', () => {
    expect(intentsOf('Lập kế hoạch học cho tôi')).toEqual(
      expect.arrayContaining([AiIntent.STUDY_PLAN, AiIntent.PROGRESS_ANALYSIS]),
    );
  });

  it('nhận câu hỏi về cách dùng ứng dụng', () => {
    expect(intentsOf('Làm sao tạo bộ thẻ mới?')).toContain(AiIntent.SYSTEM_GUIDE);
    expect(intentsOf('Xem thống kê ở đâu?')).toContain(AiIntent.NAVIGATION_HELP);
  });

  it('"xử lý" không bị hiểu nhầm là "xu"', () => {
    expect(intentsOf('xử lý dữ liệu lớn')).not.toContain(AiIntent.SYSTEM_GUIDE);
  });

  it('chủ đề ngoài phạm vi được đánh dấu riêng', () => {
    expect(intentsOf('Thời tiết hôm nay thế nào?')).toEqual([AiIntent.OUT_OF_SCOPE]);
    expect(intentsOf('giá bitcoin bao nhiêu')).toEqual([AiIntent.OUT_OF_SCOPE]);
  });

  it('câu nối tiếp kế thừa chủ đề của lượt trước', () => {
    const result = detectIntents('Còn tuần trước thì sao?', { previousIntents: [AiIntent.PROGRESS_ANALYSIS] });
    expect(result.isFollowUp).toBe(true);
    expect(result.intents).toContain(AiIntent.PROGRESS_ANALYSIS);
  });

  it('câu không khớp gì là câu hỏi chung', () => {
    expect(intentsOf('xin chào bạn nhỏ dễ thương ơi')).toEqual([AiIntent.GENERAL_QUESTION]);
  });
});

describe('ý định từ công cụ', () => {
  it('bổ sung ý định và bỏ GENERAL_QUESTION khi đã có ý định cụ thể', () => {
    expect(intentsFromTools([AiIntent.PROGRESS_ANALYSIS], [AiIntent.GENERAL_QUESTION])).toEqual([
      AiIntent.PROGRESS_ANALYSIS,
    ]);
  });

  it('chỉ phân tích tiến độ và kế hoạch mới cần số liệu học tập', () => {
    expect(needsLearningData([AiIntent.GRAMMAR_HELP])).toBe(false);
    expect(needsLearningData([AiIntent.STUDY_PLAN])).toBe(true);
  });
});

describe('câu xã giao', () => {
  it('không bị coi là câu nối tiếp kéo theo số liệu của trang', () => {
    const result = detectIntents('Cảm ơn nhé', { page: '/', previousIntents: [AiIntent.PROGRESS_ANALYSIS] });
    expect(result.isSmallTalk).toBe(true);
    expect(result.intents).toEqual([AiIntent.GENERAL_QUESTION]);
  });

  it('câu có nội dung thì không phải xã giao', () => {
    expect(detectIntents('cảm ơn, còn tuần trước thì sao?').isSmallTalk).toBe(false);
  });
});
