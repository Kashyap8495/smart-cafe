# Smart Café

Table-QR ordering and café management: guest ordering, kitchen display, staff app, billing, payments,
inventory, expenses, staff and reports. Next.js (App Router), PostgreSQL via Sequelize, and a separate
Socket.IO service for live updates.

## Requirements

- Node.js 22 or newer
- Docker (for the local PostgreSQL), or your own PostgreSQL

## Local setup

```bash
npm install
cp .env.example .env          # then fill in the values below
npm run db:up                 # PostgreSQL on localhost:5440
npm run db:migrate
npm run db:seed               # demo cafe "The Daily Brew Café"
```

In `.env`, set:

| Variable | Value |
| --- | --- |
| `JWT_SECRET`, `JWT_REFRESH_SECRET`, `SESSION_SECRET` | three different random strings, 32+ characters |
| `SOCKET_INTERNAL_SECRET` | a random string, 16+ characters |
| `SEED_PASSWORD` | password for the demo accounts, 8+ characters |

Generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

## Run

Two terminals:

```bash
npm run dev          # web app on http://localhost:3100
npm run realtime     # live updates on :4000
```

Ports come from `PORT` and `SOCKET_PORT` in `.env`. If you change them, change `NEXT_PUBLIC_APP_URL`,
`NEXT_PUBLIC_SOCKET_URL` and `SOCKET_INTERNAL_URL` to match. Without the realtime service the screens
still work and refresh by polling.

Production build:

```bash
npm run build
npm start
npm run realtime
```

`npm start` runs the app in production mode, but `APP_ENV` in `.env` still decides whether demo features are on.

## Demo access

Open `http://localhost:3100/demo` for links to the guest menu and the internal logins (hidden when
`APP_ENV=production`). All accounts use your `SEED_PASSWORD`.

| Email | Role | Lands on |
| --- | --- | --- |
| owner@dailybrew.example | Owner | `/admin` |
| manager@dailybrew.example | Manager | `/admin` |
| kitchen@dailybrew.example | Kitchen | `/kitchen` |
| staff@dailybrew.example, staff2@dailybrew.example | Waiter and cashier | `/staff` |

To try the full flow on a phone, the phone must be able to reach your computer: set the three URL
variables above to your computer's LAN address, rebuild or restart, and download a table QR from
**Admin → Tables**.

## Starting a real café (no demo data)

On an empty, migrated database:

```bash
CAFE_NAME="My Cafe" OWNER_NAME="Name" OWNER_EMAIL="you@example.com" OWNER_PASSWORD="..." npm run setup
```

The password needs 12+ characters with letters and numbers. In PowerShell, set the four values with
`$env:CAFE_NAME = "My Cafe"` and so on, then run `npm run setup`. Then fill in **Settings** (address, GSTIN,
tax, invoice prefix), and add kitchen sections, categories, menu items, tables and staff.

## Tests

```bash
npm run test:unit
npm run test:integration      # needs PostgreSQL running and a fresh `npm run build`
npx playwright install chromium   # once
npm run test:e2e              # needs a fresh `npm run build`
npm run typecheck
npm run lint
```

Integration and browser tests create and use a separate `smartcafe_test` database, refuse non-local
databases (set `TEST_DATABASE_URL` to use one other than the Docker database), and need ports 3101, 4000 (browser tests) and 4001 (integration) free, so stop `npm run realtime`
first. On Windows, run them from a path with an uppercase drive letter (`C:\...`), otherwise Vitest loads
twice and fails.

## Documentation

- [Architecture, database relationships, state machines, design system](docs/ARCHITECTURE.md)
- [API reference](docs/API.md) (`npm run docs:api` regenerates it)
- [Deployment](docs/DEPLOYMENT.md)
- [Implementation checklist](docs/CHECKLIST.md)
- [Testing report and open blockers](docs/TESTING_REPORT.md)
