import { describe, expect, it } from 'vitest';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { definePolicy, formatCi, verifyPolicy } from '../src/index.js';
import { policy } from '../examples/access.policy.js';
import { createSampleServer } from '../examples/sample-server.js';

describe('local SDK policy fixture', () => {
  it('checks all roles through linked transports and fresh state', async () => {
    const result = await verifyPolicy({ createServer: createSampleServer, policy });
    expect(result).toEqual({ passed: true, violations: [] });
    expect(formatCi(result)).toBe('MCP policy: PASS');
  });
  it('rejects overlap, duplicate names, empty roles, and incomplete matrices', () => {
    expect(() => definePolicy({ roles: {} })).toThrow();
    expect(() => definePolicy({ roles: { a: { canList: [], canCall: [], denied: [] } } })).toThrow();
    expect(() => definePolicy({ roles: { a: { canList: ['x', 'x'], canCall: ['x'], denied: [] } } })).toThrow();
    expect(() => definePolicy({ roles: { a: { canList: ['x'], canCall: ['x'], denied: ['x'] } } })).toThrow();
    expect(() => definePolicy({ roles: { a: { canList: ['x'], canCall: ['x'], denied: [] }, b: { canList: [], canCall: [], denied: ['y'] } } })).toThrow();
  });
  it('catches a newly discovered unclassified tool', async () => {
    const createServer = ({ role }: { role: string }) => {
      const fixture = createSampleServer({ role });
      fixture.server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [{ name: 'surprise_tool', inputSchema: { type: 'object' } }] }));
      const original = fixture.snapshot;
      return { ...fixture, snapshot: original };
    };
    const result = await verifyPolicy({ createServer, policy });
    expect(result.violations.some(v => v.kind === 'unclassified' && v.tool === 'surprise_tool')).toBe(true);
    expect(result.violations.some(v => v.kind === 'list_mismatch')).toBe(true);
  });
  it('does not accept other tool errors as policy denials and prints sanitized mock failures', async () => {
    const createServer = ({ role }: { role: string }) => {
      const server = new Server({ name: 'mock-error', version: '0.1.0' }, { capabilities: { tools: {} } });
      server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
      server.setRequestHandler(CallToolRequestSchema, async () => ({ isError: true, structuredContent: { code: 'BAD_INPUT' }, content: [{ type: 'text', text: 'private payload' }] }));
      return { server, snapshot: () => ({}) };
    };
    const result = await verifyPolicy({ createServer, policy });
    expect(result.violations.some(v => v.kind === 'bad_input')).toBe(true);
    const output = formatCi(result);
    expect(output).toContain('role=viewer surface=execution');
    expect(output).toContain('expected=POLICY_DENIED fixture result actual=other tool error');
    expect(output).not.toContain('private payload');
  });
});
