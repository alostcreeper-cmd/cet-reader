export type Settings = { fontSize: number; lineHeight: number; theme: 'light' | 'dark'; highlight: boolean; autoTranslate: boolean };
export type Bookmark = { id: string; articleId: string; text: string; context: string; translation: string; createdAt: string };
export type ReadingState = { version: number; articleId: string; settings: Settings; progress: Record<string, { ratio: number; done: boolean }>; bookmarks: Bookmark[] };
export type SelectionData = { articleId: string; text: string; context: string; x: number; y: number };
export type Translation = { translation: string; provider: string; cached: boolean };
export type Credential = { configured: boolean; tier: 'free' | 'pro' };
type Envelope<T> = { ok: true; value: T } | { ok: false; error: string };
export type ReaderAPI = {
  platform: 'desktop' | 'browser';
  load(): Promise<Envelope<{ state: ReadingState; credential: Credential; warning: string }>>;
  save(state: ReadingState): Promise<Envelope<boolean>>;
  translate(data: SelectionData & { id: string }): Promise<Envelope<Translation>>;
  cancel(id: string): Promise<Envelope<boolean>>;
  credential(data: { key: string; tier: string; persist: boolean }): Promise<Envelope<Credential>>;
  clearCache(): Promise<Envelope<boolean>>;
  exportBackup(): Promise<Envelope<boolean>>;
  importBackup(): Promise<Envelope<ReadingState | null>>;
};
declare global { interface Window { reader?: ReaderAPI } }
