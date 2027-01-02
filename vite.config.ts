/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import pkg from './package.json' with { type: 'json' };

// Tizen 4.0 (Chrome 56) and webOS 4.x (Chromium 53) have no ES module scripts and load the app from file://,
// so ship a classic deferred script instead of type="module" + crossorigin.
const classicScript: Plugin = {
  name: 'classic-script',
  apply: 'build',
  transformIndexHtml(html) {
    const out = html.replace(/\s+type="module"/g, ' defer').replace(/\s+crossorigin(="[^"]*")?/g, '');
    if (/type="module"|crossorigin/.test(out)) throw new Error('classic-script: module script left in index.html');
    return out;
  },
};

// The browser page fits the window and has no TV scripts.
const webPage: Plugin = {
  name: 'web-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => {
      const out = html
        .replace('/src/main.tsx', '/src/web/main.ts')
        .replace('width=1920, height=1080', 'width=device-width, initial-scale=1')
        .replace(/<script>\s*\/\/ AVPlay[\s\S]*?<\/script>\s*/, '')
        .replace('</title>', '</title>\n    <link rel="icon" href="/web/favicon.ico" />');
      if (/WEBAPIS|1920/.test(out)) throw new Error('web-page: TV parts left in index.html');
      return out;
    },
  },
};

// `--mode web`: the same app as the Web UI that Elementum serves at /web/ (only index.html and static/).
export default defineConfig(({ mode }) => {
  const web = mode === 'web';
  return {
    base: web ? '/web/' : './',
    publicDir: web ? false : 'public',
    plugins: [preact(), web ? webPage : classicScript],
    resolve: web ? { alias: { '@noriginmedia/norigin-spatial-navigation': '/src/web/no-spatial.ts' } } : undefined,
    test: { css: true }, // else test/css.test.ts gets empty files
    define: { __APP_VERSION__: JSON.stringify(pkg.version), __WEB__: JSON.stringify(web) },
    build: {
      target: web ? 'baseline-widely-available' : 'chrome53',
      outDir: web ? 'dist-web' : 'dist',
      assetsDir: web ? 'static' : 'assets',
      modulePreload: false,
      // One file for the TVs; browsers load the live TV player only when it is needed.
      rolldownOptions: { output: { format: web ? 'es' : 'iife' } },
    },
    // Everything outside /web/ is Elementum.
    server: web ? { proxy: { '^/(?!web(/|$))': loadEnv(mode, '.', 'ELEMENTUM_').ELEMENTUM_URL || 'http://127.0.0.1:65220' } } : undefined,
  };
});
