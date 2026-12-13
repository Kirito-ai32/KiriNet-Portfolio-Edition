# KiriNet / Portfolio Edition

An offline-first, interactive frontend portfolio built from the original KiriNet React Native Web application. The commercial messenger is closed; this edition is a separate demonstration, not a live messaging service.

**No backend. No real accounts. No production credentials.** All people, conversations, reports and publications are fictional. Every change stays in this browser's IndexedDB.

## Live Demo

[Open KiriNet Portfolio Edition](https://kirito-ai32.github.io/KiriNet-Portfolio-Edition/)

GitHub Pages is published automatically from `codex/portfolio-edition` by `.github/workflows/pages.yml`, after root and repository-prefix regression checks. A post-deployment browser job verifies the actual public URL. No original KiriNet infrastructure is involved.

![Original KiriNet chat UI on desktop](qa/screenshots/desktop-offline-restart.png)

## Run The Ready Build

The production web build is included in `site/`. With Node.js installed, no package installation or internet connection is needed:

```sh
node tools/serve.cjs
```

Open <http://127.0.0.1:4173>. Stop the local server with Ctrl+C. This dependency-free static server listens only on loopback; it is not FastAPI and does not access a database or remote API.

Choose Mira (fictional Owner), Ren (ordinary account), or Lumen (fictional Admin). Try a conversation, a sticker, a track, or Settings > Control Center. The demo does not ask for a real password.

After **Ready offline** appears, the application and bundled media are cached. You can reload it with the network disabled. Local messages and attachments survive closing and reopening the browser. Keep the same origin/port to keep the same local database.

Do not open `index.html` through `file://`. The committed `site/` is the local/root-origin build. The separate `npm run build:pages` command exports `pages-site/` for `/KiriNet-Portfolio-Edition/`, including prefixed resources, scoped Service Worker/cache and a custom `404.html` route handoff. Local data is origin-scoped: the hosted demo does not import or overwrite localhost data.

## Explore

| Area | Interactive demonstration |
| --- | --- |
| Messenger | Direct and global chats; send, edit, delete, reply, forward, reactions, pinned messages, search and contextual actions |
| Chat list | Per-account folders, pin/archive gestures, unread controls and local conversation removal |
| Media | Bundled synthetic audio/video/art; local image, video, music and document attachments; browser voice recording where supported |
| Playback | Original audio session, full player, queue and Kiri Island; existing local swipe/drag machinery, not a second player |
| Stickers | Two static packs, preview, install/remove, recent and favorite stickers |
| Updates | Fictional official channel, local publications/reactions and existing Updates Studio UI |
| Control Center | Overview, Users directory/details, synthetic moderation case workflow, Updates Studio, Audit and own Security session |
| Preferences | RU/EN, profile autosave, supported media preferences, account switching and complete demo reset |

Settings > **Reset demonstration data** clears the local world, preferences and user-selected Blobs, then restores the fictional seed. It does not touch any external system. Clearing browser site data also destroys local changes. Do not use the demo as storage for important files.

![KiriNet mobile chat](qa/screenshots/mobile-chat.png)

## Development

Verified local toolchain: Node.js 24.13.1, npm 11.19.0. Dependencies are pinned by `frontend/package-lock.json`. No `.env`, Android SDK, Java, Python, MongoDB or cloud account is needed.

```sh
cd frontend
npm ci --ignore-scripts
npm run web
```

The development server is tooling, not the offline production runtime. To verify and rebuild:

```sh
cd frontend
npm run typecheck
npm run lint
npm test
npm run test:core
npm run build
npm run test:browser
```

The browser suite starts the local static server automatically. On Windows it uses installed Google Chrome. On Linux install its test browser first: `npx playwright install --with-deps chromium`. Downloads are development-only. `npm run build` exports Expo web and generates the precache, ready `site/`, and `BUILD_RECEIPT.json` (sizes and SHA-256).

Pages build and verification details are recorded in [PAGES_DEPLOYMENT.md](PAGES_DEPLOYMENT.md). The Pages export is generated in CI rather than committed over the local build. A first cold deep link uses GitHub's custom 404 response to reach the entry document and restore the clean route/query/fragment before Expo starts; subsequent controlled/offline navigations use the cached entry document directly.

## Architecture

- Original `frontend/app`, `components`, `services`, `stores`, theme tokens and UI v2 references are reused, not redrawn as a static mockup.
- `portfolio/provider.ts` replaces REST with a local provider retaining existing client contracts. Atomic IndexedDB read/write transactions serialize world mutations; events are emitted after commit. UUID receipts, version checks and tombstones prevent duplicate/reappearing messages.
- `portfolio/socket.ts` / `events.ts` provide the original socket facade using an in-page event bus and same-origin BroadcastChannel, without a WebSocket server.
- `portfolio/database.ts` stores the fictional world, account-scoped preferences and Blob attachments. Runtime Blob URLs are hydrated after restart.
- `portfolio/userStore.ts` / `session.ts` replace production authentication with revision-bound fictional identity selection. **Demo roles are not a security boundary against the browser's owner or DevTools.**
- The existing audio session, media session, media host, Kiri Island and gesture contracts remain the playback/interaction foundation.
- `tools/serve.cjs` serves local assets with a restrictive CSP and Range support. The generated service worker precaches local assets and supports offline Range responses.

## Intentional Boundaries

- No remote users, delivery guarantees, push service, production login, payments, APK updates, real sanctions or infrastructure telemetry.
- No unfinished Kiri Customization screens/presets, role-management/configuration UI, marketplace, calls, location, polls or disappearing-message controls. Shared default presentation tokens remain intact.
- Static stickers only. No claim of animated sticker/avatar support. Seed voice audio is a synthetic tone, not a real person's recording.
- Recording needs browser microphone permission and HTTPS or localhost. Autoplay requires a user gesture; formats/codecs depend on the browser. Recordings use its available codec, not guaranteed M4A.
- IndexedDB/cache persistence is subject to browser quota, private-mode policies and eviction. Attachments have a 50 MB upper bound (images 10 MB in the original composer). Files are local, not backed up or synchronized to another device.
- Offline use requires one successful complete asset load. A fresh browser/device cannot load an unhosted app from nothing. The supplied static build can be transferred and served without internet.
- Browser screenshots/mobile viewport checks are not physical Android or iPhone QA. See [verification report](PORTFOLIO_IMPLEMENTATION.md) for exact evidence and remaining gaps.

## Provenance

Based on the owner-approved archive branch `codex/archive-20261212`, commit `dafb798a285ccebd6ad1699536a18868fc270e37`. The Archive and original messenger are not modified. Only frontend source, approved design references and synthetic demo assets belong in this public repository; no backend, private registry, user database, real media, signing key or old Git history is included.

KiriNet's design/source remains the project owner's work. Public visibility is not a new license grant. Dependency notices are listed in `THIRD_PARTY_NOTICES.md`.
