# MazdooriApp — notes for contributors and AI sessions

Khyber Traders PWA: labour (mazdoori) calculator + rides/dispatch ledger for bike
and rickshaw riders. React 18 (Create React App) + Tailwind + Firebase Firestore,
hosted on GitHub Pages at https://tahirqadri88.github.io/MazdooriApp/
(rider app: `/MazdooriApp/rider/`, same bundle with `riderMode` set).

## Commands
```
npm ci                         # install exact versions from package-lock.json
npm start                      # dev server
npm run lint                   # ESLint (react-app). Errors fail CI; warnings don't
npm test -- --watchAll=false   # Jest: ledger maths + screen crash tests
npm run build                  # production build + build/rider/index.html
npm run smoke                  # open the built main + rider app in Chromium
```

## Deploying
- **Production deploys only from `main`**, via `.github/workflows/deploy.yml`
  (lint → tests → build → smoke test → deploy to the `gh-pages` branch).
  Pull requests run the same checks without deploying.
- Do **not** deploy from feature branches. `npm run deploy:emergency` pushes the
  local build straight to `gh-pages`; use it only if GitHub Actions is down.

## Code layout
- `src/App.jsx` — almost the whole app (large; split planned).
- `src/lib/ledger.js` — rider ledger maths (opening balance, period fare,
  T bills, payments, net). Shared by `RiderPayDash` and `AdminLedger`.
  Change it only with tests in `src/lib/ledger.test.js`.
- `src/ErrorBoundary.jsx` — shows a reload screen instead of a blank page.
- `src/screens.test.js` — renders rider/admin screens with fake data
  (Firebase mocked). Add a case when you touch those screens.

## Gotchas
- Some rider profiles have **no `roles` array** → always `r.roles?.includes(...)`.
- `riderAdvances.type`: `bill_paid` (T bill) **adds** to what is owed;
  `payment` / `advance` subtract.
- "Week" filter = rolling last 7 days incl. today; "Month" has no end date.
- Never put a model name in commits.

## Rollback (backup refs taken 2026-12-03, before CI went live)
| What | Commit |
|---|---|
| Live site (`gh-pages`) | `395bae26bb47e187ac67090818ac72427329ae5b` |
| `main` before merge | `5e09ef00fa124cafe768c2a959fa0c8aa6e98cc8` |
| `claude/analyze-app-r30HY` before changes | `d284823d54cb004665d01699172e97f9b4aa4cb4` |

**Put the old live site back** (fastest, no rebuild):
```
git fetch origin gh-pages
git push origin 395bae26bb47e187ac67090818ac72427329ae5b:refs/heads/gh-pages --force-with-lease=gh-pages
```
**Undo a bad change on main**: `git revert <commit>` on main and push — CI redeploys.
Firestore data is never changed by deploys; in-app backups are under Admin → Backups.
