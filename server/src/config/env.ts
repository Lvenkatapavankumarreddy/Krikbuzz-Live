import 'dotenv/config';

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  PORT: Number.parseInt(process.env.PORT ?? '4000', 10),
  DATABASE_URL: process.env.DATABASE_URL ?? '',
  JWT_SECRET: process.env.JWT_SECRET ?? 'dev-only-change-me-in-production-krikbuzz-live',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? '7d',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
  GEMINI_MODEL: process.env.GEMINI_MODEL ?? 'gemini-3.5-flash-lite',
  CLIENT_URL: process.env.CLIENT_URL ?? 'http://localhost:5173',
  SIMULATOR_INTERVAL_MS: Math.max(500, Number.parseInt(process.env.SIMULATOR_INTERVAL_MS ?? '3000', 10)),
  SIMULATOR_AUTO_START: (process.env.SIMULATOR_AUTO_START ?? 'true').toLowerCase() !== 'false',
  DEMO_MATCH_ID: process.env.DEMO_MATCH_ID ?? 'demo',
  REDIS_URL: process.env.REDIS_URL ?? '',
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL ?? 'admin@krikbuzz.live').toLowerCase().trim(),
  ADMIN_NAME: process.env.ADMIN_NAME ?? 'Krikbuzz Admin',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ?? 'ChangeMeAdmin123!',
};

export function validateProdEnv(): void {
  if (env.NODE_ENV === 'production') {
    if (!env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required in production.');
    }
    if (!process.env.JWT_SECRET || env.JWT_SECRET.length < 16) {
      throw new Error('A strong JWT_SECRET (>= 16 chars) is required in production.');
    }
  }
}
