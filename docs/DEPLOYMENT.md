# Deployment

Nothing has been deployed yet, and Neon, Cloudflare R2 and Razorpay have not been tried with real
credentials. Treat the provider steps below as the plan to verify on a staging environment.

## What must run

| Piece | Where |
| --- | --- |
| Web app (`npm start`) | Any Node or container host |
| Realtime (`npm run realtime`) | A host that keeps a process running. Not a short-lived serverless function |
| PostgreSQL | Neon or any PostgreSQL |
| File storage | Cloudflare R2. Without it, files go to local `./storage`, which needs a persistent disk |

Run **one instance** of each. Rate limits are counted in process memory.

Put the web app behind a proxy that overwrites `X-Forwarded-For`; rate limiting uses that header, and a
client can fake it if nothing replaces it.

## Environment

Start from `.env.example`. For production:

- `APP_ENV=production`. This turns off the demo page and payment simulation.
- `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SOCKET_URL`: the public `https` addresses. They are built into the
  browser bundle, so rebuild after changing them. An `https` app URL also switches on secure cookies.
- `DATABASE_URL` (pooled), `DATABASE_DIRECT_URL` (direct, for migrations), `DATABASE_SSL=true` for Neon.
- New secrets, different from development.
- `SOCKET_INTERNAL_URL`: where the app reaches the realtime service.
- R2: all five `R2_*` values. If any is missing, local storage is used.
- Razorpay: `RAZORPAY_KEY_ID`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

## Docker

One image serves both processes.

```bash
docker build -t smart-cafe \
  --build-arg NEXT_PUBLIC_APP_URL=https://cafe.example.com \
  --build-arg NEXT_PUBLIC_SOCKET_URL=https://live.example.com \
  --build-arg NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_test_xxx .

docker run --env-file prod.env smart-cafe npm run db:migrate
docker run --env-file prod.env -e CAFE_NAME=... -e OWNER_NAME=... -e OWNER_EMAIL=... -e OWNER_PASSWORD=... smart-cafe npm run setup
docker run -d --env-file prod.env -p 3000:3000 smart-cafe
docker run -d --env-file prod.env -p 4000:4000 smart-cafe npm run realtime
```

## Database

Back up before every migration. Apply changes with `npm run db:migrate` only. Never use `sequelize.sync`.
Do not run `npm run db:seed` against production; it refuses unless `SEED_ALLOW_PRODUCTION=true`.

## Razorpay

1. Start with test keys (`rzp_test_`).
2. Add a webhook to `https://<app>/api/v1/payments/webhook` with the same secret as
   `RAZORPAY_WEBHOOK_SECRET`, for the events `payment.captured`, `order.paid`, `payment.failed`,
   `refund.processed` and `refund.failed`.
3. On staging, make a payment, a failed payment, a refund, and a payment where you close the browser before
   it returns. Check each against the Razorpay dashboard before going live.

## After deploying

- `GET <realtime>/health` returns `ok`.
- Sign in, change the owner password, fill in Settings.
- Print QR codes only after the public URL is final: the codes contain it.
- Scan a code on a real phone and take one order through to payment and cleaning.
