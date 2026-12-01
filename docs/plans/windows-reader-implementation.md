# Windows Reader Implementation Plan

Goal: ship a Windows x64 reader with 24 embedded articles, context-aware selection translation, local progress, saved passages, backups and a repeatable Windows build.

Architecture: Electron main owns network requests, credentials and local files. React renders immutable article content and sends validated requests through a restricted preload bridge. DeepL is the first provider; translation is unavailable without a user credential rather than mocked.

Tech stack: Electron 45, React, TypeScript, Vite 8, electron-builder, Node test runner, Playwright.

## Work Scope

- [x] Create isolated reader/ app without modifying article prose.
- [x] Validate imported state and selection requests; atomic local JSON writes; implement OS-protected credentials (real Windows credential-store validation still pending).
- [x] Implement reader, article list, selection toolbar, translation panel and settings.
- [x] Implement contextual DeepL requests, bounded cache, cancellation, clear error states and bookmarks.
- [x] Test backend with mocked transport; test rendered selection, navigation, settings and backup UI in Chrome; test real IPC/cache/persistence in macOS Electron.
- [x] Add Windows x64 build workflow and package documentation. No remote repository or release publication without user authorization.
- [ ] Verify live translation with the user's API Key.
- [ ] Verify installation, credentials and launch on a clean Windows x64 machine.
- [ ] Publish a reviewed GitHub Release after user authorization.

## Verification Gates

Run `npm test`, `npm run build`, `npm run test:ui` in reader/. Confirm 24 complete articles, no paragraph loss, protected renderer, no key in frontend or export, latest-selection-only result, no broad file or network bridge. Inspect screenshots at desktop and narrow viewports.

Live translation quality requires the user's API Key and remains unverified without one. Windows install/start requires a Windows machine; a macOS smoke test is not Windows certification. Keep those limitations visible in delivery notes.
