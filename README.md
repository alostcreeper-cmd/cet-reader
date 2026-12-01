# CET Reader / 六级主题阅读器

面向六级约 520–530 分学习者的本地英文阅读器。内置 24 篇主题文章、17,917 个正文词和 1,028 个目标词头。原始文章保留为 JSON，应用不改写文章内容。

## 当前状态

- 目标平台：Windows x64；界面与桌面程序在 macOS 开发机验证。
- 文章阅读、目录搜索、词汇高亮、字号/行距、深浅色、进度、词句收藏及 JSON 备份已实现。
- 翻译接入 DeepL API，支持任意选中的单词、短语、句子或跨段文本，不局限于目标词表。
- 没有内置公共 API Key；真实服务的翻译质量与可达性尚需用户密钥验收。
- 公开仓库：[alostcreeper-cmd/cet-reader](https://github.com/alostcreeper-cmd/cet-reader)。Windows 真机安装验收尚未进行。

## Windows 用户使用

从 [v0.1.0 候选版下载页](https://github.com/alostcreeper-cmd/cet-reader/releases/tag/v0.1.0) 下载匹配 `win-x64` 的程序包，而不是仅下载 Source code。该版本标记为 Pre-release，尚未通过 Windows 真机验收。

- `CET-Reader-0.1.0-win-x64-setup.exe`：安装程序。
- `CET-Reader-0.1.0-win-x64-portable.exe`：免安装程序，不代表进度文件也存放在程序旁边。
- `CET-Reader-0.1.0-win-x64.zip`：完整程序目录。解压后运行 `win-unpacked/CET Reader.exe`，不要只拷贝 exe 而丢弃同目录资源。
- 三种程序包均内置完整文章与运行时，用户不需要 Node.js 或本地开发服务器。
- 当前未配置代码签名。发布候选版前需核对校验值，并在干净 Windows 机器上测试系统信任提示、首次启动和卸载。

下载页附带 `SHA256SUMS.txt`。实际产物与验收记录见 `reader/VERIFICATION.md`。

## 翻译

1. 在桌面程序的设置中选择 DeepL API Free 或 Pro，填写对应的 API Key。
2. 默认使用操作系统安全存储保护密钥；取消勾选后只在本次会话保留。安全存储不可用时会报错，不会静默改存明文。
3. 用鼠标双击单词或拖选文字，点击选区旁的翻译按钮，在右侧查看译文。也可开启选中后自动翻译。
4. 可以复制译文、重试、取消、收藏原文和译文。

翻译时会把所选文本及其涉及段落发送给 DeepL，段落只作为上下文。长选区的上下文会裁剪；选区上限 4,000 字符，上下文上限 6,000 字符。在线服务可能收费，服务条款与额度由用户账户决定。普通 DeepL 网页账户并不等于配置好了 API。

这不是词典：首版不提供音标、全部词义或词性。单词译法由服务结合上下文生成，仍需核验多义词、否定和长句。

## 离线与隐私

- 全部文章、阅读设置、进度和收藏离线可用。
- 相同文章版本、相同选区及上下文、相同 Free/Pro 类型的已缓存译文可离线显示；新翻译必须联网。
- 不记录完整请求日志，不在文章、前端、备份或仓库中嵌入 API Key。
- 进度与收藏保存到 Electron 的系统用户数据目录。Windows 通常位于 `%APPDATA%/cet-reader`，具体由运行环境确定。
- 安装版与免安装版使用同一应用资料目录。卸载默认保留用户数据。
- 备份只包含进度、排版设置和收藏的原文/译文，不包含 API Key 或翻译缓存；换电脑后需重新配置密钥。
- 清除翻译缓存不会清除收藏。备份是可读 JSON，请按个人学习资料妥善保管。

## 开发与本地启动

开发环境使用 Node.js 24。在**完整项目**的 `reader` 目录运行，不要单独搬走该目录，因为构建需要上一级的文章数据。

```sh
npm ci
npm start
```

首次运行 Electron 会下载对应操作系统的运行时，需要网络。`npm start` 先构建，再打开桌面程序。

只预览界面：

```sh
npm run dev
```

默认地址 `http://127.0.0.1:5178`。网页预览支持阅读、设置、备份，但**不会发送翻译请求或保存 API Key**；其浏览器进度与桌面资料独立。

## 测试与 Windows 构建

```sh
npm test
npx playwright install chromium
npm run test:ui
npm run test:desktop
npm run pack:win
```

- 单元测试以显式模拟响应测试翻译协议和错误处理。
- UI 测试覆盖 24 篇逐段比对、真实鼠标选区、进度恢复及布局。
- 桌面测试使用临时资料目录，走真实 IPC/文件缓存，仅模拟外部翻译服务，不调用个人账户。
- Windows 构建输出到 `reader/release/`。建议在 Windows 本机或配置的 GitHub Actions 中构建。
- 在会生成 `._` 元数据文件的 macOS 外置磁盘构建时，将输出指定到本机 APFS 临时目录，例如 `npx electron-builder --win nsis portable --x64 --config.directories.output=/private/tmp/cet-reader-release`，防止元数据被归档检查误识别。
- `.github/workflows/windows-reader.yml` 支持手动执行，测试后生成两个 exe 与 SHA256 校验清单，上传为 Actions artifact，不自动发布 Release。
- 仓库上传完成后，可在 Actions 中执行 `Build Windows reader`；审核下载产物并完成真机验收后，再手动发布 Release。

## 数据与目录

- `articles.json`、`articles/`：完整文章。
- `cet6_520plus_words.json`：目标词表。
- `vocabulary_coverage.json`：词头及原文词形。
- `reader/src/`：阅读界面与选区提取。
- `reader/electron/`：受限 IPC、翻译请求、安全存储、缓存与备份。
- `reader/shared/`：状态与输入校验。
- `reader/tests/`：单元、浏览器、桌面测试。

## 发布边界

本仓库公开可见，但尚未为项目代码与文章选择开源许可证；公开可见不代表已授予开源许可。第三方组件各自的许可证仍然适用，Electron 自带的 LICENSE/Chromium 授权文件不得从发行目录中移除。

当前不提供自动更新、全文自动翻译、离线翻译模型、账户同步或移动端安装包。
