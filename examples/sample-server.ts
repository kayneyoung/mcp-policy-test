import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Fixture } from '../src/index.js';

type Issue = { id: number; title: string; status: 'open' | 'closed' };
const names = ['list_issues', 'get_issue', 'close_issue', 'delete_issue'] as const;
const permissions: Record<string, readonly string[]> = {
  viewer: names.slice(0, 2), maintainer: names.slice(0, 3), admin: names,
};
const definitions = names.map(name => ({ name, description: `Synthetic ${name}`, inputSchema: { type: 'object' as const, properties: { id: { type: 'integer' } } } }));

export function createSampleServer({ role }: { role: string }): Fixture {
  const issues: Issue[] = [
    { id: 101, title: 'Mock issue 101', status: 'open' },
    { id: 102, title: 'Mock issue 102', status: 'open' },
    { id: 103, title: 'Mock issue 103', status: 'open' },
  ];
  const server = new Server({ name: 'synthetic-issues', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions.filter(tool => permissions[role]?.includes(tool.name)) }));
  server.setRequestHandler(CallToolRequestSchema, async request => {
    const { name, arguments: args } = request.params;
    if (!names.some(tool => tool === name)) return { isError: true, structuredContent: { code: 'TOOL_NOT_FOUND' }, content: [{ type: 'text', text: 'Tool not found' }] };
    if (!permissions[role]?.includes(name)) return { isError: true, structuredContent: { code: 'POLICY_DENIED' }, content: [{ type: 'text', text: 'Policy denied' }] };
    if (name !== 'list_issues' && (!Number.isInteger(args?.id) || !issues.some(issue => issue.id === args?.id))) return { isError: true, structuredContent: { code: 'BAD_INPUT' }, content: [{ type: 'text', text: 'Invalid issue id' }] };
    const issue = issues.find(item => item.id === args?.id);
    let data: unknown;
    switch (name) {
      case 'list_issues': data = issues; break;
      case 'get_issue': data = issue; break;
      case 'close_issue': issue!.status = 'closed'; data = issue; break;
      case 'delete_issue': issues.splice(issues.findIndex(item => item.id === args?.id), 1); data = { deleted: args?.id }; break;
    }
    return { content: [{ type: 'text', text: JSON.stringify(data) }] };
  });
  return { server, snapshot: () => structuredClone(issues) };
}
