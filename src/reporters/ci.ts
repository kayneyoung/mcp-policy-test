import type { Verification } from '../runner.js';

export function formatCi(result: Verification): string {
  if (result.passed) return 'MCP policy: PASS';
  return ['MCP policy: FAIL', ...result.violations.map(v =>
    `role=${v.role} surface=${v.surface}${v.tool ? ` tool=${v.tool}` : ''} kind=${v.kind} expected=${v.expected} actual=${v.actual}`
  )].join('\n');
}
