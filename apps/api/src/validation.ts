import { z } from 'zod';
export const id = z.uuid();
export const name = z.string().trim().min(1).max(150);
export const notes = z.string().trim().max(5000);
export const required = notes.min(1);
export const email = z.email().max(254).transform(value => value.toLowerCase());
export const password = z.string().min(12).max(128);
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(150).default(''),
  projectId: id.optional(),
  assetId: id.optional(),
  engineerId: id.optional(),
  typeId: id.optional(),
  status: z.enum(['REGISTERED', 'DRAFT', 'COMPLETED', 'NEEDS_FOLLOW_UP']).optional(),
  sort: z.enum(['newest', 'oldest', 'tag']).default('newest'),
  submitted: z.enum(['true', 'false']).optional(),
  mine: z.enum(['true', 'false']).default('false'),
});
export const pageOptions = ({ page, limit }: { page: number; limit: number }) => ({ skip: (page - 1) * limit, take: limit });
export const assetInput = z.object({
  projectId: id, serial: name.transform(v => v.toUpperCase()), tag: name.transform(v => v.toUpperCase()),
  brand: name, model: name, processor: name, ram: name, storage: name, condition: name, remarks: notes.default(''),
});
export const serviceInput = z.object({
  requestId: id, assetId: id, typeId: id, arrivalDate: z.iso.date(), before: required,
});
export const submission = z.object({
  after: required, remarks: notes.default(''), status: z.enum(['COMPLETED', 'NEEDS_FOLLOW_UP']),
  repair: z.object({ problem: required, diagnosis: required, actions: required, tests: required }).optional(),
  cleaning: z.object({ observations: notes, completed: z.array(name).max(40) }).optional(),
  components: z.array(z.object({
    name, action: z.enum(['MISSING', 'FAULTY', 'REPAIRED', 'REPLACED']), details: notes,
  })).max(60).default([]),
}).superRefine(({ components }, ctx) => {
  const seen = new Set<string>();
  for (const [index, component] of components.entries()) {
    const key = component.name.toLowerCase() + ':' + component.action;
    if (seen.has(key) || (component.action === 'REPLACED' && !component.details)) {
      ctx.addIssue({ code: 'custom', path: ['components', index], message: 'Use unique components per action and supply replacement details.' });
    }
    seen.add(key);
  }
});
