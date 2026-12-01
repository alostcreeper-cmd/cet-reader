import { app, BrowserWindow, ipcMain, dialog, safeStorage, session } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { DEFAULT_STATE, validateState, validateRequest } from '../shared/model.mjs';
import { JsonFile } from './storage.mjs';
import { cacheKey, translateDeepL } from './translation.mjs';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const page = pathToFileURL(path.resolve(dirname, '../dist/index.html')).href;
let window, state, store, cacheStore, secretStore, cache = {}, credential = { key: '', tier: 'free' }, warning = '';
let contentVersion;
let pending;
let quitting = false;
// Isolate automated desktop tests without exposing this option in release builds.
const testProfile = app.commandLine.getSwitchValue('reader-test-profile');
if (!app.isPackaged && testProfile && path.isAbsolute(testProfile)) app.setPath('userData', testProfile);
if (!app.requestSingleInstanceLock()) app.exit(0);
app.on('second-instance', () => { if (window?.isMinimized()) window.restore(); window?.focus(); });
const boundCache = () => Object.fromEntries(Object.entries(cache).slice(-1000));
const status = () => ({ configured: Boolean(credential.key), tier: credential.tier });
function register(name, fn) {
  ipcMain.handle(`reader:${name}`, async (event, data) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== page) throw new Error('请求来源无效');
    try { return { ok: true, value: await fn(data) }; }
    catch (e) { return { ok: false, error: e.message || '操作失败' }; }
  });
}
async function protectAvailable() {
  if (process.platform === 'linux' && safeStorage.getSelectedStorageBackend?.() === 'basic_text') return false;
  return safeStorage.isAsyncEncryptionAvailable();
}

