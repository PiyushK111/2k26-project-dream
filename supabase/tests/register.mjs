// Lets Node's own test runner import the app's TypeScript: "@/x" and extensionless paths.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = new URL('../../src/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/id') return next(new URL('./stub-id.ts', import.meta.url).href, context);
    const target = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), src)
      : specifier.startsWith('.') && context.parentURL?.startsWith('file:') && !context.parentURL.includes('node_modules')
        ? new URL(specifier, context.parentURL)
        : null;
    if (target && !existsSync(fileURLToPath(target)) && existsSync(`${fileURLToPath(target)}.ts`)) {
      return next(pathToFileURL(`${fileURLToPath(target)}.ts`).href, context);
    }
    return next(target ? target.href : specifier, context);
  },
});
