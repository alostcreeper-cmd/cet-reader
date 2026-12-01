import { DEFAULT_STATE, validateState } from '../shared/model.mjs';
import type { ReaderAPI, ReadingState } from './types';

const success = <T,>(value: T) => ({ ok: true as const, value });
const failure = (error: string) => ({ ok: false as const, error });
const STORAGE_KEY = 'cet-reader-preview-v1';
let previewState = structuredClone(DEFAULT_STATE) as ReadingState;
const preview: ReaderAPI = {
  platform: 'browser',
  async load() {
    let warning = '网页预览；联网翻译请使用桌面程序';
    try { const saved = localStorage.getItem(STORAGE_KEY); if (saved) previewState = validateState(JSON.parse(saved)) as ReadingState; }
    catch { warning = '预览存储无法读取，已启用默认状态'; }
    return success({ state: previewState, credential: { configured: false, tier: 'free' }, warning });
  },
  async save(s) {
    try { previewState = validateState(s) as ReadingState; localStorage.setItem(STORAGE_KEY, JSON.stringify(previewState)); return success(true); }
    catch { return failure('无法保存本地进度'); }
  },
  async translate() { return failure('网页预览不发送翻译请求，请在桌面程序中配置 DeepL API Key'); },
  async cancel() { return success(true); },
  async credential() { return failure('网页预览不保存密钥，请使用桌面程序'); },
  async clearCache() { return success(true); },
  async exportBackup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ format: 'cet-reader-backup', version: 1, state: previewState }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'cet-reader-backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); return success(true);
  },
  async importBackup() {
    return new Promise(resolve => {
      const input = document.createElement('input'); input.type = 'file'; input.accept = '.json';
      input.oncancel = () => resolve(success(null));
      input.onchange = async () => {
        try {
          const file = input.files?.[0]; if (!file) return resolve(success(null));
          if (file.size > 12_000_000) throw new Error();
          const data = JSON.parse(await file.text());
          if (data.format !== 'cet-reader-backup' || data.version !== 1) throw new Error();
          const state = validateState(data.state) as ReadingState;
          resolve(confirm('替换本机进度与收藏？') ? success(state) : success(null));
        } catch { resolve(failure('备份格式不兼容或数据损坏')); }
      }; input.click();
    });
  }
};
export const api = window.reader || preview;
export async function unwrap<T>(promise: Promise<{ ok: true; value: T } | { ok: false; error: string }>): Promise<T> {
  const r = await promise; if (!r.ok) throw new Error(r.error); return r.value;
}
