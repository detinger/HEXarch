/**
 * Licence notices for the npm packages a build bundles: which packages ended up in the output
 * (see vite-bundled-packages.ts) and the licence texts they ship. Shared by the offline viewer
 * (scripts/inline-viewer.mjs embeds the notices in every exported HTML file) and the Studio build
 * (THIRD-PARTY-NOTICES.txt). Plain TypeScript that Node ≥ 22.18 runs with type stripping.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface BundledPackage {
  name: string;
  version: string;
  /** Package directory, for reading LICENSE files. */
  dir: string;
  /** Rendered bytes contributed to the bundle. */
  bytes: number;
}

export interface PackageNotice {
  name: string;
  version: string;
  /** SPDX expression from package.json. */
  license: string;
  /** The package's LICENSE (and NOTICE) files, as shipped. */
  text: string;
}

/** Directory of an npm package given any file path inside it. */
export function packageDir(path: string): { name: string; dir: string } | undefined {
  const marker = '/node_modules/';
  const at = path.lastIndexOf(marker);
  if (at === -1) return undefined;
  const parts = path.slice(at + marker.length).split('/');
  const name = parts[0].startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
  return { name, dir: path.slice(0, at + marker.length) + name };
}

const LICENSE_FILE = /^(licen[cs]e|copying)([.-].*)?$/i;
const NOTICE_FILE = /^notice(\.(md|txt))?$/i;

/** The licence notice of a bundled package. Throws when the package ships no licence file. */
export function readLicenseNotice(pkg: { name: string; version?: string; dir: string }): PackageNotice {
  if (!pkg.dir || !existsSync(pkg.dir)) throw new Error(`cannot find package directory for ${pkg.name}`);
  const manifest = JSON.parse(readFileSync(join(pkg.dir, 'package.json'), 'utf8')) as { version?: string; license?: string | { type?: string } };
  const entries = readdirSync(pkg.dir);
  const files = entries.filter((f) => LICENSE_FILE.test(f)).sort();
  if (files.length === 0) throw new Error(`no LICENSE file in ${pkg.dir} for bundled package ${pkg.name}`);
  const notice = entries.filter((f) => NOTICE_FILE.test(f));
  const text = [...files, ...notice].map((f) => readFileSync(join(pkg.dir, f), 'utf8').trim()).join('\n\n');
  const license = typeof manifest.license === 'string' ? manifest.license : (manifest.license?.type ?? 'SEE LICENSE TEXT');
  return { name: pkg.name, version: manifest.version ?? pkg.version ?? '', license, text };
}

/**
 * Plain-text notices file: a heading, the package list, then every licence text in full.
 * `alsoIn` marks packages that (also) come from another bundle, such as the offline viewer.
 */
export function formatNotices(title: string, intro: string, notices: (PackageNotice & { alsoIn?: string })[]): string {
  const rule = '='.repeat(72);
  const sorted = [...notices].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, 'en', { numeric: true }));
  const list = sorted.map((n) => `- ${n.name} ${n.version} (${n.license})${n.alsoIn ? ` — ${n.alsoIn}` : ''}`);
  const texts = sorted.map((n) => `${rule}\n${n.name} ${n.version} — ${n.license}\n${rule}\n\n${n.text}\n`);
  return [title, '', intro, '', `Packages (${sorted.length}):`, ...list, '', ...texts].join('\n');
}
