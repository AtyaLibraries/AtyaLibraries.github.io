# AtyaLibraries.github.io

The official landing page for **[Atya Libraries](https://github.com/AtyaLibraries)** — a growing
family of focused, modern **.NET 10** NuGet packages published under the reserved `Atya.*` prefix.

🔗 **Live site:** https://atyalibraries.github.io/

## Tech

- [Vite](https://vitejs.dev/) + [React 18](https://react.dev/) (plain JSX, no TypeScript build step)
- Plain CSS design system (dark/light themes, `.NET` purple `#512BD4` brand)
- Live NuGet version badges via [shields.io](https://shields.io) — the catalog never goes stale

## Local development

> Requires Node.js 20.19+ or 22.12+.

```bash
npm ci
npm test
npm run audit:security
npm run dev      # local dev server
npm run build    # production build into dist/
npm run preview  # preview the production build
```

## Deployment

`.github/workflows/deploy.yml` builds the site and publishes `dist/` to GitHub Pages via the official Pages
actions. It runs on every push to `main`, **every day at 05:17 UTC**, and on manual dispatch. No credentials beyond
the workflow's own token are involved.

## Where the catalog comes from

`npm run generate:data` rewrites `src/data.js` at build time (never edit it by hand):

1. It lists the packable projects of the `AtyaLibraries/Atya` monorepo (`packages/<Family>/<Name>/src/**`) and the
   non-archived `Atya.Templates.*` repositories marked `atya-managed`. Archived pre-monorepo repositories are ignored.
2. It asks nuget.org which versions exist. **A package appears only when a stable version is published**, with that
   version recorded, so the site never advertises a package that cannot be installed. Packages found but not
   published are logged and left out.
3. `src/data.overrides.json` supplies curated descriptions, categories and types; categories are derived from the data.

Because the site is rebuilt daily, a release shows up within a day. There is no refresh-on-release trigger: the
publisher deliberately has no credential to call this repository.

`npm test` covers the catalog logic (project parsing, version selection, the published-only rule) without network access.

## Adding a package to the catalog

Nothing to do: publish it to nuget.org from the monorepo and the next daily build lists it. To change its
description or category, add an entry under `packages` in `src/data.overrides.json`.
