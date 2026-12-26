import { z } from 'zod';
import { findFlat } from '@shurfa/core';

const list = (text: string): string[] => text.split(',').map((item) => item.trim()).filter(Boolean);

/** Every setting comes from the environment and is checked once, at start-up. */
const schema = z.object({
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  DATABASE_FILE: z.string().min(1).default('shurfa.db'),
  /** Comma separated list of flats that are sold, for example "2A,7C". */
  SOLD: z
    .string()
    .default('')
    .transform(list)
    .refine((ids) => ids.every((id) => findFlat(id) !== null), 'SOLD names a flat that does not exist'),
  /** Comma separated list of web origins that may call the API. */
  CORS_ORIGINS: z.string().default('http://localhost:5173').transform(list),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
}
