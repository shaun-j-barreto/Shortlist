import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import * as schema from "@/lib/db/schema";

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!secret || !clientId || !clientSecret) {
    throw new Error(
      "Authentication is not configured. Set BETTER_AUTH_SECRET, GOOGLE_CLIENT_ID, and GOOGLE_CLIENT_SECRET.",
    );
  }

  return betterAuth({
    database: drizzleAdapter(getDb(), { provider: "pg", schema }),
    baseURL: process.env.BETTER_AUTH_URL,
    secret,
    socialProviders: {
      google: { clientId, clientSecret },
    },
    emailAndPassword: { enabled: false },
    user: {
      additionalFields: {
        defaultRole: { type: "string", required: false, defaultValue: "" },
        defaultDomain: { type: "string", required: false, defaultValue: "" },
        defaultExperience: {
          type: "string",
          required: false,
          defaultValue: "",
        },
      },
      deleteUser: { enabled: true },
    },
    // Applies Set-Cookie headers returned by server actions (delete account,
    // sign out) instead of dropping them.
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

/**
 * Lazily builds the Better Auth instance so importing this module never
 * requires secrets (keeps `next build` safe before the environment is set).
 */
export function getAuth(): Auth {
  if (!instance) instance = createAuth();
  return instance;
}
