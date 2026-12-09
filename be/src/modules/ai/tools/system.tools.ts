import { z } from 'zod';
import { AiIntent, AiMemoryKind, FEATURES } from '@enghabit/shared';
import { searchKnowledge } from '../rag/knowledge.service.js';
import * as memoryService from '../memory/memory.service.js';
import { defineTool } from './tool.types.js';

/**
 * Màn hình luôn có, không bật/tắt được (xem danh mục ở shared/constants/features.ts).
 * Nhãn giống hệt nhãn Sidebar — trợ lý gọi màn hình bằng đúng cái tên người dùng thấy.
 */
const CORE_SCREENS = [
  { ten: 'Tổng quan', duongDan: '/', moTa: 'Chuỗi ngày học, việc hôm nay, mục tiêu, hoạt động gần đây, lịch hoạt động.' },
  { ten: 'Trang cá nhân', duongDan: '/profile', moTa: 'Thông tin tài khoản, đổi mật khẩu, ảnh đại diện, giao diện.' },
  { ten: 'Theme Studio', duongDan: '/profile/theme-studio', moTa: 'Chọn giao diện Chibi Pastel, Bento, Glass, Dark hoặc Cổ điển.' },
  { ten: 'Thông báo', duongDan: '/notifications', moTa: 'Lời nhắc học, cảnh báo chuỗi sắp đứt, chúc mừng đạt mục tiêu; cài giờ nhắc.' },
];

export const getAppFeaturesTool = defineTool({
  name: 'get_app_features',
  label: 'Xem danh sách tính năng',
  description:
    'Danh sách màn hình/tính năng ENG//HABIT đang mở cho người dùng, kèm đường dẫn. Dùng để trả lời "ứng dụng có gì", "mở X ở đâu" và để chỉ đường — chỉ đưa đường dẫn có trong danh sách này.',
  schema: z.object({}).strict(),
  intent: AiIntent.NAVIGATION_HELP,
  async run(ctx) {
    const features = FEATURES.filter((f) => ctx.flags[f.key]).map((f) => ({
      ten: f.label,
      duongDan: f.routes[0] ?? null,
      moTa: f.description,
    }));
    return { data: { manHinhCoDinh: CORE_SCREENS, tinhNangDangBat: features } };
  },
});

export const searchKnowledgeTool = defineTool({
  name: 'search_knowledge',
  label: 'Tra tài liệu hướng dẫn',
  description:
    'Tìm trong kho tài liệu đã duyệt: hướng dẫn sử dụng ENG//HABIT, câu hỏi thường gặp, ngữ pháp, phương pháp học. Kết quả có nhãn [K…] để trích nguồn.',
  schema: z.object({ query: z.string().trim().min(2).max(200).describe('Câu hoặc từ khoá cần tìm') }).strict(),
  intent: AiIntent.SYSTEM_GUIDE,
  async run(ctx, args) {
    const hits = await searchKnowledge(args.query, { limit: 3, signal: ctx.signal });
    return {
      data: hits.length
        ? hits.map((h) => ({ nhan: `[${h.ref}]`, tieuDe: `${h.docTitle} › ${h.heading}`, duongDan: h.route, noiDung: h.content }))
        : { ketQua: 'Không có tài liệu nào khớp. Đừng đoán — nói rõ là chưa có hướng dẫn cho nội dung này.' },
      sources: hits.map((h) => ({ kind: 'KNOWLEDGE' as const, title: `${h.docTitle} › ${h.heading}`, route: h.route ?? undefined })),
    };
  },
});

export const saveLearnerMemoryTool = defineTool({
  name: 'save_learner_memory',
  label: 'Ghi nhớ thông tin học tập',
  description:
    'CHỈ gọi khi người dùng NÓI RÕ muốn trợ lý ghi nhớ điều gì đó về việc học của họ (vd "nhớ giúp mình là mình đang ôn IELTS 6.5"). Không tự gọi để ghi điều suy đoán.',
  schema: z
    .object({
      kind: z.enum([AiMemoryKind.LEVEL, AiMemoryKind.GOAL, AiMemoryKind.INTEREST, AiMemoryKind.PREFERENCE]).describe(
        'LEVEL = trình độ, GOAL = mục tiêu, INTEREST = chủ đề quan tâm, PREFERENCE = cách học ưa thích',
      ),
      content: z.string().trim().min(3).max(300).describe('Một câu ngắn, ngôi thứ ba, vd "Đang ôn IELTS, mục tiêu 6.5"'),
    })
    .strict(),
  intent: AiIntent.LEARNING_ADVICE,
  async run(ctx, args) {
    const result = await memoryService.addMemory(ctx.userId, args.kind, args.content);
    return { data: result };
  },
});

export const SYSTEM_TOOLS = [getAppFeaturesTool, searchKnowledgeTool, saveLearnerMemoryTool];
