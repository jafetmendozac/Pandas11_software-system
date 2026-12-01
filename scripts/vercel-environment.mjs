import { writeFileSync } from 'node:fs';

const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabaseAnonKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
const url = URL.parse(supabaseUrl ?? '');

if (!url || url.protocol !== 'https:' || url.origin !== supabaseUrl?.replace(/\/$/, '')) {
  throw new Error('SUPABASE_URL debe ser el origen HTTPS del proyecto Supabase.');
}

if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(supabaseAnonKey ?? '')) {
  throw new Error('SUPABASE_PUBLISHABLE_KEY debe contener una clave pública sb_publishable_.');
}

const environment = { production: true, supabaseUrl: url.origin, supabaseAnonKey };
writeFileSync(
  new URL('../src/environments/environment.ts', import.meta.url),
  `export const environment = ${JSON.stringify(environment, null, 2)};\n`,
  { flag: 'wx' },
);
