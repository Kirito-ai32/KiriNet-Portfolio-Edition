# GitHub Pages Deployment

## Scope

Live URL: <https://kirito-ai32.github.io/KiriNet-Portfolio-Edition/>

Source branch: `codex/portfolio-edition`. Only this public Portfolio repository is deployed. The original KiriNet, private Archive, backend, credentials and infrastructure remain untouched. No design, audio engine, gestures, message features or account schema is replaced.

## Deployment Contract

- `frontend/app.config.ts` selects Expo's `experiments.baseUrl` using the non-secret build variable `KIRINET_BASE_PATH`. Default empty value preserves root/local routing; Pages uses `/KiriNet-Portfolio-Edition`.
- `portfolio/deployment.ts` maps logical static media paths to the deployment prefix exactly once. Logical Local Data Provider `/api/` references remain local; opaque Blob references and IndexedDB keys are not rewritten.
- Bundled resources are prefixed by Expo. Seed images/audio/video, avatars and stickers are mapped through the existing media resolver. The login avatar resolver uses the same path policy.
- Pages and local builds are separate: `npm run build` writes the committed `site/`; `npm run build:pages` writes ignored `pages-site/`. The latter never overwrites the ready local build.
- The worker is registered only under the application prefix. Its asset list, navigation fallback and cache namespace use that scope. Activation does not delete another application's caches, and its fetch handler ignores neighboring project paths.
- `404.html` transfers a cold deep link to the entry document using a reserved query parameter. An inline index bootstrap restores the same-origin, in-scope route/query/fragment before Expo Router starts. It rejects escapes outside the application scope. Once the worker controls the origin path, reload/offline navigation uses its cached entry directly.
- A cold non-file deep-link request initially receives GitHub Pages' custom **HTTP 404**, followed by the entry document's **HTTP 200**; the visible clean URL is restored. Pages does not provide server-side SPA rewrites. This is not presented as an origin-level HTTP-200 rewrite for every dynamic URL.
- `deployment.json` exposes only the public source commit, base path and cache identity, allowing post-deployment checks to reject a stale deployment.

## Automatic Workflow

`.github/workflows/pages.yml` runs on pushes to `codex/portfolio-edition` and manual dispatch:

1. Fresh checkout/install, TypeScript, ESLint, unit tests and original core regressions.
2. Build/verify the root deployment and run the original browser suite.
3. Build the prefix deployment; run the browser suite plus Pages-specific acceptance against a server that simulates Pages' real 404 behavior, not an artificial server rewrite.
4. Upload only `pages-site/` with `actions/upload-pages-artifact`.
5. Deploy with `actions/deploy-pages` in the `github-pages` environment.
6. Test the actual public URL: entry/resources, source commit, cold direct links, IndexedDB, media, Range, offline sends/reload and a completely closed browser reopened offline.

Pages write/OIDC permissions are limited to the deploy job. No custom token or production secret is needed. Root PR/manual verification remains in `.github/workflows/web.yml`; the Pages workflow owns branch-push regression/deployment so two identical root CI runs are not started for every push.

## Local Commands

Root/local use remains unchanged:

```sh
node tools/serve.cjs
```

From `frontend`, `npm run build:pages` prepares the hosted variant. To preview its exact path/404 behavior in PowerShell from the repository root:

```powershell
$env:KIRINET_BASE_PATH = '/KiriNet-Portfolio-Edition'
$env:KIRINET_PAGES_SIMULATION = '1'
$env:PORTFOLIO_TEST_URL = 'http://127.0.0.1:4173/KiriNet-Portfolio-Edition/'
npm --prefix frontend run test:browser
npm --prefix frontend run test:pages
```

For live acceptance, set only `PORTFOLIO_TEST_URL` to the live URL and run `npm --prefix frontend run test:pages`. That configuration starts no local server. An optional `EXPECTED_DEPLOY_SHA` checks the exact published commit.

## Verification Record

**DEPLOYED / PUBLIC VERIFIED**, 2026-12-13. The published application is source commit `615b28dd5d0fe50105ef06c8f097fde7326f3140` on `codex/portfolio-edition`.

[GitHub Actions run 49128530901](https://github.com/Kirito-ai32/KiriNet-Portfolio-Edition/actions/runs/49128530901) completed successfully: `build`, `deploy` and `public-verification`. The public entry returned HTTP 200; its `deployment.json` independently matched that exact source commit and cache `kirinet-portfolio:/KiriNet-Portfolio-Edition/:c9b924bd1385385e`.

| Check | Result |
| --- | --- |
| Unit / existing core / static HTTP | 20 / 61 / 2 passed |
| Root browser regression | 15 passed |
| Repository-prefix browser regression | 15 passed |
| Pages-specific local acceptance | 4 passed |
| Actual public Pages acceptance, Linux Chromium CI | 4 passed |
| Independent public Pages acceptance, Windows Chrome | 4 passed, 31.2 seconds |
| TypeScript | Passed |
| ESLint | 0 errors; 4 inherited warnings |
| Root and prefix build manifests | Verified |

Both public browser runs checked resources, worker scope, clean cold deep links including query/fragment, reload, IndexedDB text/image persistence, actual audio/video playback, fully disconnected reload and sending, cached Range 206 bytes, mobile-width overflow, and a complete browser close/reopen while offline. The cold route test starts with no controlling worker; it does not hide Pages' initial HTTP 404 behind an existing worker. Desktop and mobile screenshots from the actual public site were inspected and are retained below.

- [Deployment receipt](qa/pages/deployment-verification.json).
- [Independent public browser JSON](qa/pages-live-results.json) and [text output](qa/pages/live-browser.txt).
- [Public desktop screenshot](qa/screenshots/pages-live-desktop.png).
- [Public mobile/offline screenshot](qa/screenshots/pages-live-mobile-offline.png).
- Local preflight receipts remain under `qa/pages/`; `local-summary.json` deliberately records its earlier pre-deployment state, not the final deployment outcome.

Only documentation/receipts may follow the verified application commit without a new deployment (`[skip ci]`). Runtime changes trigger the complete workflow. Local Windows and Linux build cache digests can differ; the deployed identity above is the actual Linux CI artifact, not a claim of cross-platform byte-for-byte output.

No physical Android/iPhone QA or Safari/Firefox validation is claimed. Browser storage/codec/permission limits from the original Portfolio report still apply. Offline use requires the initial complete load and the Ready offline indicator; clearing site storage removes the local demo changes/cache. GitHub Pages uses its own browser origin, so localhost messages are neither migrated nor overwritten. All verification messages/files belong only to disposable browser profiles and are never written back to a server or committed into the seed.

Completed test profiles, Metro/Expo caches and the duplicate intermediate export were removed only inside this Portfolio workspace: **293,104,016 logical bytes**; observed free-space increase **303,611,904 bytes** (not an exact attribution on a running system). Both ready builds, dependencies, receipts and screenshots were preserved, and both build manifests passed verification again after cleanup. See [cleanup receipt](qa/pages/cleanup.json). The Archive remains clean at `dafb798a285ccebd6ad1699536a18868fc270e37`; the protected local registry's SHA-256 is unchanged.

## References

- [Expo CLI: hosting with sub-paths](https://docs.expo.dev/more/expo-cli/#hosting-with-sub-paths).
- [GitHub: custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Kiri Customization: **0% new implementation**. Shared design tokens remain unchanged.
