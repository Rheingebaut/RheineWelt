// Only for make.ts: the repository's own config looks for test files.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({ root: at('../../../..'), resolve: { alias: { '@region': at('../..') } }, test: { include: ['regions/de-0211-duesseldorf/tools/ladders/make.ts'] } });
