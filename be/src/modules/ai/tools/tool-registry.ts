import type { FeatureFlagMap } from '@enghabit/shared';
import { CONTENT_TOOLS } from './content.tools.js';
import { LEARNING_TOOLS } from './learning.tools.js';
import { SYSTEM_TOOLS } from './system.tools.js';
import { isToolAvailable, type AgentTool } from './tool.types.js';

/**
 * Sổ đăng ký công cụ. Thêm công cụ mới = viết bằng `defineTool` rồi thêm vào một trong ba
 * nhóm — Agent không cần sửa.
 */
export const ALL_TOOLS: AgentTool[] = [...SYSTEM_TOOLS, ...LEARNING_TOOLS, ...CONTENT_TOOLS];

export interface ToolRegistry {
  available(flags: FeatureFlagMap): AgentTool[];
  find(name: string): AgentTool | undefined;
}

export function createToolRegistry(tools: AgentTool[] = ALL_TOOLS): ToolRegistry {
  const byName = new Map(tools.map((t) => [t.name, t]));
  return {
    available: (flags) => tools.filter((t) => isToolAvailable(t, flags)),
    find: (name) => byName.get(name),
  };
}
