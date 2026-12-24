// Packs the mock-ups into looks/premium/onefile/index.html. Run from the app folder:
// npx vite build --config looks/premium/vite.config.ts
import { defineConfig } from 'vite';
import base from '../../vite.config';
const app = (base as (e: { mode: string }) => Record<string, any>)({ mode: 'onefile' });
export default defineConfig({ ...app, root: 'looks/premium', build: { ...app.build, outDir: 'onefile', emptyOutDir: true } } as any);