async function bootstrap() {
await app.whenReady();
app.setName('CET Reader');
const userDir = app.getPath('userData');
store = new JsonFile(path.join(userDir, 'reading.json'));
cacheStore = new JsonFile(path.join(userDir, 'translations.json'));
secretStore = new JsonFile(path.join(userDir, 'credential.json'));
try { state = validateState(await store.read(DEFAULT_STATE)); }
catch {
  try { state = validateState(JSON.parse(await fs.readFile(`${store.file}.bak`, 'utf8'))); warning = '已从备份恢复阅读数据'; }
  catch { state = structuredClone(DEFAULT_STATE); warning = '原阅读数据无法读取，已启用默认状态；原文件未删除'; }
}
try { const c = await cacheStore.read({}); if (c && typeof c === 'object' && !Array.isArray(c)) cache = Object.fromEntries(Object.entries(c).filter(([k,v]) => /^[a-f0-9]{64}$/.test(k) && typeof v === 'string' && v.length <= 12000).slice(-1000)); } catch { warning = '翻译缓存无法读取，将重新建立'; }
try {
  const c = await secretStore.read(null);
  if (c && ['free', 'pro'].includes(c.tier) && typeof c.encrypted === 'string' && await protectAvailable()) {
    const decrypted = await safeStorage.decryptStringAsync(Buffer.from(c.encrypted, 'base64'));
    credential = { key: typeof decrypted === 'string' ? decrypted : decrypted.result, tier: c.tier };
  }
} catch { warning = '无法解锁已保存的密钥，请在设置中重新输入'; }
const dataFile = app.isPackaged ? path.join(process.resourcesPath, 'articles.json') : path.resolve(dirname, '../../articles.json');
const articles = JSON.parse(await fs.readFile(dataFile, 'utf8')).articles;
contentVersion = createHash('sha256').update(JSON.stringify(articles)).digest('hex');

register('load', () => ({ state, credential: status(), warning }));
register('save', async data => { state = validateState(data); await store.write(state); return true; });
register('credential', async data => {
  if (!data || !['free','pro'].includes(data.tier) || typeof data.key !== 'string' || data.key.length > 512 || /[\r\n]/.test(data.key) || typeof data.persist !== 'boolean') throw new Error('密钥设置无效');
  const next = { key: data.key.trim(), tier: data.tier };
  pending?.controller.abort();
  if (!next.key || !data.persist) await secretStore.write(null);
  else {
    if (!await protectAvailable()) throw new Error('系统安全存储不可用，请取消“安全保存”后仅在本次会话使用');
    const encrypted = await safeStorage.encryptStringAsync(next.key);
    await secretStore.write({ tier: next.tier, encrypted: encrypted.toString('base64') });
  }
  credential = next;
  return status();
});
register('cancel', id => { if (typeof id === 'string' && pending?.id === id) pending.controller.abort(); return true; });
register('translate', async data => {
  const request = validateRequest(data);
  const article = articles.find(a => a.id === request.articleId);
  const normalize = s => s.replace(/\s+/g, ' ').trim();
  if (!article || !normalize(article.paragraphs.join(' ')).includes(normalize(request.text))) throw new Error('选区不属于当前内置文章');
  if (request.context && !normalize(article.paragraphs.join(' ')).includes(normalize(request.context))) throw new Error('语境不属于当前内置文章');
  const key = cacheKey(request, credential.tier, contentVersion);
  pending?.controller.abort();
  if (typeof cache[key] === 'string') return { translation: cache[key], provider: 'DeepL', cached: true };
  const controller = new AbortController();
  const task = { id: request.id, controller };
  pending = task;
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const result = await translateDeepL(request, { ...credential, signal: controller.signal });
    if (controller.signal.aborted) throw new Error('翻译已取消');
    cache[key] = result.translation; cache = boundCache();
    await cacheStore.write(cache);
    return result;
  } finally { clearTimeout(timer); if (pending === task) pending = undefined; }
});
register('clear-cache', async () => { pending?.controller.abort(); cache = {}; await cacheStore.write(cache); return true; });
register('export', async () => {
  const { canceled, filePath } = await dialog.showSaveDialog(window, { defaultPath: 'cet-reader-backup.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (canceled || !filePath) return false;
  await fs.writeFile(filePath, JSON.stringify({ format: 'cet-reader-backup', version: 1, exportedAt: new Date().toISOString(), state }, null, 2), { mode: 0o600 });
  return true;
});
register('import', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (canceled) return null;
  if ((await fs.stat(filePaths[0])).size > 12_000_000) throw new Error('备份文件过大');
  const data = JSON.parse(await fs.readFile(filePaths[0], 'utf8'));
  if (data.format !== 'cet-reader-backup' || data.version !== 1) throw new Error('不是兼容的阅读器备份');
  const next = validateState(data.state);
  const { response } = await dialog.showMessageBox(window, { type: 'question', buttons: ['取消', '替换本机进度与收藏'], defaultId: 0, cancelId: 0, message: '导入将替换现有进度与收藏，API Key 不会受影响。' });
  if (response !== 1) return null;
  await store.write(next); state = next; return state;
});
session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
session.defaultSession.setPermissionCheckHandler(() => false);
function createWindow() {
  window = new BrowserWindow({ width: 1440, height: 960, minWidth: 760, minHeight: 600, backgroundColor: '#f9faf9', title: 'CET Reader', autoHideMenuBar: true,
    webPreferences: { preload: path.join(dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', e => e.preventDefault());
  window.on('closed', () => { pending?.controller.abort(); window = undefined; });
  window.loadURL(page);
}
createWindow();
app.on('activate', () => { if (!window) createWindow(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', event => {
  if (quitting) return;
  event.preventDefault(); quitting = true; pending?.controller.abort();
  Promise.allSettled([store.queue, cacheStore.queue, secretStore.queue]).then(() => app.quit());
});
}
bootstrap().catch(error => {
  console.error('Reader startup failed:', error.message);
  dialog.showErrorBox('CET Reader', '无法打开阅读资料，请检查安装是否完整。');
  app.exit(1);
});
