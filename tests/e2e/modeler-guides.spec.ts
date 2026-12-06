import { expect, test, type Locator, type Page } from '@playwright/test';

/** Smart guides while dragging elements, and straight segments that follow a moved element. */
const STUDIO = 'http://localhost:5181/';

function nodeNamed(page: Page, name: string): Locator {
  return page.locator('.react-flow__node').filter({ has: page.locator(`.am-rf-node[aria-label^="${name},"]`) });
}
async function centre(l: Locator) {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
/** Flow-space box of a root node, read from React Flow's transform. */
async function flowBox(page: Page, name: string) {
  return page.evaluate((n) => {
    const el = [...document.querySelectorAll<HTMLElement>('.react-flow__node')].find((e) => e.querySelector(`.am-rf-node[aria-label^="${n},"]`))!;
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(el.style.transform)!;
    return { x: Number(m[1]), y: Number(m[2]), w: el.offsetWidth, h: el.offsetHeight };
  }, name);
}
async function openCampusView(page: Page) {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(`${STUDIO}#/examples`);
  await page.getByRole('article', { name: 'Campus service outage' }).getByRole('button', { name: 'View completed' }).click();
  await expect(nodeNamed(page, 'Student')).toBeVisible();
}

test('a dragged element snaps into line with others and shows a guide', async ({ page }) => {
  await openCampusView(page);
  // Grid snapping off (G), so the drop point is exactly where the pointer leaves it.
  await page.getByRole('button', { name: 'Snap to grid' }).click();
  const row = await flowBox(page, 'Learner');
  const node = nodeNamed(page, 'Submit coursework');
  const c = await centre(node);
  // Move it well away, then back to just below its row: it snaps onto the row's centre line.
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  // A 1px nudge starts the drag first: React Flow measures the grab offset where the drag begins.
  await page.mouse.move(c.x + 1, c.y + 1);
  await page.mouse.move(c.x + 10, c.y + 60, { steps: 6 });
  await page.mouse.move(c.x + 10, c.y + 3, { steps: 6 });
  await expect(page.locator('.am-align-guides line')).not.toHaveCount(0);
  await page.screenshot({ path: 'test-results/guides-drag.png' });
  await page.mouse.up();
  await expect(page.locator('.am-align-guides')).toHaveCount(0);
  const after = await flowBox(page, 'Submit coursework');
  expect(after.y + after.h / 2).toBe(row.y + row.h / 2);
});

test('a right-angled connection stays square when its element moves', async ({ page }) => {
  await openCampusView(page);
  const a = await centre(nodeNamed(page, 'Learning management system'));
  const b = await centre(nodeNamed(page, 'Store submissions'));
  // Make the diagonal an L: add a bendpoint and drop it on the corner (it snaps onto both centres).
  await page.mouse.click((a.x + b.x) / 2, (a.y + b.y) / 2, { button: 'right' });
  await page.getByRole('dialog', { name: 'Connection' }).getByRole('button', { name: 'Add bendpoint here' }).click();
  const h = (await page.locator('.am-bendpoint-handle').boundingBox())!;
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 2, a.y + 2, { steps: 8 });
  await page.mouse.up();
  const dot = page.locator('.am-bendpoint');
  const store = await flowBox(page, 'Store submissions');
  await expect.poll(async () => Number(await dot.getAttribute('cx'))).toBe(store.x + store.w / 2);

  // Move Store submissions sideways (Alt: no snapping): the vertical leg follows it.
  const s = await centre(nodeNamed(page, 'Store submissions'));
  await page.mouse.move(s.x, s.y);
  await page.keyboard.down('Alt');
  await page.mouse.down();
  await page.mouse.move(s.x + 70, s.y, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  const moved = await flowBox(page, 'Store submissions');
  expect(moved.x).not.toBe(store.x);
  // Select the connection again to see its bendpoint: it sits over the moved element's centre.
  await page.mouse.click((a.x + b.x) / 2 + 20, a.y, { button: 'right' });
  await page.keyboard.press('Escape');
  await expect.poll(async () => Number(await page.locator('.am-bendpoint').getAttribute('cx'))).toBe(moved.x + moved.w / 2);
  await page.screenshot({ path: 'test-results/guides-route.png' });
});
