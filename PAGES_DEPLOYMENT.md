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

Local checks and deployment/public acceptance receipts are recorded under `qa/pages/`. The final deployment/run URLs and exact results are added only after they have actually completed. A configured workflow alone is not a successful deployment.

No physical Android/iPhone QA is claimed. Browser storage/codec/permission limits from the original Portfolio report still apply. GitHub Pages uses its own browser origin, so localhost messages are neither migrated nor overwritten. All verification messages/files belong only to disposable browser profiles and are never written back to a server or committed into the seed.

## References

- [Expo CLI: hosting with sub-paths](https://docs.expo.dev/more/expo-cli/#hosting-with-sub-paths).
- [GitHub: custom Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).

Kiri Customization: **0% new implementation**. Shared design tokens remain unchanged.
