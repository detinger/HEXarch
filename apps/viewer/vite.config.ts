import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { bundledPackages } from '../../scripts/vite-bundled-packages.ts';

/**
 * Offline viewer build (PLAN.md 2.9). One JS chunk, one CSS file, every asset inlined;
 * scripts/inline-viewer.mjs then folds them into dist/viewer-template.html, with the licence
 * notices of the packages listed in dist/bundled-packages.json.
 */

/**
 * Development only: the CSP placeholder is filled by scripts/inline-viewer.mjs after the
 * build. The dev server needs inline scripts (React refresh), so drop the unfilled meta.
 */
function devWithoutCsp(): Plugin {
  return {
    name: 'hexarch-dev-without-csp',
    apply: 'serve',
    transformIndexHtml: (html) => html.replace(/\s*<meta http-equiv="Content-Security-Policy" content="__HEXARCH_CSP__" \/>/, ''),
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), bundledPackages({ json: 'bundled-packages.json' }).plugin, devWithoutCsp()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    sourcemap: false,
    reportCompressedSize: false,
    rolldownOptions: {
      output: {
        codeSplitting: false,
      },
    },
  },
});
