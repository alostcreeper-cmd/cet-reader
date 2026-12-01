import type { SelectionData } from './types';

export function captureSelection(root: HTMLElement, articleId: string): SelectionData | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const text = selection.toString().trim();
  if (!text) return null;
  const paragraphs = [...root.querySelectorAll<HTMLElement>('p[data-paragraph]')].filter(p => range.intersectsNode(p));
  // Only surrounding selected paragraphs are sent, never the article by default.
  let context = paragraphs.map(p => p.textContent || '').join('\n\n');
  if (context.length > 6000) context = text.length <= 6000 ? text : '';
  const rects = range.getClientRects();
  const rect = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
  const x = Math.max(12, Math.min(rect.left, window.innerWidth - 224));
  let y = rect.bottom + 10;
  if (y + 48 > window.innerHeight) y = Math.max(8, rect.top - 54);
  return { articleId, text, context, x, y };
}
