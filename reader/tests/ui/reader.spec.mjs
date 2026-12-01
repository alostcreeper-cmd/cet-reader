import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const corpus = JSON.parse(fs.readFileSync(new URL('../../../articles.json', import.meta.url), 'utf8'));

async function selectText(page, word, length = word.length) {
  await expect(page.locator('.article-body')).toBeVisible();
  await page.evaluate(({ word, length }) => {
    const root = document.querySelector('.article-body');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node;
    while (node = walker.nextNode()) {
      const offset = node.textContent.indexOf(word);
      if (offset < 0) continue;
      const r = document.createRange(); r.setStart(node, offset); r.setEnd(node, Math.min(node.length, offset + length));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); root.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); return;
    }
    throw new Error('text not found');
  }, { word, length });
}

test('all articles navigate, reading controls persist, layout fits desktop and mobile', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('When Studying Becomes a Performance');
  await expect(page.locator('.article-link')).toHaveCount(24);
  await expect(page.locator('.article-body p')).toHaveCount(10);
  await page.screenshot({ path: 'test-results/reader-desktop-light.png', fullPage: true });
  await page.getByRole('button', { name: '阅读与翻译设置' }).click();
  await page.getByRole('button', { name: '深色', exact: true }).click();
  await page.getByLabel('字号', { exact: true }).focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: '关闭设置' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.article-body p').first()).toHaveCSS('font-size', '22px');
  await page.getByLabel('搜索文章').fill('certainty');
  await page.locator('.article-link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Choosing Before Certainty Arrives');
  await page.getByRole('button', { name: '标记为已读', exact: true }).click();
  await page.locator('.reading-scroll').evaluate(el => { el.scrollTop = 0; });
  await page.screenshot({ path: 'test-results/reader-desktop-dark.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '收起目录' }).click();
  await page.getByRole('button', { name: '关闭侧栏' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/reader-mobile.png', fullPage: true });
});

test('selection over highlighted text works; browser never fakes translation', async ({ page }) => {
  await page.goto('/');
  await selectText(page, 'diligent');
  await expect(page.locator('.selection-toolbar')).toBeVisible();
  await page.locator('.selection-toolbar button').first().click();
  await expect(page.getByRole('alert')).toContainText('网页预览不发送翻译请求');
  await page.evaluate(() => {
    const p = document.querySelector('.article-body p');
    const range = document.createRange(); range.selectNodeContents(p);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    p.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await expect(page.locator('.selection-toolbar')).toBeVisible();
  await page.locator('.selection-toolbar button').first().click();
  await expect(page.locator('.selected-text')).toContainText('At university');
  await expect(page.locator('.selected-text')).toContainText('process of discovery');
  await page.screenshot({ path: 'test-results/reader-selection.png', fullPage: true });
  await page.evaluate(() => {
    const paragraphs = document.querySelectorAll('.article-body p');
    const range = document.createRange(); range.setStart(paragraphs[0], 0); range.setEnd(paragraphs[1], paragraphs[1].childNodes.length);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    paragraphs[1].dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });
  await expect(page.locator('.selection-toolbar')).toBeVisible();
  await page.locator('.selection-toolbar button').first().click();
  await expect(page.locator('.selected-text')).toContainText('At university');
  await expect(page.locator('.selected-text')).toContainText('Consider the difference');
});

test('latest selection wins and saved passages can be removed (explicit test transport)', async ({ page }) => {
  await page.addInitScript(() => {
    const ok = value => ({ ok: true, value });
    window.reader = {
      platform: 'desktop',
      load: async () => ok({ state: { version: 1, articleId: '01', settings: { fontSize: 19, lineHeight: 1.9, theme: 'light', highlight: true, autoTranslate: false }, progress: {}, bookmarks: [] }, credential: { configured: true, tier: 'free' }, warning: '' }),
      save: async () => ok(true), cancel: async () => ok(true),
      translate: async data => { await new Promise(r => setTimeout(r, data.text === 'diligent' ? 600 : 20)); return ok({ translation: `测试译文：${data.text}`, provider: 'Test only', cached: false }); },
      clearCache: async () => ok(true), credential: async () => ok({ configured: true, tier: 'free' }), exportBackup: async () => ok(true), importBackup: async () => ok(null)
    };
  });
  await page.goto('/');
  await selectText(page, 'diligent'); await page.locator('.selection-toolbar button').first().click();
  await selectText(page, 'Hours'); await page.locator('.selection-toolbar button').first().click();
  await expect(page.locator('.translated-text')).toHaveText('测试译文：Hours');
  await page.waitForTimeout(700);
  await expect(page.locator('.translated-text')).toHaveText('测试译文：Hours');
  await page.getByRole('button', { name: '收藏词句', exact: true }).click();
  await page.getByRole('button', { name: '词句收藏', exact: true }).click();
  await expect(page.locator('.bookmark-item')).toHaveCount(1);
  await page.getByRole('button', { name: '删除收藏', exact: true }).click();
  await expect(page.locator('.bookmark-item')).toHaveCount(0);
});

test('every bundled paragraph renders without runtime errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  for (const article of corpus.articles) {
    await page.locator('.article-link').nth(Number(article.id) - 1).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(article.title);
    await expect(page.locator('.article-body p')).toHaveText(article.paragraphs);
  }
  expect(errors).toEqual([]);
});

test('native mouse drag selects text and carries its paragraph context', async ({ page }) => {
  await page.goto('/');
  const rect = await page.locator('.article-body p').first().evaluate(p => {
    const r = document.createRange(); r.setStart(p.firstChild, 0);
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let end, remaining = 13;
    while (end = walker.nextNode()) {
      if (end.length >= remaining) { r.setEnd(end, remaining); break; }
      remaining -= end.length;
    }
    const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height };
  });
  await page.mouse.move(rect.x + 1, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width, rect.y + rect.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator('.selection-toolbar')).toBeVisible();
  await page.locator('.selection-toolbar button').first().click();
  await expect(page.locator('.selected-text')).toContainText('university');
  await expect(page.getByRole('alert')).toContainText('网页预览不发送翻译请求');
});

test('backup restores same-article progress and exports no credentials', async ({ page }) => {
  await page.goto('/');
  const state = { version: 1, articleId: '01', settings: { fontSize: 20, lineHeight: 1.9, theme: 'light', highlight: true, autoTranslate: false }, progress: { '01': { ratio: 0.5, done: true } }, bookmarks: [], apiKey: 'must-not-export' };
  await page.getByRole('button', { name: '阅读与翻译设置' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '导入备份', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  await (await chooser).setFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ format: 'cet-reader-backup', version: 1, state })) });
  await expect(page.getByRole('status')).toContainText('进度与收藏已恢复');
  await expect.poll(() => page.locator('.reading-scroll').evaluate(el => el.scrollTop / (el.scrollHeight - el.clientHeight))).toBeCloseTo(0.5, 2);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出进度与收藏' }).click();
  const data = JSON.parse(fs.readFileSync(await (await download).path(), 'utf8'));
  expect(data.state.apiKey).toBeUndefined();
  expect(data.state.progress['01'].done).toBe(true);
  await page.getByRole('button', { name: '关闭设置' }).click();
  await page.reload();
  await expect.poll(() => page.locator('.reading-scroll').evaluate(el => el.scrollTop / (el.scrollHeight - el.clientHeight))).toBeCloseTo(0.5, 2);
});
