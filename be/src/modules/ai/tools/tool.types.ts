import { z, type ZodTypeAny } from 'zod';
import type { AiIntent, AiSource, FeatureFlagMap, FeatureKey } from '@enghabit/shared';
import type { LlmToolSpec } from '../llm/llm.types.js';

/**
 * Công cụ của trợ lý.
 *
 * QUY TẮC AN TOÀN, áp cho mọi công cụ:
 * - Danh tính người dùng chỉ đến từ `ToolContext` (lấy từ access token). Schema đối số
 *   là `.strict()` và KHÔNG có trường id người dùng nào — mô hình bị dụ "xem tiến độ của
 *   user 5" cũng không có chỗ nào để nhét số 5 vào.
 * - Mỗi công cụ gọi service có sẵn của module tương ứng, nên đi qua đúng lớp kiểm quyền
 *   của module đó (vd `readableSetWhere` của Thư viện). Không công cụ nào nhận SQL hay mã.
 * - Công cụ gắn với một tính năng thì biến mất khi quản trị viên tắt tính năng đó.
 */

export interface ToolContext {
  userId: number;
  timezone: string;
  flags: FeatureFlagMap;
  signal: AbortSignal;
}

export interface ToolResult {
  /** Dữ liệu gửi lại cho mô hình — sẽ được JSON hoá. */
  data: unknown;
  /** Nguồn hiển thị kèm câu trả lời. */
  sources?: AiSource[];
}

export interface AgentTool<S extends ZodTypeAny = ZodTypeAny> {
  name: string;
  /** Nhãn hiện cho người dùng khi công cụ đang chạy. */
  label: string;
  description: string;
  schema: S;
  /** Ý định mà việc gọi công cụ này thể hiện — bổ sung cho bước nhận diện ý định. */
  intent: AiIntent;
  /** Tính năng phải đang bật thì công cụ mới tồn tại. */
  requires?: FeatureKey[];
  run(ctx: ToolContext, args: z.infer<S>): Promise<ToolResult>;
}

export function defineTool<S extends ZodTypeAny>(tool: AgentTool<S>): AgentTool<S> {
  return tool;
}

export function isToolAvailable(tool: AgentTool, flags: FeatureFlagMap): boolean {
  return (tool.requires ?? []).every((key) => flags[key]);
}

export function toToolSpec(tool: AgentTool): LlmToolSpec {
  return { name: tool.name, description: tool.description, parameters: zodToJsonSchema(tool.schema) };
}

/**
 * Chuyển schema Zod sang JSON Schema cho phần mô tả công cụ — chỉ tập con công cụ dùng
 * (object, string, number, boolean, enum, optional, default). Kiểu lạ thì ném lỗi ngay
 * lúc test chứ không lặng lẽ sinh mô tả sai cho mô hình.
 */
export function zodToJsonSchema(schema: ZodTypeAny): Record<string, unknown> {
  const description = schema.description ? { description: schema.description } : {};
  const def = schema._def as { typeName: string };

  switch (def.typeName) {
    case 'ZodObject': {
      const shape = (schema as z.AnyZodObject).shape as Record<string, ZodTypeAny>;
      const required = Object.entries(shape)
        .filter(([, value]) => !value.isOptional())
        .map(([key]) => key);
      return {
        type: 'object',
        properties: Object.fromEntries(Object.entries(shape).map(([key, value]) => [key, zodToJsonSchema(value)])),
        ...(required.length ? { required } : {}),
        additionalProperties: false,
        ...description,
      };
    }
    case 'ZodString':
      return { type: 'string', ...description };
    case 'ZodNumber': {
      const isInt = (schema as z.ZodNumber)._def.checks.some((c) => c.kind === 'int');
      return { type: isInt ? 'integer' : 'number', ...description };
    }
    case 'ZodBoolean':
      return { type: 'boolean', ...description };
    case 'ZodEnum':
      return { type: 'string', enum: (schema as z.ZodEnum<[string, ...string[]]>).options, ...description };
    case 'ZodOptional':
    case 'ZodNullable':
      return { ...zodToJsonSchema((schema as z.ZodOptional<ZodTypeAny>).unwrap()), ...description };
    case 'ZodDefault':
      return { ...zodToJsonSchema((schema as z.ZodDefault<ZodTypeAny>)._def.innerType), ...description };
    case 'ZodEffects':
      return { ...zodToJsonSchema((schema as z.ZodEffects<ZodTypeAny>).innerType()), ...description };
    default:
      throw new Error(`zodToJsonSchema chưa hỗ trợ ${def.typeName}`);
  }
}
