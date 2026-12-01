import corpus from '../../articles.json';
import { THEMES } from '../shared/model.mjs';
declare const __HIGHLIGHT_FORMS__: Record<string, string[]>;
export const articles = corpus.articles.map((article, i) => ({ ...article, theme: THEMES[Math.floor(i / 3)] }));
export const forms = __HIGHLIGHT_FORMS__;
