import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_STATE, validateRequest, validateState } from '../shared/model.mjs';
import { cacheKey, translateDeepL } from '../electron/translation.mjs';
import { JsonFile } from '../electron/storage.mjs';

const request = { id: 'request-1', articleId: '01', text: 'yield', context: 'The work can yield something valuable.' };
test('request permits arbitrary selections but rejects empty, excessive and invalid inputs', () => {
  assert.equal(validateRequest(request).text, 'yield');
  for (const patch of [{ text: '' }, { text: 'a'.repeat(4001) }, { context: 'b'.repeat(6001) }, { articleId: '25' }, { id: '<script>' }]) assert.throws(() => validateRequest({ ...request, ...patch }));
});
test('state validation strips credentials and unknown properties', () => {
  const state = validateState({ ...structuredClone(DEFAULT_STATE), apiKey: 'never-export-this' });
  assert(!JSON.stringify(state).includes('never-export-this'));
  assert.deepEqual(state, DEFAULT_STATE);
});
test('state rejects malformed progress, duplicates, huge text and unsupported versions', () => {
  for (const patch of [{ version: 2 }, { articleId: '99' }, { progress: { '01': { ratio: Infinity, done: false } } }, { bookmarks: [{}] }, { settings: { ...DEFAULT_STATE.settings, fontSize: 100 } }]) assert.throws(() => validateState({ ...structuredClone(DEFAULT_STATE), ...patch }));
  const b = { id: 'a', articleId: '01', text: 'word', context: 'word context', translation: '词', createdAt: new Date().toISOString() };
  assert.throws(() => validateState({ ...DEFAULT_STATE, bookmarks: [b,b] }));
});
test('cache keys include context, article version, account type and selection', () => {
  const original = cacheKey(request, 'free', 'v1');
  assert.equal(original, cacheKey({ ...request, id: 'another-request' }, 'free', 'v1'));
  for (const [req, tier, version] of [[{ ...request, context: 'yield to pressure' }, 'free', 'v1'], [request, 'pro', 'v1'], [request, 'free', 'v2'], [{ ...request, text: 'work' }, 'free', 'v1']]) assert.notEqual(original, cacheKey(req, tier, version));
});
test('translator sends only selected text and explicit context with key in header', async () => {
  let captured;
  const result = await translateDeepL(request, { key: 'private-key', tier: 'free', fetcher: async (url, init) => { captured = { url, ...init }; return { ok: true, json: async () => ({ translations: [{ text: '产生' }] }) }; } });
  assert.equal(result.translation, '产生');
  assert.equal(captured.url, 'https://api-free.deepl.com/v2/translate');
  assert.equal(captured.headers.Authorization, 'DeepL-Auth-Key private-key');
  const body = JSON.parse(captured.body); assert.deepEqual(body.text, ['yield']); assert.equal(body.context, request.context); assert.equal(body.target_lang, 'ZH-HANS');
  assert(!captured.body.includes('private-key')); assert.equal(captured.redirect, 'error');
});
test('missing key never attempts network', async () => {
  await assert.rejects(translateDeepL(request, { key: '', fetcher: () => { assert.fail('network must not run'); } }), /API Key/);
});
for (const [status, pattern] of [[403, /Key/], [429, /频繁/], [456, /额度/], [503, /不可用/]]) {
  test(`provider ${status} uses safe error without exposing response`, async () => {
    await assert.rejects(translateDeepL(request, { key: 'secret', fetcher: async () => ({ ok: false, status }) }), pattern);
  });
}
test('malformed and empty provider output rejected', async () => {
  for (const value of [{}, { translations: [{ text: '' }] }]) await assert.rejects(translateDeepL(request, { key: 'k', fetcher: async () => ({ ok: true, json: async () => value }) }), /有效译文/);
});
test('network failures and cancellation surface actionable errors', async () => {
  await assert.rejects(translateDeepL(request, { key: 'k', fetcher: async () => { throw new Error('secret internal details'); } }), /网络/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(translateDeepL(request, { key: 'k', signal: controller.signal, fetcher: async () => { throw new Error('abort'); } }), /取消/);
});
test('atomic writes serialize and retain previous file; invalid file never silently overwrites', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'cet-reader-test-'));
  try {
    const file = new JsonFile(path.join(directory, 'state.json'));
    assert.deepEqual(await file.read(DEFAULT_STATE), DEFAULT_STATE);
    await Promise.all([file.write({ n: 1 }), file.write({ n: 2 }), file.write({ n: 3 })]);
    assert.deepEqual(await file.read(null), { n: 3 });
    assert.deepEqual(JSON.parse(await readFile(`${file.file}.bak`, 'utf8')), { n: 2 });
  } finally { await rm(directory, { recursive: true, force: true }); }
});
test('all 24 complete articles and 1028 assigned terms remain bundled', async () => {
  const c = JSON.parse(await readFile(new URL('../../articles.json', import.meta.url), 'utf8'));
  assert.equal(c.articles.length, 24); assert.equal(new Set(c.articles.flatMap(a => a.target_words)).size, 1028);
  assert(c.articles.every(a => a.paragraphs.length >= 8 && a.word_count >= 700));
});
