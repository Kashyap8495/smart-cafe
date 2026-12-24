import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.string().default('development'),
  APP_ENV: z.enum(['development', 'demo', 'production']).optional(),
  NEXT_PUBLIC_APP_URL: z.url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_SSL: bool,
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  SOCKET_INTERNAL_URL: z.string().default('http://127.0.0.1:4000'),
  SOCKET_INTERNAL_SECRET: z.string().min(16),
  NEXT_PUBLIC_SOCKET_URL: z.string().default('http://localhost:4000'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_URL: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),
  DEMO_MODE: bool,
  PAYMENT_SIMULATION_ENABLED: bool,
});

export type Env = ReturnType<typeof load>;

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n  ');
    throw new Error(`Invalid environment configuration:\n  ${problems}`);
  }
  const e = parsed.data;
  // Fail safe: an unset APP_ENV on a production build is treated as real production.
  const appEnv = e.APP_ENV ?? (e.NODE_ENV === 'production' ? 'production' : 'development');
  const isProduction = appEnv === 'production';
  return {
    ...e,
    APP_ENV: appEnv,
    isProduction,
    demoEnabled: !isProduction && e.DEMO_MODE,
    simulationEnabled: !isProduction && e.PAYMENT_SIMULATION_ENABLED,
    razorpayConfigured: Boolean(e.RAZORPAY_KEY_ID && e.RAZORPAY_KEY_SECRET),
    r2Configured: Boolean(
      e.R2_ACCOUNT_ID && e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY && e.R2_BUCKET_NAME && e.R2_PUBLIC_URL,
    ),
    secureCookies: e.NEXT_PUBLIC_APP_URL.startsWith('https://'),
  };
}

let cached: Env | undefined;
export const env = (): Env => (cached ??= load());
