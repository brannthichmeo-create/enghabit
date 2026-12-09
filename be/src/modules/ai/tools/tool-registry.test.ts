import { describe, expect, it, vi } from 'vitest';
import { FeatureKey, allFeaturesEnabled } from '@enghabit/shared';

// Sổ công cụ kéo theo service của các module (Prisma, logger) — test chỉ soi schema và
// cờ, không chạm DB, nên thay cấu hình môi trường bằng giá trị giả.
vi.mock('../../../config/env.js', () => ({
  env: {
    NODE_ENV: 'test',
    DATABASE_URL: 'mysql://test@localhost:3306/test',
    JWT_ACCESS_SECRET: 'test-access-secret-0123456789',
    JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789',
    LLM_PROVIDER: 'none',
  },
  isProduction: false,
}));
vi.mock('../../../lib/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn(), child: () => ({}) },
  jobLogger: {},
}));

const { ALL_TOOLS, createToolRegistry } = await import('./tool-registry.js');
const { toToolSpec } = await import('./tool.types.js');

const IDENTITY_FIELDS = /^(user_?id|userid|owner_?id|uid|account_?id|email)$/i;

describe('bộ công cụ thật của trợ lý', () => {
  it('tên công cụ không trùng', () => {
    const names = ALL_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it.each(ALL_TOOLS.map((t) => [t.name, t] as const))('%s: không có trường danh tính và từ chối trường lạ', (_name, tool) => {
    const spec = toToolSpec(tool);
    const properties = Object.keys((spec.parameters.properties as Record<string, unknown>) ?? {});
    expect(properties.filter((p) => IDENTITY_FIELDS.test(p))).toEqual([]);
    expect(spec.parameters.additionalProperties).toBe(false);
    expect(tool.schema.safeParse({ userId: 5 }).success).toBe(false);
  });

  it('tắt tính năng thì công cụ của nó biến mất', () => {
    const registry = createToolRegistry();
    const all = registry.available(allFeaturesEnabled()).map((t) => t.name);
    const withoutGoals = registry
      .available({ ...allFeaturesEnabled(), [FeatureKey.GOALS]: false })
      .map((t) => t.name);
    expect(all).toContain('get_goals_progress');
    expect(withoutGoals).not.toContain('get_goals_progress');
  });
});
