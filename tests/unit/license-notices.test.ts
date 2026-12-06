import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatNotices, packageDir, readLicenseNotice } from '../../scripts/license-notices.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

describe('third-party licence notices', () => {
  it('finds the package a bundled file belongs to, nested copies included', () => {
    expect(packageDir('/w/node_modules/react/cjs/react.js')).toEqual({ name: 'react', dir: '/w/node_modules/react' });
    expect(packageDir('/w/node_modules/@xyflow/react/node_modules/zustand/esm/index.mjs')).toEqual({
      name: 'zustand',
      dir: '/w/node_modules/@xyflow/react/node_modules/zustand',
    });
    expect(packageDir('/w/packages/core/src/model.ts')).toBeUndefined();
  });

  it('reads a package licence as shipped', () => {
    const n = readLicenseNotice({ name: 'react', dir: `${ROOT}node_modules/react` });
    expect(n).toMatchObject({ name: 'react', license: 'MIT' });
    expect(n.text).toMatch(/Permission is hereby granted/);
    expect(() => readLicenseNotice({ name: 'nowhere', dir: `${ROOT}node_modules/does-not-exist` })).toThrow(/cannot find/);
  });

  it('lists every package, two versions of one apart, then each licence text in full', () => {
    const text = formatNotices('Title', 'Intro.', [
      { name: 'zustand', version: '5.1.0', license: 'MIT', text: 'MIT five' },
      { name: 'react', version: '19.3.1', license: 'MIT', text: 'MIT react', alsoIn: 'also in the offline viewer' },
      { name: 'zustand', version: '4.5.7', license: 'MIT', text: 'MIT four' },
    ]);
    expect(text).toContain('Packages (3):\n- react 19.3.1 (MIT) — also in the offline viewer\n- zustand 4.5.7 (MIT)\n- zustand 5.1.0 (MIT)\n');
    expect(text.indexOf('MIT four')).toBeLessThan(text.indexOf('MIT five'));
    expect(text).toContain('zustand 5.1.0 — MIT\n');
  });
});
