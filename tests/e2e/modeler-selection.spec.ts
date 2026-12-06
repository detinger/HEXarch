import { expect, test, type Locator, type Page } from '@playwright/test';

/** Selection rectangle, the multi-selection frame with Align/Distribute, moving by the frame, panning. */
const STUDIO = 'http://localhost:5181/';

function nodeNamed(page: Page, name: string): Locator {
  return page.locator('.react-flow__node').filter({ has: page.locator(`.am-rf-node[aria-label^="${name},"]`) });
}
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

test('right-dragging on empty canvas selects with a rectangle; the frame offers Align and Distribute', async ({ page }) => {
  await openCampusView(page);
  // Rectangle around the business row: Student … Coursework submission.
  const first = (await nodeNamed(page, 'Student').boundingBox())!;
  const last = (await nodeNamed(page, 'Coursework submission').boundingBox())!;
  await page.mouse.move(first.x - 20, first.y - 20);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(last.x + last.width + 20, last.y + last.height + 20, { steps: 8 });
  await expect(page.locator('.am-marquee')).toBeVisible();
  await page.mouse.up({ button: 'right' });
  await expect(page.locator('.am-marquee')).toHaveCount(0);
  await expect(page.locator('.am-rf-node.is-selected')).toHaveCount(4);
  await expect(page.locator('.am-selection-frame__line')).toHaveCount(1);
  const tools = page.getByRole('toolbar', { name: 'Arrange 4 selected elements' });
  await expect(tools).toBeVisible();
  await page.screenshot({ path: 'test-results/selection-frame.png' });

  // Three elements in different rows: Align top puts them on one line, Distribute evens the gaps.
  await nodeNamed(page, 'Student').click();
  await nodeNamed(page, 'Authentication service').click({ modifiers: ['ControlOrMeta'] });
  await nodeNamed(page, 'File upload service').click({ modifiers: ['ControlOrMeta'] });
  const three = page.getByRole('toolbar', { name: 'Arrange 3 selected elements' });
  await three.getByRole('button', { name: 'Align top edges' }).click();
  const top = (await flowBox(page, 'Student')).y;
  expect((await flowBox(page, 'Authentication service')).y).toBe(top);
  expect((await flowBox(page, 'File upload service')).y).toBe(top);
  await three.getByRole('button', { name: 'Distribute horizontally' }).click();
  const [a, b, c] = await Promise.all(['Student', 'Authentication service', 'File upload service'].map((n) => flowBox(page, n)));
  expect(Math.abs(b.x - (a.x + a.w) - (c.x - (b.x + b.w)))).toBeLessThanOrEqual(1);

  // Dragging the frame's border moves all three together.
  const line = (await page.locator('.am-selection-frame__line').boundingBox())!;
  const start = { x: line.x + line.width / 2, y: line.y + 1 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 2, start.y + 2);
  await page.mouse.move(start.x + 3, start.y + 120, { steps: 6 });
  await page.mouse.up();
  const after = await Promise.all(['Student', 'Authentication service', 'File upload service'].map((n) => flowBox(page, n)));
  const dy = after[0].y - a.y;
  expect(dy).toBeGreaterThan(40);
  expect(after.map((x, i) => x.y - [a, b, c][i].y)).toEqual([dy, dy, dy]);
  expect(after.map((x, i) => x.x - [a, b, c][i].x).every((d) => d === after[0].x - a.x)).toBe(true);

  // One undo step per arrange action.
  await page.getByRole('button', { name: 'Undo' }).click();
  expect((await flowBox(page, 'Student')).y).toBe(a.y);
});

test('dragging empty canvas and scrolling pan the canvas; Shift+drag selects', async ({ page }) => {
  await openCampusView(page);
  const viewport = page.locator('.react-flow__viewport');
  const pane = (await page.locator('.react-flow__pane').boundingBox())!;
  // An empty spot left of the diagram.
  const at = { x: pane.x + 20, y: pane.y + pane.height / 2 };

  let before = await viewport.getAttribute('style');
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 120, at.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(before);
  expect(await page.locator('.am-rf-node.is-selected').count()).toBe(0);

  before = await viewport.getAttribute('style');
  await page.mouse.move(pane.x + pane.width / 2, pane.y + pane.height / 2);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => viewport.getAttribute('style')).not.toBe(before);

  // Shift+drag draws React Flow's own rectangle round Student and Learner.
  await page.mouse.click(pane.x + 10, pane.y + 10);
  const student = (await nodeNamed(page, 'Student').boundingBox())!;
  const learner = (await nodeNamed(page, 'Learner').boundingBox())!;
  await page.keyboard.down('Shift');
  await page.mouse.move(student.x - 10, student.y - 10);
  await page.mouse.down();
  await page.mouse.move(learner.x + learner.width + 10, learner.y + learner.height + 10, { steps: 6 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.locator('.am-rf-node.is-selected')).toHaveCount(2);
});

test('selecting an element fades what is not connected to it; H turns it off', async ({ page }) => {
  await openCampusView(page);
  const faded = page.locator('.react-flow__node.am-faded');
  const fadedEdges = page.locator('.react-flow__edge.am-faded');
  const litEdges = page.locator('.react-flow__edge:not(.am-faded)');
  await expect(faded).toHaveCount(0);

  await nodeNamed(page, 'Student').click();
  await expect(nodeNamed(page, 'Student')).not.toHaveClass(/am-faded/);
  expect(await faded.count()).toBeGreaterThan(0);
  expect(await fadedEdges.count()).toBeGreaterThan(0);
  expect(await litEdges.count()).toBeGreaterThan(0);
  // The elements at the other ends of the lit connections stay lit.
  const litNodes = await page.locator('.react-flow__node:not(.am-faded)').count();
  expect(litNodes).toBeGreaterThan(1);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.react-flow__node.am-faded')!).opacity)).toBe('0.4');
  await page.screenshot({ path: 'test-results/selection-focus.png' });

  await page.keyboard.press('h');
  await expect(faded).toHaveCount(0);
  await expect(page.getByRole('button', { name: "Highlight the selection's connections" })).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('h');
  expect(await faded.count()).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(faded).toHaveCount(0);
});

test('Arrange → Separate overlapping lines reroutes lines that read as one', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto(`${STUDIO}#/examples`);
  await page.getByRole('article', { name: 'Admissions workflow' }).getByRole('button', { name: 'View completed' }).click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  await page.getByRole('button', { name: 'More arrange options' }).click();
  const item = page.getByRole('button', { name: /Separate overlapping lines/ });
  await expect(item).toContainText('2 found');
  await item.click();
  await expect(page.getByText(/Rerouted 1 connection, so 1 of 2 pairs no longer reads as one/)).toBeVisible();
  // The pair left over is selected, so it stands out.
  await expect(page.locator('.react-flow__edge.selected')).toHaveCount(2);
  await page.getByRole('button', { name: 'More arrange options' }).click();
  await expect(item).toContainText('1 found');
});
