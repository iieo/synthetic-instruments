// Resolve hook for the Node tests: extensionless and "@/..." imports of the app's TypeScript sources.
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../src/', import.meta.url);
const isFile = (u) => { const p = fileURLToPath(u); return existsSync(p) && statSync(p).isFile(); };

export async function resolve(specifier, context, next) {
  let spec = specifier;
  if (spec.startsWith('@/')) spec = new URL(spec.slice(2), SRC).href;
  const relative = spec.startsWith('./') || spec.startsWith('../') || spec.startsWith('file:');
  if (relative && context.parentURL) {
    const base = new URL(spec, context.parentURL).href;
    for (const ext of ['', '.ts', '/index.ts']) {
      if (isFile(new URL(base + ext))) return { url: base + ext, shortCircuit: true };
    }
  }
  return next(specifier, context);
}
