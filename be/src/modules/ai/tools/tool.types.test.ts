import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AiIntent, FeatureKey, allFeaturesEnabled } from '@enghabit/shared';
import { defineTool, isToolAvailable, zodToJsonSchema } from './tool.types.js';

describe('zodToJsonSchema', () => {
  it('chuyển đủ các kiểu công cụ dùng', () => {
    const schema = z
      .object({
        range: z.enum(['day', 'week']).describe('Khoảng thời gian'),
        limit: z.number().int().optional(),
        query: z.string(),
        exact: z.boolean().default(false),
      })
      .strict();
    expect(zodToJsonSchema(schema)).toEqual({
      type: 'object',
      properties: {
        range: { type: 'string', enum: ['day', 'week'], description: 'Khoảng thời gian' },
        limit: { type: 'integer' },
        query: { type: 'string' },
        exact: { type: 'boolean' },
      },
      required: ['range', 'query'],
      additionalProperties: false,
    });
  });

  it('kiểu lạ thì ném lỗi thay vì sinh mô tả sai', () => {
    expect(() => zodToJsonSchema(z.object({ when: z.date() }))).toThrow();
  });
});

describe('công cụ theo cờ tính năng', () => {
  const tool = defineTool({
    name: 'x',
    label: 'X',
    description: 'x',
    schema: z.object({}).strict(),
    intent: AiIntent.PROGRESS_ANALYSIS,
    requires: [FeatureKey.GOALS],
    run: async () => ({ data: null }),
  });

  it('biến mất khi quản trị viên tắt tính năng nó cần', () => {
    expect(isToolAvailable(tool, allFeaturesEnabled())).toBe(true);
    expect(isToolAvailable(tool, { ...allFeaturesEnabled(), [FeatureKey.GOALS]: false })).toBe(false);
  });
});
