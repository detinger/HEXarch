import { expect, test, type Locator, type Page } from '@playwright/test';

/** Double-clicking a connection edits its label inline; Alt+double-click still adds a bendpoint. */
const STUDIO = 'http://localhost:5181/';

function nodeNamed(page: Page, name: string): Locator {
  return page.locator('.react-flow__node').filter({ has: page.locator(`.am-rf-node[aria-label^="${name},"]`) });
}
async function centre(l: Locator) {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function openCampusView(page: Page) {
  await page.goto(`${STUDIO}#/examples`);
  await page.getByRole('article', { name: 'Campus service outage' }).getByRole('button', { name: 'View completed' }).click();
  await expect(nodeNamed(page, 'Student')).toBeVisible();
}

test('double-click a connection edits its label inline', async ({ page }) => {
  await openCampusView(page);
  // Student → Learner runs horizontally; the midpoint between their centres sits on the line.
  const s = await centre(nodeNamed(page, 'Student'));
  const l = await centre(nodeNamed(page, 'Learner'));
  const mid = { x: (s.x + l.x) / 2, y: (s.y + l.y) / 2 };
  const edge = page.locator('.am-rf-edge[data-relationship="r-student-learner"]');

  await page.mouse.dblclick(mid.x, mid.y);
  const input = page.getByRole('textbox', { name: 'Connection label' });
  await expect(input).toBeVisible();
  await input.fill('enrols as');
  await input.press('Enter');

  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await expect(edge).toContainText('enrols as');

  // Escape cancels without committing.
  await page.mouse.dblclick(mid.x, mid.y);
  const again = page.getByRole('textbox', { name: 'Connection label' });
  await again.fill('scratch');
  await again.press('Escape');
  await expect(edge).toContainText('enrols as');
  await expect(edge).not.toContainText('scratch');
});

test('bendpoints: right-click adds one, its centre drags it, Delete or right-click removes it', async ({ page }) => {
  await openCampusView(page);
  const s = await centre(nodeNamed(page, 'Student'));
  const l = await centre(nodeNamed(page, 'Learner'));
  const mid = { x: (s.x + l.x) / 2, y: (s.y + l.y) / 2 };
  const edge = page.locator('.am-rf-edge[data-relationship="r-student-learner"]');
  const handle = edge.locator('.am-bendpoint-handle');

  // Right-click the line: the menu adds a bendpoint there, already selected.
  await page.mouse.click(mid.x, mid.y, { button: 'right' });
  await page.getByRole('dialog', { name: 'Connection' }).getByRole('button', { name: 'Add bendpoint here' }).click();
  await expect(handle).toHaveCount(1);
  await expect(handle).toHaveClass(/is-selected/);

  // Grabbing the handle's centre (not just its ring) drags it.
  const dot = edge.locator('.am-bendpoint');
  const y0 = Number(await dot.getAttribute('cy'));
  const b = (await handle.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Number(await dot.getAttribute('cy'))).toBeGreaterThan(y0 + 30);

  // Dragged back near the line through the element centres, it snaps exactly onto it, with a guide.
  const centreY = await page.evaluate(() => {
    const el = [...document.querySelectorAll<HTMLElement>('.react-flow__node')].find((n) => n.querySelector('.am-rf-node[aria-label^="Student,"]'))!;
    const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(el.style.transform)!;
    return Number(m[2]) + el.offsetHeight / 2;
  });
  const low = (await handle.boundingBox())!;
  await page.mouse.move(low.x + low.width / 2, low.y + low.height / 2);
  await page.mouse.down();
  await page.mouse.move(low.x + low.width / 2, b.y + b.height / 2 + 3, { steps: 8 });
  await expect(edge.locator('.am-bend-guide')).toHaveCount(1);
  await page.mouse.up();
  await expect.poll(async () => Number(await dot.getAttribute('cy'))).toBe(centreY);
  await expect(edge.locator('.am-bend-guide')).toHaveCount(0);

  // Click selects it; Delete removes the bendpoint, not the connection.
  const moved = (await handle.boundingBox())!;
  await page.mouse.click(moved.x + moved.width / 2, moved.y + moved.height / 2);
  await page.keyboard.press('Delete');
  await expect(handle).toHaveCount(0);
  await expect(edge).toHaveCount(1);

  // Alt+double-click still adds one; right-clicking it offers removal.
  await page.keyboard.down('Alt');
  await page.mouse.dblclick(mid.x, mid.y);
  await page.keyboard.up('Alt');
  await expect(handle).toHaveCount(1);
  const h2 = (await handle.boundingBox())!;
  await page.mouse.click(h2.x + h2.width / 2, h2.y + h2.height / 2, { button: 'right' });
  await page.getByRole('dialog', { name: 'Connection' }).getByRole('button', { name: 'Remove this bendpoint' }).click();
  await expect(handle).toHaveCount(0);
  await expect(edge).toHaveCount(1);
});
