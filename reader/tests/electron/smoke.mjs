import { _electron as electron } from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'cet-reader-smoke-'));
let application;
const start = async () => {
  application = await electron.launch({ args: ['.', `--reader-test-profile=${profile}`] });
  const page = await application.firstWindow();
  await page.locator('.article-body').waitFor();
  return page;
};
try {
  let page = await start();
  assert.equal(await page.locator('.article-link').count(), 24);
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined');
  const original = await page.evaluate(() => window.reader.load());
  assert.equal(original.ok, true);
  const request = { id: 'smoke-1', articleId: '01', text: 'diligent', context: '' };
  const missing = await page.evaluate(r => window.reader.translate(r), request);
  assert.equal(missing.ok, false);
  assert.match(missing.error, /API Key/);

  // Mock only the external service; all IPC, cache and filesystem paths are real.
  await application.evaluate(() => {
    globalThis.smokeNetworkCount = 0;
    globalThis.fetch = async (_url, init) => {
      globalThis.smokeNetworkCount++;
      if (!init.headers.Authorization.includes('test-only-key')) throw new Error('Wrong credential');
      return { ok: true, json: async () => ({ translations: [{ text: '测试译文（非真实服务结果）' }] }) };
    };
  });
  const saved = await page.evaluate(() => window.reader.credential({ key: 'test-only-key', tier: 'free', persist: false }));
  assert.equal(saved.ok, true);
  const first = await page.evaluate(r => window.reader.translate(r), request);
  assert.equal(first.ok, true);
  assert.equal(first.value.cached, false);
  const second = await page.evaluate(r => window.reader.translate({ ...r, id: 'smoke-2' }), request);
  assert.equal(second.value.cached, true);
  assert.equal(await application.evaluate(() => globalThis.smokeNetworkCount), 1);
  const invalid = await page.evaluate(r => window.reader.translate({ ...r, text: 'not-in-the-article-xyz' }), request);
  assert.equal(invalid.ok, false);

  const state = original.value.state;
  state.articleId = '24'; state.progress['24'] = { ratio: 0.5, done: true };
  assert.equal((await page.evaluate(s => window.reader.save(s), state)).ok, true);
  await application.close(); application = undefined;
  page = await start();
  assert.match(await page.locator('h1').innerText(), /Choosing Before Certainty Arrives/);
  const restored = await page.evaluate(() => window.reader.load());
  assert.equal(restored.value.credential.configured, false);
  assert.equal(restored.value.state.progress['24'].done, true);
  const offline = await page.evaluate(r => window.reader.translate(r), request);
  assert.equal(offline.value.cached, true);
  assert.equal((await fs.readFile(path.join(profile, 'credential.json'), 'utf8')).trim(), 'null');
  assert.equal((await fs.readFile(path.join(profile, 'reading.json'), 'utf8')).includes('test-only-key'), false);
  await page.screenshot({ path: 'test-results/reader-desktop-native.png' });
  console.log('PASS: desktop startup, isolated IPC, missing key, mocked translation, cache, invalid selection, restart persistence, session-key removal.');
} finally {
  if (application) await application.close();
  await fs.rm(profile, { recursive: true, force: true });
}
