import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

// WebKit adds this exact style to native <select> controls. Allow only that
// attribute value, keeping all other inline CSS and scripts blocked.
const selectStyle = createHash('sha256').update('text-overflow:inherit').digest('base64');
const contentPolicy = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'",
  `style-src-attr 'unsafe-hashes' 'sha256-${selectStyle}'`,
  "img-src 'self' data:", "connect-src 'self'", "base-uri 'none'", "form-action 'none'",
].join('; ');

export default defineConfig(({ command }) => ({
  // Use the same build at the Pages project path and the domain root.
  base: command === 'build' ? './' : '/particle-replay/',
  envDir: false,
  // Vite's publicDir middleware skips fs.deny. Serve both data directories
  // through the normal file checks in development and emit only listed files.
  publicDir: false,
  resolve: { alias: { '/data': '/public/data', '/exhibits': '/public/exhibits' } },
  server: {
    host: '127.0.0.1',
    watch: { ignored: ['**/.local/**', '**/test-results/**', '**/ParticleReplay-Starter/**', '**/Bilder/**'] },
    fs: {
      deny: ['.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.DS_Store',
        '**/.git/**', '**/.local/**', '**/.npm/**', '**/test-results/**', '**/Bilder/**', '**/ParticleReplay-Starter/**',
        '**/.vscode/**', '**/.idea/**', '**/*.local.md', '**/START-*.md',
        '**/AGENTS.md', '**/PROJECT-SPEC.md', '**/TASKS.md', '**/docs/**'],
    },
  },
  preview: { host: '127.0.0.1' },
  plugins: [{
    name: 'reviewed-static-site',
    apply: 'build',
    transformIndexHtml() {
      return [{
        tag: 'meta', injectTo: 'head-prepend',
        attrs: {
          'http-equiv': 'Content-Security-Policy',
          content: contentPolicy,
        },
      }];
    },
    generateBundle() {
      // Ship only the two reviewed extracts; never copy unrelated files from public/.
      const assets = ['data/starter.json', 'data/manifest.json', 'exhibits/four-muon.json',
        ...Array.from({ length: 10 }, (_, i) => `data/events-${String(i).padStart(2, '0')}.json`)];
      for (const fileName of assets) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(`./public/${fileName}`, import.meta.url)) });
      }
      this.emitFile({
        type: 'asset',
        fileName: 'THIRD_PARTY_NOTICES.md',
        source: readFileSync(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8'),
      });
    },
  }],
}));
