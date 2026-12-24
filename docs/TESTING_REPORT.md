# Testing report

Run on 14 December 2026, Windows 11, Node 24, PostgreSQL 17 in Docker.

## Results

| Check | Result |
| --- | --- |
| `tsc --noEmit` | No errors |
| `eslint .` | No errors |
| `next build` | Succeeds |
| Unit tests | 29 passed |
| Integration tests (real database, built app and realtime service) | 29 passed |
| Browser tests (Playwright, Chromium desktop) | 4 passed |
| Migrations and `npm run setup` on an empty database | Sign-in works; a second setup is refused |
| Docker image | Builds; web and realtime containers start, sign-in works, demo page hidden in production mode |

Earlier manual checks: all 22 reports responded in JSON, CSV, Excel and PDF, and screenshots of the dashboard,
kitchen, staff screen, guest menu and item sheet showed no console errors.

## What the automated tests cover

- **Money and rules:** prices, variants, add-ons, discounts, offers, GST, rounding, unit conversion, status
  transitions, permissions, payment signatures.
- **Guest and session:** invalid QR, two phones ordering at once, double submission, server-side pricing,
  session closing.
- **Operations:** stock reserve, deduct and release; consolidated bill; cash confirmation race; invoice links;
  cleaning before release; simulated payments kept out of revenue; signed and forged webhooks; split payment
  and refund; transfer and merge; purchases and wastage; staff deactivation; cross-site and wrong-role requests.
- **Browser:** one full order from QR scan to feedback, every owner screen loading, creating a menu item.

## Not tested

- Real Razorpay, Cloudflare R2 and Neon
- Phones, tablets, Safari and Firefox; no automated mobile-layout test
- Reconnection after losing the network
- PWA install and offline behaviour; kitchen notification sound
- Accessibility audit, load testing, security review or penetration test
- Correctness of dashboard and report figures against hand-calculated totals

## Dependency audit

`npm audit --omit=dev` reports 13 advisories: 11 moderate, 2 high.

- The high ones come through `exceljs` → `unzipper` (zip path traversal). The app only writes Excel files and
  never opens uploaded archives, so that path is not used.
- The others are in `glob`, `minimatch`, `js-beautify` (through `sequelize-cli`, a migration tool) and `uuid`
  (through `sequelize` and `exceljs`).
- The offered fixes downgrade `exceljs` and `sequelize-cli` in breaking ways, so none were applied.

## Blockers before a real café uses it

1. Razorpay account and keys, then a staging test of payment, failure, refund and webhook. Until then, take
   cash, or turn online payment off in Settings.
2. Hosting for the app, the realtime service and PostgreSQL; a domain with HTTPS.
3. R2 bucket, or a persistent disk with backups.
4. The café's real details, GSTIN, tax rates and invoice format, checked by their accountant.
5. Real product photos: the images in the demo are illustrations.
6. Database backups and error monitoring.
7. A trial on the actual phones, kitchen screen and Wi-Fi.
8. A security review and a Content Security Policy.
