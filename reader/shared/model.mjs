export const THEMES = ['教育与学习', '工作与组织', '科技与信息', '环境与资源', '经济与消费', '健康与心理', '社会与公共生活', '文化与个人选择'];
export const DEFAULT_STATE = { version: 1, articleId: '01', settings: { fontSize: 19, lineHeight: 1.9, theme: 'light', highlight: true, autoTranslate: false }, progress: {}, bookmarks: [] };
export const isId = id => typeof id === 'string' && /^(0[1-9]|1[0-9]|2[0-4])$/.test(id);
const finite = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const str = (v, max) => typeof v === 'string' && v.length <= max;
export function validateState(input) {
  if (!input || input.version !== 1 || !isId(input.articleId)) throw new Error('备份格式或版本不兼容');
  const s = input.settings;
  if (!s || !finite(s.fontSize, 16, 26) || !finite(s.lineHeight, 1.5, 2.4) || !['light', 'dark'].includes(s.theme) || typeof s.highlight !== 'boolean' || typeof s.autoTranslate !== 'boolean') throw new Error('排版设置无效');
  if (!input.progress || typeof input.progress !== 'object' || Array.isArray(input.progress)) throw new Error('阅读进度无效');
  const progress = {};
  for (const [id, p] of Object.entries(input.progress)) {
    if (!isId(id) || !p || !finite(p.ratio, 0, 1) || typeof p.done !== 'boolean') throw new Error('阅读进度无效');
    progress[id] = { ratio: p.ratio, done: p.done };
  }
  if (!Array.isArray(input.bookmarks) || input.bookmarks.length > 2000) throw new Error('收藏数据过多或无效');
  const seen = new Set();
  const bookmarks = input.bookmarks.map(b => {
    if (!b || !str(b.id, 80) || !b.id || seen.has(b.id) || !isId(b.articleId) || !str(b.text, 4000) || !b.text.trim() || !str(b.context, 6000) || !str(b.translation, 12000) || !str(b.createdAt, 40) || !Number.isFinite(Date.parse(b.createdAt))) throw new Error('收藏数据无效');
    seen.add(b.id);
    return { id: b.id, articleId: b.articleId, text: b.text, context: b.context, translation: b.translation, createdAt: b.createdAt };
  });
  return { version: 1, articleId: input.articleId, settings: { fontSize: s.fontSize, lineHeight: s.lineHeight, theme: s.theme, highlight: s.highlight, autoTranslate: s.autoTranslate }, progress, bookmarks };
}
export function validateRequest(x) {
  if (!x || !str(x.id, 80) || !/^[a-zA-Z0-9-]+$/.test(x.id) || !isId(x.articleId) || !str(x.text, 4000) || !x.text.trim() || !str(x.context, 6000)) throw new Error('请选择 1–4000 个字符，语境最多 6000 个字符');
  return { id: x.id, articleId: x.articleId, text: x.text.trim(), context: x.context.trim() };
}
