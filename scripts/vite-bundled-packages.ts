/**
 * Vite plugin that records which npm packages actually end up in a build (modules with rendered
 * code), so their licence notices ship with it. The viewer writes the list as
 * bundled-packages.json (scripts/inline-viewer.mjs embeds the notices in every exported file);
 * the Studio writes THIRD-PARTY-NOTICES.txt. Worker bundles are separate builds: give them
 * `worker()`, which adds their packages to the same list.
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { packageDir, type BundledPackage } from './license-notices.ts';

export interface BundledPackagesOptions {
  /** Emit the package list as this JSON asset. */
  json?: string;
  /** Emit a plain-text notices file with every licence text, built by `render` from the package list. */
  notices?: { fileName: string; render: (packages: BundledPackage[]) => string };
}

export function bundledPackages(options: BundledPackagesOptions): { plugin: Plugin; worker: () => Plugin } {
  const require = createRequire(import.meta.url);
  // By directory: two versions of one package (a nested copy under another package) are both listed.
  const packages = new Map<string, BundledPackage>();
  const add = (pkg: { name: string; dir: string }, bytes: number) => {
    const current = packages.get(pkg.dir);
    if (current) {
      current.bytes += bytes;
      return;
    }
    const manifest = JSON.parse(readFileSync(join(pkg.dir, 'package.json'), 'utf8')) as { version?: string };
    packages.set(pkg.dir, { ...pkg, version: manifest.version ?? '', bytes });
  };
  const collect = (bundle: Record<string, { type: string; modules?: Record<string, { renderedLength: number }> }>) => {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== 'chunk' || !chunk.modules) continue;
      for (const [id, info] of Object.entries(chunk.modules)) {
        if (info.renderedLength === 0) continue;
        const path = id.replace(/\\/g, '/').replace(/\?.*$/, '');
        const pkg = packageDir(path);
        if (pkg) add(pkg, info.renderedLength);
        else if (path.startsWith('\0') && path.includes('rolldown')) {
          // Bundler runtime helpers (CommonJS interop) are rolldown code.
          const dir = packageDir(require.resolve('rolldown').replace(/\\/g, '/'));
          if (dir) add(dir, info.renderedLength);
        }
      }
    }
  };
  const sorted = () => [...packages.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, 'en', { numeric: true }));
  return {
    plugin: {
      name: 'hexarch-bundled-packages',
      apply: 'build',
      buildStart() {
        packages.clear();
      },
      generateBundle(_options, bundle) {
        collect(bundle);
        if (options.json) this.emitFile({ type: 'asset', fileName: options.json, source: `${JSON.stringify(sorted(), null, 2)}\n` });
        if (options.notices) this.emitFile({ type: 'asset', fileName: options.notices.fileName, source: options.notices.render(sorted()) });
      },
    },
    worker: () => ({
      name: 'hexarch-bundled-packages-worker',
      apply: 'build',
      generateBundle(_options, bundle) {
        collect(bundle);
      },
    }),
  };
}
