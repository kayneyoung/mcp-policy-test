import { z } from 'zod';

const names = z.array(z.string().trim().min(1)).superRefine((items, ctx) => {
  if (new Set(items).size !== items.length) ctx.addIssue({ code: 'custom', message: 'duplicate tool name' });
});
const roleSchema = z.object({
  canList: names,
  canCall: names,
  denied: names,
  sampleArgs: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
}).strict();
const schema = z.object({ roles: z.record(z.string().trim().min(1), roleSchema) }).strict().superRefine((value, ctx) => {
  const entries = Object.entries(value.roles);
  if (!entries.length) ctx.addIssue({ code: 'custom', message: 'at least one role is required' });
  const known = new Set(entries.flatMap(([, role]) => [...role.canList, ...role.canCall, ...role.denied]));
  for (const [name, role] of entries) {
    if (!role.canList.length && !role.canCall.length && !role.denied.length) ctx.addIssue({ code: 'custom', message: `empty role: ${name}` });
    for (const tool of role.canList) if (!role.canCall.includes(tool)) ctx.addIssue({ code: 'custom', message: `${name}: listed tool must be callable: ${tool}` });
    for (const tool of role.denied) if (role.canList.includes(tool) || role.canCall.includes(tool)) ctx.addIssue({ code: 'custom', message: `${name}: denied/allowed overlap: ${tool}` });
    for (const tool of known) if (!role.canCall.includes(tool) && !role.denied.includes(tool)) ctx.addIssue({ code: 'custom', message: `${name}: unclassified tool: ${tool}` });
    for (const tool of Object.keys(role.sampleArgs ?? {})) if (!known.has(tool)) ctx.addIssue({ code: 'custom', message: `${name}: unknown sampleArgs tool: ${tool}` });
  }
});

export type Policy = z.infer<typeof schema>;
export function definePolicy(config: unknown): Policy { return schema.parse(config); }
