# Implementation checklist

`[x]` built and run by an automated test or a recorded check. `[~]` built, but not tested on its own, or
simpler than the specification. `[ ]` not done. See the [testing report](TESTING_REPORT.md) for evidence.

## Foundation
- [x] Migrations, models, repeatable seed, environment validation
- [x] Staff sign-in, roles, server-side permissions, account lockout
- [x] First-run setup without demo data
- [x] Docker image (built and smoke tested locally)
- [ ] Deployment

## Guest
- [x] Table QR session, menu, ordering, several orders per session, duplicate-submit protection
- [x] Cash request, bill, invoice link and PDF, feedback
- [~] Gallery, "What's Inside", allergens, variants, add-ons, search and filters
- [~] Service requests, optional Google review link, WhatsApp share
- [~] Online payment (simulation and signed webhook tested; real Razorpay never tried)

## Kitchen and staff
- [x] Accept to served flow, stock reservation and deduction, live events
- [x] Cash confirmation, cleaning, table release
- [~] Kitchen sections, sound, delayed-order highlight, manual orders, staff table assignment

## Admin
- [x] Screens load without errors; menu item creation
- [x] Table QR download and regeneration, transfer, merge
- [x] Discounts, split payment, refund
- [x] Purchases, wastage, out-of-stock blocking, expense cancellation, staff accounts
- [~] Dashboard analytics, 22 reports with CSV, Excel and PDF export (all responded; figures not audited)
- [~] Categories with drag-and-drop, subcategories and time windows; offers and coupons; settings; activity log
- [~] Table layout (grid, not a positional floor plan)
- [~] Image ordering (arrow buttons, not drag-and-drop)

## Quality
- [x] Type check, lint, unit, integration and browser tests
- [~] PWA manifest and service worker (install and offline not tried)
- [~] Light and dark themes, reduced motion, mobile layouts (spot checks only)
- [~] Forms: React Hook Form is used in the guest cart only; admin forms use a shared form component with
  server-side Zod validation
- [ ] Content Security Policy
- [ ] Password reset by email (the owner resets staff passwords; there is no self-service reset)
