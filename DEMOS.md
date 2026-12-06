# Demos on vudo.univrs.io

The browser demos (primitive Spirits) are built in [`univrs/vudo`](https://github.com/univrs/vudo) under `demos/`.
This site publishes a pinned copy of them:

| URL | Served from |
|-----|-------------|
| `/demos` | React showcase (`src/pages/demos/Demos.tsx`, data in `src/lib/demos.ts`) |
| `/demos/<id>/` | Static demo page, synced into `public/demos/<id>/` |
| `/demos/_shared/` | Shared host, renderers, soul CSS and mycelium canvas |
| `/demos/catalog.json` | Upstream catalog (when univrs-vudo ships one) |
| `/demos/_index.json` | Written by the sync: pin, demo dirs, `demo.json`, page lede, thumbnails |
| `/demos/game-of-life` | Site-owned React demo (`public/demos/game-of-life/` holds its WASM). The sync never touches it. |
| `/play`, `/play/<hash>`, `/play/<author>/<name>@<version>` | React player for packages published to a DOLOS node (RFC 0004 D4c): fetched from `https://nexus.univrs.io` (or `?node=<loopback url>`), verified in the browser (`src/lib/play/verify-package.js`), played on `/demos/_shared/`. SPA fallback, like `/demos`. |

Everything in `public/demos/` except `game-of-life/` is generated. Do not edit it by hand: `--check` (run in CI) fails on any difference from `demos.lock.json`.

## The pin

`demos.lock.json` holds `{ repo, commit, synced_at, files: { path: sha256 } }`. `scripts/sync-demos.mjs`:

- exports `demos/` at the commit with `git archive`, so the files are exactly what was committed there and never a dirty working tree;
- copies every demo dir, `_shared/` and `catalog.json`. It leaves out `index.html` (the upstream catalog page, replaced by `/demos`), `README.md`, `node_modules/`, `target/`, `shim/`, `build.sh`, `build*.mjs`, `Cargo.*` and `*.rs`. The runners (`run.mjs`), `vendor.lock.json`, `_shared/vendor-check.mjs` and the `.wat` sources stay, because CI runs each runner against the synced copy;
- refuses an upstream demo named `game-of-life` and any dir that is not a plain lowercase id;
- writes `public/demos/_index.json` and the lock.

```bash
node scripts/sync-demos.mjs --commit <sha|ref>                    # shallow clone of github.com/univrs/vudo
node scripts/sync-demos.mjs --from ~/repos/univrs-vudo --commit <sha|ref>   # local checkout (default ref: HEAD)
node scripts/sync-demos.mjs --check                               # public/demos/ == lock?
```

## Card data

`/demos` uses `catalog.json` when the sync found one. Demos the catalog does not list still appear: their card comes from the demo's `demo.json`, or else from its dir name and the page's `<p class="lede">`. The pass/fail badge comes from the catalog's status, or else from `/demos/<id>/last-run.json` fetched live. The date is the run time when the result records one (`ran_at`, `generated_at`, `timestamp`, ...). Otherwise the card shows "as of pin" and the pinned commit's date. A `thumb.webp` / `thumb.png` / `thumb.jpg` in the demo dir becomes the card preview; without one the card shows a styled placeholder.

## Routes: `/demos` vs static `/demos/<id>/`

Cloudflare Pages serves a matching static asset first and falls back to the SPA's `index.html` only when nothing matches (the site has no top-level `404.html`).

- `/demos` and `/demos/` match no asset because the sync never writes `public/demos/index.html`, so they reach the React route. Shipping upstream's `demos/index.html` there would have shadowed the showcase.
- `/demos/<id>/` matches `public/demos/<id>/index.html` and is served statically. Pages redirects `/demos/<id>` to `/demos/<id>/`, and the trailing slash keeps the pages' relative `../_shared/` and `./vendor/` URLs correct. Cards link with the trailing slash and use a plain `<a>` (a full page load), not the router.
- `/demos/game-of-life` has no `index.html`, so it stays a React route.

So no `_redirects` or `_routes.json` is needed. `functions/` only claims `/api/*`.

## Publishing a demo

1. Merge the demo into `univrs/vudo` main. Its runner must pass and `last-run.json` must be committed.
2. Here, on a branch: `node scripts/sync-demos.mjs --commit <that sha>`. Review `git diff --stat`, then commit `public/demos/` and `demos.lock.json` (`publish(demos): univrs-vudo <sha7>`).
3. Open a PR. The `demos` workflow builds the site, runs `--check`, runs every synced runner (with `univrs/dol` main checked out as `UNIVRS_DOL_DIR` for the vendor-drift half), and smoke-tests `/`, `/demos` and every `/demos/<id>/` in headless Chromium. Cloudflare also posts a preview URL.
4. When CI is green, merge. Cloudflare Pages auto-deploys `main`.

Locally: `npm run build && npm run test:demos-smoke` (uses the shared Playwright in `~/repos/tools/playwright`; set `SMOKE_SHOTS=<dir>` for screenshots).

## Rolling back

Re-pin the previous commit (it is in `git log -p demos.lock.json`):

```bash
node scripts/sync-demos.mjs --commit <previous sha>
```

Open a PR and merge it. Reverting the bump commit with `git revert` works too, because the lock and the files move together.

## Automating the bump (not set up)

A workflow in `univrs/vudo` can open the bump PR here on every push to `main` that touches `demos/`. It needs a token that can push to this repo, which the default `GITHUB_TOKEN` cannot do. To set it up:

1. Create a fine-grained PAT (or a GitHub App installation token) scoped to `univrs/vudo.univrs.io` with **Contents: read and write** and **Pull requests: read and write**.
2. Store it in `univrs/vudo` as the secret `VUDO_SITE_BUMP_TOKEN`.
3. Add a workflow to `univrs/vudo`, for example `.github/workflows/publish-demos.yml`:

```yaml
name: publish-demos
on:
  push:
    branches: [main]
    paths: ['demos/**']
jobs:
  bump:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          repository: univrs/vudo.univrs.io
          token: ${{ secrets.VUDO_SITE_BUMP_TOKEN }}
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: node scripts/sync-demos.mjs --commit ${{ github.sha }}
      - env:
          GH_TOKEN: ${{ secrets.VUDO_SITE_BUMP_TOKEN }}
        run: |
          branch="publish/demos-${GITHUB_SHA::7}"
          git config user.name "univrs-bot"; git config user.email "bot@univrs.io"
          git switch -c "$branch"
          git add public/demos demos.lock.json
          git commit -m "publish(demos): univrs-vudo ${GITHUB_SHA::7}"
          git push origin "$branch"
          gh pr create --repo univrs/vudo.univrs.io --head "$branch" \
            --title "publish(demos): univrs-vudo ${GITHUB_SHA::7}" \
            --body "Bump demos pin to univrs/vudo@${GITHUB_SHA}."
```

The PR still goes through this repo's CI and a human merge. Nothing deploys until it is merged.
