export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  /** Admin login (set with `wrangler secret put`) */
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD: string;
  /** Long random string used to sign admin session tokens */
  JWT_SECRET: string;
}

export type AppEnv = { Bindings: Env; Variables: { admin: string } };
