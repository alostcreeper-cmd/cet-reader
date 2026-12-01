import { createHash } from 'node:crypto';
import { validateRequest } from '../shared/model.mjs';

export const ENDPOINTS = { free: 'https://api-free.deepl.com/v2/translate', pro: 'https://api.deepl.com/v2/translate' };
export function cacheKey(request, tier, contentVersion) {
  return createHash('sha256').update(JSON.stringify({ provider: 'deepl', tier, target: 'ZH-HANS', source: 'EN', model: 'quality_optimized', schema: 1, contentVersion, articleId: request.articleId, text: request.text, context: request.context })).digest('hex');
}
export async function translateDeepL(input, { key, tier = 'free', signal, fetcher = fetch }) {
  const request = validateRequest(input);
  if (!key) throw new Error('请先在设置中配置 DeepL API Key');
  if (!ENDPOINTS[tier]) throw new Error('翻译服务类型无效');
  let response;
  try {
    response = await fetcher(ENDPOINTS[tier], { method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json', Authorization: `DeepL-Auth-Key ${key}` },
      body: JSON.stringify({ text: [request.text], context: request.context, source_lang: 'EN', target_lang: 'ZH-HANS', model_type: 'quality_optimized' }), signal });
  } catch (e) {
    if (signal?.aborted) throw new Error('翻译已取消或等待超时，请重试');
    throw new Error('无法连接翻译服务，请检查网络或代理设置');
  }
  if (!response.ok) {
    const errors = { 400: '服务不接受本次请求，请检查选区后重试', 403: 'API Key 无效，或 Free/Pro 类型不匹配', 413: '所选内容过长，请缩短选区', 429: '请求过于频繁，请稍后重试', 456: '翻译额度已用尽，请检查服务账户' };
    throw new Error(errors[response.status] || `翻译服务暂不可用（${response.status}）`);
  }
  const result = await response.json().catch(() => { throw new Error('翻译服务返回了无效数据'); });
  const text = result?.translations?.[0]?.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 12000) throw new Error('翻译服务未返回有效译文');
  return { translation: text, provider: 'DeepL', cached: false };
}
