import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowDownToLine, ArrowLeft, ArrowRight, ArrowUpFromLine, BookOpen, Bookmark, Check, CheckCheck, ChevronDown, Copy, Highlighter, Languages, LoaderCircle, PanelLeftClose, PanelLeftOpen, Search, Settings2, Trash2, X, Moon, Sun, RotateCcw, KeyRound, Type } from 'lucide-react';
import { articles, forms } from './data';
import { api, unwrap } from './api';
import { captureSelection } from './selection';
import { DEFAULT_STATE } from '../shared/model.mjs';
import type { Credential, ReadingState, SelectionData, Translation, Settings } from './types';

function Tool({ label, children, onClick, active, disabled }: { label: string; children: ReactNode; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return <button className={`icon-button ${active ? 'active' : ''}`} title={label} aria-label={label} aria-pressed={active === undefined ? undefined : active} onClick={onClick} disabled={disabled}>{children}</button>;
}
function Text({ text, targets, enabled }: { text: string; targets: Set<string>; enabled: boolean }) {
  if (!enabled) return <>{text}</>;
  return <>{text.split(/([A-Za-z]+(?:'[A-Za-z]+)?)/g).map((piece, i) => targets.has(piece.toLowerCase()) ? <mark key={i}>{piece}</mark> : piece)}</>;
}

export function App() {
  const [state, setState] = useState<ReadingState>(structuredClone(DEFAULT_STATE) as ReadingState);
  const [ready, setReady] = useState(false);
  const [restoreVersion, setRestoreVersion] = useState(0);
  const [credential, setCredential] = useState<Credential>({ configured: false, tier: 'free' });
  const [notice, setNotice] = useState('');
  const [sidebar, setSidebar] = useState(window.innerWidth >= 980);
  const [panel, setPanel] = useState<'translation' | 'bookmarks'>('translation');
  const [panelOpen, setPanelOpen] = useState(window.innerWidth >= 1200);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SelectionData | null>(null);
  const [toolbar, setToolbar] = useState(false);
  const [result, setResult] = useState<Translation | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState('');
  const [tier, setTier] = useState<'free' | 'pro'>('free');
  const [persist, setPersist] = useState(true);
  const [savingKey, setSavingKey] = useState(false);
  const activeRequest = useRef<string | null>(null);
  const lastSelection = useRef('');
  const content = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state); stateRef.current = state;
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const suppressScroll = useRef(false);
  const article = articles.find(a => a.id === state.articleId)!;
  const articleIndex = articles.indexOf(article);
  const targetSet = useMemo(() => new Set(article.target_words.flatMap(w => forms[w] || [w])), [article]);
  const completed = Object.values(state.progress).filter(p => p.done).length;

  useEffect(() => { let alive = true; unwrap(api.load()).then(data => { if (!alive) return; setState(data.state); setCredential(data.credential); setTier(data.credential.tier); setNotice(data.warning); setReady(true); }).catch(e => { if (alive) setNotice(e.message); }); return () => { alive = false; }; }, []);
  useEffect(() => { if (ready) void unwrap(api.save(state)).catch(e => setNotice(e.message)); }, [state, ready]);
  useEffect(() => { document.documentElement.dataset.theme = state.settings.theme; }, [state.settings.theme]);
  useEffect(() => { if (settingsOpen) settingsDialog.current?.showModal(); else settingsDialog.current?.close(); }, [settingsOpen]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(''), 7000); return () => clearTimeout(t); }, [notice]);
  useLayoutEffect(() => {
    const el = scroll.current; if (!el || !ready) return;
    suppressScroll.current = true;
    el.scrollTop = (stateRef.current.progress[article.id]?.ratio || 0) * Math.max(0, el.scrollHeight - el.clientHeight);
    const id = requestAnimationFrame(() => { suppressScroll.current = false; });
    return () => cancelAnimationFrame(id);
  }, [article.id, ready, restoreVersion]);
  function cancel() { const id = activeRequest.current; activeRequest.current = null; if (id) void api.cancel(id); setBusy(false); }
  function choose(id: string) { cancel(); lastSelection.current = ''; setSelected(null); setResult(null); setError(''); setToolbar(false); window.getSelection()?.removeAllRanges(); setState(s => ({ ...s, articleId: id })); if (innerWidth < 980) setSidebar(false); }
  async function translate(selection = selected) {
    if (!selection) return;
    cancel(); setPanel('translation'); setPanelOpen(true); setToolbar(false); setError(''); setResult(null);
    if (selection.text.length > 4000) { setError('选区超过 4000 个字符，请缩短后重试'); return; }
    const id = crypto.randomUUID(); activeRequest.current = id; setBusy(true);
    try { const answer = await unwrap(api.translate({ ...selection, id })); if (activeRequest.current === id) setResult(answer); }
    catch (e) { if (activeRequest.current === id) setError((e as Error).message); }
    finally { if (activeRequest.current === id) { activeRequest.current = null; setBusy(false); } }
  }
  useEffect(() => {
    function capture() {
      if (!content.current || settingsDialog.current?.open) return;
      const data = captureSelection(content.current, stateRef.current.articleId);
      if (!data) { setToolbar(false); lastSelection.current = ''; return; }
      const signature = JSON.stringify([data.articleId, data.text, data.context]);
      if (lastSelection.current === signature) return;
      lastSelection.current = signature;
      cancel(); setSelected(data); setToolbar(true); setResult(null); setError('');
      if (stateRef.current.settings.autoTranslate) void translate(data);
    }
    let timer: ReturnType<typeof setTimeout>;
    const handler = () => { clearTimeout(timer); timer = setTimeout(capture, 50); };
    const start = (e: PointerEvent) => { if (e.target instanceof Node && content.current?.contains(e.target)) cancel(); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') { cancel(); setToolbar(false); } else if (e.key === 'Shift' || e.key.startsWith('Arrow')) handler(); };
    document.addEventListener('pointerup', handler); document.addEventListener('pointerdown', start); document.addEventListener('keyup', escape);
    const hide = () => setToolbar(false); window.addEventListener('resize', hide);
    return () => { clearTimeout(timer); document.removeEventListener('pointerup', handler); document.removeEventListener('pointerdown', start); document.removeEventListener('keyup', escape); window.removeEventListener('resize', hide); };
  }, []);
  function progress() {
    setToolbar(false);
    const el = scroll.current; if (!el || suppressScroll.current) return;
    const ratio = el.scrollHeight === el.clientHeight ? 0 : el.scrollTop / (el.scrollHeight - el.clientHeight);
    setState(s => ({ ...s, progress: { ...s.progress, [s.articleId]: { done: s.progress[s.articleId]?.done || false, ratio: Math.max(0, Math.min(1, ratio)) } } }));
  }
  function updateSettings(patch: Partial<Settings>) { setState(s => ({ ...s, settings: { ...s.settings, ...patch } })); }
  async function copy(text: string) { try { await navigator.clipboard.writeText(text); setNotice('已复制'); } catch { setNotice('复制失败，请手动选择文本复制'); } }
  function saveBookmark() {
    if (!selected || !result) return;
    if (state.bookmarks.some(b => b.articleId === selected.articleId && b.text === selected.text && b.context === selected.context)) { setNotice('这段内容已收藏'); return; }
    if (state.bookmarks.length >= 2000) { setNotice('收藏已达 2000 条，请先导出并清理'); return; }
    const b = { id: crypto.randomUUID(), articleId: selected.articleId, text: selected.text, context: selected.context, translation: result.translation, createdAt: new Date().toISOString() };
    setState(s => ({ ...s, bookmarks: [b, ...s.bookmarks] })); setNotice('已加入词句收藏');
  }
  async function saveKey(clear = false) {
    setSavingKey(true);
    try { const c = await unwrap(api.credential({ key: clear ? '' : key, tier, persist })); setCredential(c); setKey(''); setNotice(clear ? '密钥已删除' : persist ? '密钥已安全保存' : '密钥仅用于本次会话'); }
    catch (e) { setNotice((e as Error).message); }
    finally { setSavingKey(false); }
  }
  async function importBackup() {
    try { const s = await unwrap(api.importBackup()); if (s) { cancel(); lastSelection.current = ''; setSelected(null); setResult(null); setToolbar(false); setError(''); window.getSelection()?.removeAllRanges(); setState(s); setRestoreVersion(v => v + 1); setNotice('进度与收藏已恢复'); } }
    catch (e) { setNotice((e as Error).message); }
  }
  if (!ready) return <main className="boot"><BookOpen size={30}/><p>{notice || '正在打开阅读资料…'}</p></main>;
  return <div className={`app ${sidebar ? 'with-sidebar' : ''} ${panelOpen ? 'with-panel' : ''}`}>
    {sidebar && <aside className="library" aria-label="文章目录">
      <div className="brand"><span className="brand-icon"><BookOpen size={22}/></span><div><b>CET Reader</b><small>六级主题阅读</small></div><Tool label="收起目录" onClick={() => setSidebar(false)}><PanelLeftClose size={18}/></Tool></div>
      <div className="library-summary"><span>我的阅读</span><span>{completed}<i> / 24 已读</i></span></div>
      <div className="library-progress"><span style={{ width: `${completed / 24 * 100}%` }}/></div>
      <label className="search"><Search size={16}/><input aria-label="搜索文章" placeholder="搜索标题或主题" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <nav>{Array.from({ length: 8 }, (_, group) => {
        const rows = articles.slice(group * 3, group * 3 + 3).filter(a => `${a.title} ${a.title_zh} ${a.theme}`.toLowerCase().includes(query.toLowerCase()));
        if (!rows.length) return null;
        return <section key={group} className="nav-group"><h2><span>{String(group + 1).padStart(2, '0')}</span>{rows[0].theme}</h2>{rows.map(a => <button key={a.id} className={`article-link ${a.id === article.id ? 'current' : ''}`} onClick={() => choose(a.id)} aria-current={a.id === article.id ? 'page' : undefined}><span className="article-number">{state.progress[a.id]?.done ? <Check size={15}/> : a.id}</span><span className="article-label"><span>{a.title}</span><small>{a.word_count} 词 · {a.target_words.length} 目标词</small></span></button>)}</section>;
      })}{!articles.some(a => `${a.title} ${a.title_zh} ${a.theme}`.toLowerCase().includes(query.toLowerCase())) && <p className="empty-search">没有匹配的文章</p>}</nav>
      <div className="library-bottom"><span className="status-dot"/>本地资料库 <span>24 篇 / 1,028 词</span></div>
    </aside>}
    <main className="workspace">
      <header className="toolbar"><div className="toolbar-left">{!sidebar && <Tool label="展开目录" onClick={() => setSidebar(true)}><PanelLeftOpen size={19}/></Tool>}<span className="breadcrumb">{article.theme}<span>/</span><b>{article.id}</b></span></div><div className="toolbar-actions"><Tool label="目标词高亮" active={state.settings.highlight} onClick={() => updateSettings({ highlight: !state.settings.highlight })}><Highlighter size={18}/></Tool><Tool label="阅读与翻译设置" onClick={() => setSettingsOpen(true)}><Settings2 size={18}/></Tool><span className="separator"/><Tool label="打开翻译" active={panelOpen && panel === 'translation'} onClick={() => { setPanel('translation'); setPanelOpen(!panelOpen || panel !== 'translation'); }}><Languages size={19}/></Tool><Tool label="词句收藏" active={panelOpen && panel === 'bookmarks'} onClick={() => { setPanel('bookmarks'); setPanelOpen(!panelOpen || panel !== 'bookmarks'); }}><Bookmark size={18}/></Tool></div></header>
      <div className="reading-scroll" ref={scroll} onScroll={progress}>
        <article className="article" style={{ '--body-size': `${state.settings.fontSize}px`, '--body-leading': state.settings.lineHeight } as CSSProperties}>
          <div className="article-kicker"><span>ESSAY {article.id}</span><span>{article.theme}</span></div>
          <h1>{article.title}</h1><p className="subtitle">{article.title_zh}</p>
          <div className="article-meta"><span>{article.word_count.toLocaleString()} words</span><span>{Math.ceil(article.word_count / 150)} min read</span><span className="target-label">{article.target_words.length} 个目标词</span></div>
          <div className="article-body" ref={content}>{article.paragraphs.map((p, i) => <p data-paragraph={i} key={`${article.id}-${i}`}><Text text={p} targets={targetSet} enabled={state.settings.highlight}/></p>)}</div>
          <footer className="article-end"><div className="end-rule"/><span>END OF ESSAY {article.id}</span><button className={`primary-button ${state.progress[article.id]?.done ? 'muted-button' : ''}`} onClick={() => setState(s => ({ ...s, progress: { ...s.progress, [article.id]: { ratio: s.progress[article.id]?.ratio || 0, done: !s.progress[article.id]?.done } } }))}><CheckCheck size={17}/>{state.progress[article.id]?.done ? '已读 · 取消标记' : '标记为已读'}</button></footer>
          <div className="article-navigation"><button disabled={articleIndex === 0} onClick={() => choose(articles[articleIndex - 1].id)}><ArrowLeft size={17}/>上一篇</button><button disabled={articleIndex === 23} onClick={() => choose(articles[articleIndex + 1].id)}>下一篇<ArrowRight size={17}/></button></div>
        </article>
      </div>
      <footer className="reading-status"><span><span className="status-dot"/>{api.platform === 'desktop' ? '本地阅读' : '网页预览'}</span><span>{Math.round((state.progress[article.id]?.ratio || 0) * 100)}%<span className="status-divider">·</span>{article.id} / 24</span></footer>
    </main>
    {panelOpen && <aside className="side-panel" aria-label={panel === 'translation' ? '翻译面板' : '收藏面板'}><header className="panel-header"><div className="tabs"><button className={panel === 'translation' ? 'selected' : ''} onClick={() => setPanel('translation')}>翻译</button><button className={panel === 'bookmarks' ? 'selected' : ''} onClick={() => setPanel('bookmarks')}>收藏 <small>{state.bookmarks.length}</small></button></div><Tool label="关闭侧栏" onClick={() => setPanelOpen(false)}><X size={17}/></Tool></header>
      {panel === 'translation' ? <div className="translation-content"><div className="language-pair"><span>English</span><ArrowRight size={14}/><span>简体中文</span></div>
        {!selected ? <div className="empty-panel"><Languages size={31} strokeWidth={1.25}/><h3>未选择文本</h3><span className="subtle">EN → 中文</span></div> : <><div className="selection-heading">原文 <span>{selected.text.length} 字符</span></div><blockquote className="selected-text">{selected.text}</blockquote>
          <div className="result-heading">译文 {result && <span>{result.cached ? '本地缓存' : result.provider}</span>}</div>
          {busy ? <div className="loading" role="status"><LoaderCircle size={17} className="spin"/>正在翻译…<button onClick={cancel}>取消</button></div> : error ? <div className="translation-error" role="alert"><p>{error}</p><button onClick={() => translate()}><RotateCcw size={14}/>重试</button>{!credential.configured && <button onClick={() => setSettingsOpen(true)}><KeyRound size={14}/>配置密钥</button>}</div> : result ? <><p className="translated-text" lang="zh-CN">{result.translation}</p><div className="result-actions"><Tool label="复制译文" onClick={() => copy(result.translation)}><Copy size={17}/></Tool><Tool label="收藏词句" onClick={saveBookmark}><Bookmark size={17}/></Tool><Tool label="重新翻译" onClick={() => translate()}><RotateCcw size={16}/></Tool></div></> : <button className="primary-button" onClick={() => translate()}><Languages size={16}/>翻译选中内容</button>}
          <details className="context"><summary>所用语境<ChevronDown size={14}/></summary><p>{selected.context}</p></details></>}
        <button className="provider-status" onClick={() => setSettingsOpen(true)}><span className={`status-dot ${!credential.configured ? 'unconfigured' : ''}`}/>{credential.configured ? `DeepL API ${credential.tier === 'free' ? 'Free' : 'Pro'}` : '翻译服务未配置'}<Settings2 size={14}/></button>
      </div> : <div className="bookmarks">{state.bookmarks.length ? state.bookmarks.map(b => <section className="bookmark-item" key={b.id}><div className="bookmark-top"><button onClick={() => choose(b.articleId)}>ESSAY {b.articleId}<ArrowRight size={13}/></button><Tool label="删除收藏" onClick={() => setState(s => ({ ...s, bookmarks: s.bookmarks.filter(x => x.id !== b.id) }))}><Trash2 size={15}/></Tool></div><p className="bookmark-original">{b.text}</p><p>{b.translation}</p><Tool label="复制收藏" onClick={() => copy(`${b.text}\n${b.translation}`)}><Copy size={14}/></Tool></section>) : <div className="empty-panel"><Bookmark size={30} strokeWidth={1.25}/><h3>暂无词句收藏</h3></div>}</div>}
    </aside>}
    {toolbar && selected && <div className="selection-toolbar" style={{ left: selected.x, top: selected.y }} onPointerDown={e => e.preventDefault()}><button onClick={() => translate()}><Languages size={16}/>翻译</button><button onClick={() => copy(selected.text)} title="复制原文" aria-label="复制原文"><Copy size={16}/></button><button onClick={() => setToolbar(false)} aria-label="收起选区菜单"><X size={15}/></button></div>}
    <dialog ref={settingsDialog} className="settings-dialog" onCancel={() => setSettingsOpen(false)} onClick={e => { if (e.target === settingsDialog.current) setSettingsOpen(false); }}>
      <div className="settings-shell"><header><div><small>PREFERENCES</small><h2>阅读与翻译设置</h2></div><Tool label="关闭设置" onClick={() => setSettingsOpen(false)}><X size={20}/></Tool></header>
        <section><h3><Type size={17}/>阅读外观</h3><label className="range-label">字号 <span>{state.settings.fontSize}px</span><input aria-label="字号" type="range" min={16} max={26} value={state.settings.fontSize} onChange={e => updateSettings({ fontSize: +e.target.value })}/></label><label className="range-label">行距 <span>{state.settings.lineHeight.toFixed(1)}</span><input aria-label="行距" type="range" min={1.5} max={2.4} step={0.1} value={state.settings.lineHeight} onChange={e => updateSettings({ lineHeight: +e.target.value })}/></label><div className="setting-row"><span>主题</span><div className="segmented"><button aria-pressed={state.settings.theme === 'light'} onClick={() => updateSettings({ theme: 'light' })}><Sun size={15}/>浅色</button><button aria-pressed={state.settings.theme === 'dark'} onClick={() => updateSettings({ theme: 'dark' })}><Moon size={15}/>深色</button></div></div><label className="setting-row"><span>目标词高亮</span><input type="checkbox" checked={state.settings.highlight} onChange={e => updateSettings({ highlight: e.target.checked })}/></label></section>
        <section><h3><Languages size={17}/>翻译服务</h3><div className="setting-row"><span>DeepL API</span><select aria-label="DeepL 账户类型" value={tier} onChange={e => setTier(e.target.value as 'free' | 'pro')}><option value="free">Free</option><option value="pro">Pro</option></select></div><label className="key-label">API Key <span>{credential.configured ? '已配置' : '未配置'}</span><input aria-label="API Key" type="password" autoComplete="off" placeholder={credential.configured ? '输入新密钥以替换' : '输入你的 DeepL API Key'} value={key} onChange={e => setKey(e.target.value)}/></label><label className="setting-row"><span>使用系统安全存储保存密钥</span><input type="checkbox" checked={persist} onChange={e => setPersist(e.target.checked)}/></label><div className="setting-actions"><button className="primary-button" disabled={savingKey || !key.trim()} onClick={() => saveKey()}><KeyRound size={15}/>{savingKey ? '保存中…' : '保存密钥'}</button><button className="text-button" disabled={savingKey || !credential.configured} onClick={() => saveKey(true)}>删除密钥</button></div><p className="privacy-note">翻译时，选中文本及其所在段落将发送给 DeepL。可能产生 API 费用；密钥不会随备份导出。网页预览不保存密钥。</p><label className="setting-row"><span>选中后自动翻译</span><input type="checkbox" checked={state.settings.autoTranslate} onChange={e => updateSettings({ autoTranslate: e.target.checked })}/></label></section>
        <section><h3><Bookmark size={17}/>本地资料</h3><div className="backup-actions"><button onClick={() => void unwrap(api.exportBackup()).then(ok => ok && setNotice('备份已导出')).catch(e => setNotice(e.message))}><ArrowDownToLine size={16}/>导出进度与收藏</button><button onClick={importBackup}><ArrowUpFromLine size={16}/>导入备份</button><button onClick={() => { if (confirm('清除翻译缓存？阅读进度和收藏将保留。')) void unwrap(api.clearCache()).then(() => setNotice('翻译缓存已清除')).catch(e => setNotice(e.message)); }}><Trash2 size={16}/>清除翻译缓存</button></div></section>
      </div>
    </dialog>
    {notice && <div className="toast" role="status">{notice}<button aria-label="关闭提示" onClick={() => setNotice('')}><X size={14}/></button></div>}
  </div>;
}
