import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '..');
const read = name => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const plan = read('article_assignments.json');
const source = read('cet6_520plus_words.json').words;
const irregular = {
  arise: ['arose', 'arisen'], breed: ['bred'], cling: ['clung'],
  forbid: ['forbade', 'forbidden'], grasp: [], infer: ['inferred', 'inferring'],
  occur: ['occurred', 'occurring'], prefer: ['preferred', 'preferring'],
  refer: ['referred', 'referring'], recur: ['recurred', 'recurring'],
  transfer: ['transferred', 'transferring'], confer: ['conferred', 'conferring'],
  defer: ['deferred', 'deferring'], deter: ['deterred', 'deterring'],
  criterion: ['criteria'], phenomenon: ['phenomena'], hypothesis: ['hypotheses'],
  thesis: ['theses'], crisis: ['crises'], analysis: ['analyses'],
  underlie: ['underlies', 'underlay', 'underlain', 'underlying'],
  undergo: ['underwent', 'undergone', 'undergoing', 'undergoes'],
  withhold: ['withheld'], withdraw: ['withdrew', 'withdrawn'],
  withstand: ['withstood'], shrink: ['shrank', 'shrunk'],
  strive: ['strove', 'striven']
};

// Enumerate complete forms, never match substrings or derived word families.
const forms = word => {
  const set = new Set([word, word + 's', ...(irregular[word] || [])]);
  if (/(s|x|z|ch|sh|o)$/.test(word)) set.add(word + 'es');
  if (/[^aeiou]y$/.test(word)) {
    set.add(word.slice(0, -1) + 'ies');
    set.add(word.slice(0, -1) + 'ied');
  } else set.add(word + (word.endsWith('e') ? 'd' : 'ed'));
  set.add(word.endsWith('e') && !word.endsWith('ee')
    ? word.slice(0, -1) + 'ing' : word + 'ing');
  return set;
};
const dictionaries = new Map(source.map(word => [word, forms(word)]));
const exact = new Set(source);
const tokens = text => text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];
const countWords = text => (text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length;
const targetId = process.argv.find(arg => /^\d{2}$/.test(arg));
const finalize = process.argv.includes('--finalize');
const articles = [];
const missingFiles = [];
const records = new Map(source.map(word => [word, []]));
let failed = false;
for (const assignment of plan.articles) {
  if (targetId && assignment.id !== targetId) continue;
  const file = `articles/${assignment.id}.json`;
  if (!fs.existsSync(path.join(root, file))) {
    missingFiles.push(file);
    continue;
  }
  const article = read(file);
  assert.equal(article.id, assignment.id);
  assert(article.paragraphs.length >= 7);
  assert(article.paragraphs.every(p => typeof p === 'string' && p.trim()));
  const body = article.paragraphs.join('\n\n');
  const wordCount = countWords(body);
  const found = new Set();
  article.paragraphs.forEach((paragraph, p) => {
    const sentences = paragraph.match(/[^.!?]+(?:[.!?]+["']?|$)/g) || [paragraph];
    for (const sentence of sentences) {
      const sentenceTokens = tokens(sentence);
      for (const word of source) {
        const matched = sentenceTokens.find(t => dictionaries.get(word).has(t)
          && (!exact.has(t) || t === word));
        if (!matched) continue;
        found.add(word);
        records.get(word).push({
          article_id: article.id, surface_form: matched,
          paragraph: p + 1, context_sentence: sentence.trim()
        });
      }
    }
  });
  const missing = assignment.target_words.filter(w => !found.has(w));
  const lengthOk = wordCount >= 700 && wordCount <= 1050;
  if (missing.length || !lengthOk) failed = true;
  console.log(`${article.id}: ${wordCount} words; ${assignment.target_words.length - missing.length}/${assignment.target_words.length} assigned; ${missing.length ? 'MISSING ' + missing.join(', ') : 'all found'}${lengthOk ? '' : '; LENGTH OUT OF RANGE'}`);
  articles.push({ ...article, word_count: wordCount,
    target_words: assignment.target_words,
    matched_source_words: [...found].sort(),
    target_coverage: { matched: assignment.target_words.length - missing.length, missing },
    file });
}
if (finalize) {
  assert(!targetId, 'Finalize must check every article');
  assert.equal(missingFiles.length, 0, `Missing files: ${missingFiles.join(', ')}`);
  assert(!failed, 'Resolve length and target coverage failures before finalizing');
  const words = source.map(word => ({ word,
    planned_article: plan.articles.find(a => a.target_words.includes(word)).id,
    occurrences: records.get(word) }));
  assert(words.every(w => w.occurrences.length), 'Every source word must occur in prose');
  const corpus = {
    metadata: { version: 1, language: 'en', source_wordlist: 'cet6_520plus_words.json',
      assignment_file: 'article_assignments.json', article_count: articles.length,
      status: 'complete_draft_set',
      total_body_words: articles.reduce((n, a) => n + a.word_count, 0),
      covered_source_headwords: words.filter(w => w.occurrences.length).length,
      difficulty: 'Calibrated to user-approved Article 01; unrestricted peer-level vocabulary.',
      formatting: 'Paragraphs are plain text. target_words defines optional highlighting.',
      coverage_note: 'Body-only full-token matching against explicit inflection candidates, followed by editorial review. Occurrences record one matched surface form per sentence, not token frequencies.' },
    articles };
  const coverage = read('vocabulary_coverage.json');
  coverage.metadata.status = 'drafts_complete';
  coverage.metadata.covered_headwords = words.filter(w => w.occurrences.length).length;
  coverage.metadata.verification = 'Full-token body matching and editorial review; occurrence entries are sentence-level evidence, not token counts.';
  coverage.words = words;
  fs.writeFileSync(path.join(root, 'articles.json'), JSON.stringify(corpus, null, 2) + '\n');
  fs.writeFileSync(path.join(root, 'vocabulary_coverage.json'), JSON.stringify(coverage, null, 2) + '\n');
  const assigned = articles.flatMap(a => a.target_words);
  assert.equal(new Set(assigned).size, source.length);
  assert.deepEqual([...assigned].sort(), [...source].sort());
  const checks = {
    article_count: articles.length,
    total_body_words: corpus.metadata.total_body_words,
    body_word_count_range: [Math.min(...articles.map(a => a.word_count)), Math.max(...articles.map(a => a.word_count))],
    expected_source_headwords: source.length,
    assigned_headwords: assigned.length,
    unique_assigned_headwords: new Set(assigned).size,
    covered_source_headwords: words.filter(w => w.occurrences.length).length,
    missing_assigned_headwords: articles.flatMap(a => a.target_coverage.missing),
    evidence_scope: 'Article bodies only; titles and target lists excluded.',
    methodology: 'Exact tokens plus bounded inflection candidates; derivative substitutions do not satisfy coverage. Numeric checks do not themselves certify literary quality.',
    articles: articles.map(a => ({ id: a.id, title: a.title, word_count: a.word_count,
      paragraph_count: a.paragraphs.length, assigned: a.target_words.length,
      matched_assigned: a.target_coverage.matched, missing: a.target_coverage.missing }))
  };
  fs.writeFileSync(path.join(root, 'article_validation.json'), JSON.stringify(checks, null, 2) + '\n');
  const index = [
    '# 六级主题阅读：24 篇完整初稿', '',
    `已完成 24 篇英文正文，共 ${corpus.metadata.total_body_words.toLocaleString('en-US')} 词。原词表 1,028 个词头全部在正文出现。`, '',
    '## 阅读与加工', '',
    '- articles.json：完整合集，包含正文、题目、篇幅、目标词和覆盖摘要。',
    '- articles/01.json 至 articles/24.json：逐篇源文件，修改正文请以这些文件为准，再重新生成合集。',
    '- vocabulary_coverage.json：按原词头索引的正文证据，记录篇号、实际词形、段落号和句子。',
    '- article_validation.json：自动校验结果；文章质量另经逐篇编辑检查。',
    '- 正文存为 paragraphs 字符串数组，不嵌入 Markdown 加粗。需要展示时可依据 target_words 添加标记。',
    '- 部分标题在实际写作时进行了调整；篇号与原词汇分配保持一致。',
    '- 第 01 篇保留用户确认的版本；其余是待用户阅读的完整初稿，不标记为用户已认可。',
    '- 第 01 篇为 929 词；其余篇目按 700–900 词写作。正文词数不含题目和元数据。',
    '- 全套采用分析型文章，允许表外同等难度词汇。没有另加译文、练习题或逐词释义。',
    '- 具体人物、机构与事件的示例均为虚构或假设情境；文中的法律、经济与健康讨论不构成个体专业建议。', '',
    '## 目录', '',
    '| 篇号 | 英文标题 | 正文词数 | 目标词覆盖 |',
    '|---|---|---:|---:|',
    ...articles.map(a => `| ${a.id} | ${a.title} | ${a.word_count} | ${a.target_coverage.matched}/${a.target_words.length} |`), '',
    '## 复核', '',
    '在本目录运行：', '', '```sh', 'node scripts/check_articles.mjs',
    'node scripts/check_articles.mjs --finalize', '```', '',
    '第一条只检查已有正文；第二条要求 24 篇齐全并通过检查，然后重建合集、覆盖记录、校验结果和本目录。',
    '覆盖允许常规屈折变化，不把派生词自动算作原词。记录以句子为单位，不等于单词出现频次。',
    '词汇在指定篇目前自然出现时也如实记录；“目标词分配”和“首次实际出现”不是同一概念。', ''
  ];
  fs.writeFileSync(path.join(root, 'ARTICLE_INDEX.md'), index.join('\n'));
  console.log(`FINAL: ${articles.length} articles; ${corpus.metadata.total_body_words} body words; ${words.length} covered headwords.`);
}
if (failed) process.exitCode = 1;
