import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import type { Policy } from './policy.js';

export type Surface = 'policy' | 'discovery' | 'execution' | 'state';
export type ViolationKind = 'unclassified' | 'list_mismatch' | 'allowed_rejected' | 'denial_missing' | 'bad_input' | 'missing_tool' | 'transport_failure' | 'internal_failure' | 'state_changed';
export type Violation = { role: string; surface: Surface; kind: ViolationKind; expected: string; actual: string; tool?: string };
export type Verification = { passed: boolean; violations: Violation[] };
export type Fixture = { server: Server; snapshot: () => unknown };
export type ServerFactory = (context: { role: string }) => Fixture | Promise<Fixture>;
export type VerifyOptions = { createServer: ServerFactory; policy: Policy; defaultArgs?: Record<string, Record<string, unknown>> };

const codeOf = (result: unknown): unknown => {
  if (typeof result !== 'object' || result === null || !('structuredContent' in result)) return undefined;
  const content = result.structuredContent;
  return typeof content === 'object' && content !== null && 'code' in content ? content.code : undefined;
};
const isErrorResult = (result: unknown): boolean => typeof result === 'object' && result !== null && 'isError' in result && result.isError === true;
const denial = (result: unknown) => isErrorResult(result) && codeOf(result) === 'POLICY_DENIED';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sorted = (values: Iterable<string>) => [...values].sort();

async function session<T>(factory: ServerFactory, role: string, action: (client: Client, fixture: Fixture) => Promise<T>): Promise<T> {
  const fixture = await factory({ role });
  const client = new Client({ name: 'mcp-policy-test', version: '0.1.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await fixture.server.connect(serverTransport);
    await client.connect(clientTransport);
    return await action(client, fixture);
  } finally {
    await Promise.allSettled([client.close(), fixture.server.close(), clientTransport.close(), serverTransport.close()]);
  }
}

function classify(error: unknown): ViolationKind {
  if (error instanceof McpError) {
    if (error.code === ErrorCode.InvalidParams) return 'bad_input';
    if (error.code === ErrorCode.MethodNotFound) return 'missing_tool';
    if (error.code === ErrorCode.ConnectionClosed || error.code === ErrorCode.RequestTimeout) return 'transport_failure';
  }
  return 'internal_failure';
}

export async function verifyPolicy({ createServer, policy, defaultArgs = {} }: VerifyOptions): Promise<Verification> {
  const violations: Violation[] = [];
  const known = new Set(Object.values(policy.roles).flatMap(r => [...r.canList, ...r.canCall, ...r.denied]));
  const add = (role: string, surface: Surface, kind: ViolationKind, expected: string, actual: string, tool?: string) => violations.push({ role, surface, kind, expected, actual, ...(tool ? { tool } : {}) });
  for (const [role, rules] of Object.entries(policy.roles)) {
    try {
      const discovered = await session(createServer, role, async client => sorted((await client.listTools()).tools.map(t => t.name)));
      const extra = discovered.filter(name => !known.has(name));
      for (const tool of extra) add(role, 'policy', 'unclassified', 'tool classified in policy', 'unclassified discovered tool', tool);
      if (!same(discovered, sorted(rules.canList))) add(role, 'discovery', 'list_mismatch', sorted(rules.canList).join(', ') || '(none)', discovered.join(', ') || '(none)');
    } catch (error) { add(role, 'discovery', classify(error), 'successful tools/list', classify(error)); }
    for (const tool of [...rules.canCall, ...rules.denied]) {
      const allowed = rules.canCall.includes(tool);
      const args = rules.sampleArgs?.[tool] ?? defaultArgs[tool] ?? {};
      try {
        await session(createServer, role, async (client, fixture) => {
          const before = fixture.snapshot();
          try {
            const result = await client.callTool({ name: tool, arguments: args });
            if (allowed) {
              if (isErrorResult(result)) add(role, 'execution', denial(result) ? 'allowed_rejected' : codeOf(result) === 'BAD_INPUT' ? 'bad_input' : codeOf(result) === 'TOOL_NOT_FOUND' ? 'missing_tool' : 'internal_failure', 'successful call', denial(result) ? 'policy denial' : codeOf(result) === 'BAD_INPUT' ? 'bad input' : codeOf(result) === 'TOOL_NOT_FOUND' ? 'missing tool' : 'other tool error', tool);
            } else {
              if (!denial(result)) add(role, 'execution', codeOf(result) === 'BAD_INPUT' ? 'bad_input' : codeOf(result) === 'TOOL_NOT_FOUND' ? 'missing_tool' : 'denial_missing', 'POLICY_DENIED fixture result', isErrorResult(result) ? 'other tool error' : 'successful call', tool);
              if (!same(before, fixture.snapshot())) add(role, 'state', 'state_changed', 'unchanged snapshot', 'changed snapshot', tool);
            }
          } catch (error) { add(role, 'execution', classify(error), allowed ? 'successful call' : 'POLICY_DENIED fixture result', classify(error), tool); }
        });
      } catch (error) { add(role, 'execution', classify(error), 'connected fixture', classify(error), tool); }
    }
  }
  return { passed: violations.length === 0, violations };
}
