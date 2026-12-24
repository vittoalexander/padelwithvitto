import { defineConfig, type Plugin } from 'vitest/config';

/** `npm run onefile` packs the whole app into onefile/index.html, handy for sending to a phone. */
const pack = (): Plugin => ({
  name: 'pack', enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) {
    const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
    if (page?.type !== 'asset') return;
    // The tap map's background worker travels inside the page too.
    const worker = Object.values(bundle).find((f) => f.fileName.includes('maplibre-gl-worker'));
    const code = worker?.type === 'asset' ? String(worker.source) : '';
    const inline = `URL.createObjectURL(new Blob([${JSON.stringify(code)}],{type:'text/javascript'}))`;
    let html = String(page.source).replace(/<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>/g, '');
    for (const f of Object.values(bundle)) {
      if (f.type === 'chunk') html = html.replace('</body>', () => `<script type="module">${f.code.replace(/(['"`]{2}\+)?new URL\([^()]*maplibre-gl-worker[^()]*\)\.href/, () => inline).replace(/<\/script/g, '<\\/script')}</script></body>`);
      else if (f.fileName.endsWith('.css')) html = html.replace('</head>', () => `<style>${f.source}</style></head>`);
      if (f !== page) delete bundle[f.fileName];
    }
    page.source = html;
  } },
});

export default defineConfig(({ mode }) => ({
  base: './',
  worker: { format: 'es' as const },
  build: mode === 'onefile'
    ? { target: 'es2022', outDir: 'onefile', assetsInlineLimit: 1e8, cssCodeSplit: false, chunkSizeWarningLimit: 5000, rolldownOptions: { output: { codeSplitting: false } } }
    : { target: 'es2022', chunkSizeWarningLimit: 1200 },
  plugins: mode === 'onefile' ? [pack()] : [],
  test: { include: ['tests/**/*.test.ts'] },
}));
