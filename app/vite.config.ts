import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const hash = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
// WebKit adds this exact style to native <select> controls.
const selectStyle = hash('text-overflow:inherit');
const contentPolicy = (script = "'self'", style = "'self'", connect = "'self'") => [
  "default-src 'none'", `script-src ${script}`, `style-src ${style}`,
  `style-src-attr 'unsafe-hashes' ${selectStyle}`,
  "img-src 'self' data:", `connect-src ${connect}`, "base-uri 'none'", "form-action 'none'",
].join('; ');
const assets = ['data/starter.json', 'data/manifest.json', 'exhibits/four-muon.json',
  ...Array.from({ length: 10 }, (_, i) => `data/events-${String(i).padStart(2, '0')}.json`)];

export default defineConfig(({ command }) => ({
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
          content: contentPolicy(),
        },
      }];
    },
    generateBundle() {
      // Ship only the two reviewed extracts; never copy unrelated files from public/.
      for (const fileName of assets) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(new URL(`./public/${fileName}`, import.meta.url)) });
      }
      this.emitFile({
        type: 'asset',
        fileName: 'THIRD_PARTY_NOTICES.md',
        source: readFileSync(new URL('./THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8'),
      });
    },
  }, {
    name: 'offline-html',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const asset = (name: string) => {
          const file = bundle[name];
          if (file?.type !== 'asset') throw new Error(`Missing asset: ${name}`);
          return Buffer.from(file.source).toString('utf8');
        };
        const html = asset('index.html');
        const script = html.match(/<script [^>]*src="\.\/([^"]+)"><\/script>/);
        const style = html.match(/<link [^>]*href="\.\/([^"]+\.css)">/);
        const entry = script && bundle[script[1]];
        if (!script || !style || entry?.type !== 'chunk') throw new Error('Missing app bundles');
        const js = entry.code;
        const css = asset(style[1]);
        if (/<\/script/i.test(js) || /<\/style/i.test(css)) throw new Error('Unsafe inline asset');

        // Keep the chunks separate so opening a single event only parses the starter.
        const data = assets.map(name =>
          `<script type="application/json" id="${name}">${asset(name).replaceAll('<', '\\u003c')}</script>`);
        const notices = encodeURIComponent(asset('THIRD_PARTY_NOTICES.md'));
        const source = html
          .replace(/(http-equiv="Content-Security-Policy" content=")[^"]+"/,
            `$1${contentPolicy(hash(js), hash(css), "'none'")}"`)
          .replace(style[0], () => `<style>${css}</style>`)
          .replace(script[0], () => `${data.join('\n')}\n<meta name="notices" content="${notices}">\n<script type="module">${js}</script>`);
        this.emitFile({ type: 'asset', fileName: 'ParticleReplay.html', source });
      },
    },
  }],
}));
