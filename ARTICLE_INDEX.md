# 六级主题阅读：24 篇完整初稿

已完成 24 篇英文正文，共 17,917 词。原词表 1,028 个词头全部在正文出现。

## 阅读与加工

- articles.json：完整合集，包含正文、题目、篇幅、目标词和覆盖摘要。
- articles/01.json 至 articles/24.json：逐篇源文件，修改正文请以这些文件为准，再重新生成合集。
- vocabulary_coverage.json：按原词头索引的正文证据，记录篇号、实际词形、段落号和句子。
- article_validation.json：自动校验结果；文章质量另经逐篇编辑检查。
- 正文存为 paragraphs 字符串数组，不嵌入 Markdown 加粗。需要展示时可依据 target_words 添加标记。
- 部分标题在实际写作时进行了调整；篇号与原词汇分配保持一致。
- 第 01 篇保留用户确认的版本；其余是待用户阅读的完整初稿，不标记为用户已认可。
- 第 01 篇为 929 词；其余篇目按 700–900 词写作。正文词数不含题目和元数据。
- 全套采用分析型文章，允许表外同等难度词汇。没有另加译文、练习题或逐词释义。
- 具体人物、机构与事件的示例均为虚构或假设情境；文中的法律、经济与健康讨论不构成个体专业建议。

## 目录

| 篇号 | 英文标题 | 正文词数 | 目标词覆盖 |
|---|---|---:|---:|
| 01 | When Studying Becomes a Performance | 929 | 44/44 |
| 02 | What Should an Exam Measure? | 724 | 44/44 |
| 03 | What a Museum Can Teach a Classroom | 716 | 44/44 |
| 04 | Choosing a Job Beyond the Salary | 710 | 44/44 |
| 05 | The Work Behind a Working Team | 700 | 43/43 |
| 06 | When Flexibility Becomes Pressure | 725 | 42/42 |
| 07 | Keeping Judgment in the Loop | 713 | 44/44 |
| 08 | The Permission Hidden Inside Convenience | 715 | 41/41 |
| 09 | Before You Share That Story | 736 | 44/44 |
| 10 | Clean Energy and Difficult Choices | 709 | 43/43 |
| 11 | The City Between Destinations | 703 | 42/42 |
| 12 | The Hidden Life of a Broken Appliance | 720 | 42/42 |
| 13 | The Purchase Before the Reason | 754 | 43/43 |
| 14 | A Small Business Cannot Forecast Everything | 706 | 43/43 |
| 15 | Why the Same Price Rise Feels Different | 812 | 43/43 |
| 16 | Rest Is Not a Reward for Finishing Everything | 753 | 41/41 |
| 17 | The Problem with a Perfect Routine | 783 | 41/41 |
| 18 | After the Plan Falls Apart | 795 | 44/44 |
| 19 | The Distance Before the Starting Line | 762 | 43/43 |
| 20 | Who Gets to Decide What a Public Space Is For? | 766 | 43/43 |
| 21 | Care as Part of Ordinary Life | 730 | 42/42 |
| 22 | A Tradition That Is Allowed to Change | 749 | 41/41 |
| 23 | Disagreement Without an Enemy | 740 | 43/43 |
| 24 | Choosing Before Certainty Arrives | 767 | 44/44 |

## 复核

在本目录运行：

```sh
node scripts/check_articles.mjs
node scripts/check_articles.mjs --finalize
```

第一条只检查已有正文；第二条要求 24 篇齐全并通过检查，然后重建合集、覆盖记录、校验结果和本目录。
覆盖允许常规屈折变化，不把派生词自动算作原词。记录以句子为单位，不等于单词出现频次。
词汇在指定篇目前自然出现时也如实记录；“目标词分配”和“首次实际出现”不是同一概念。
