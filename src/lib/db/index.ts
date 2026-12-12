import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

export type Database = NeonHttpDatabase<typeof schema>;

let client: Database | null = null;

/**
 * Lazily creates the Drizzle client so importing this module never requires
 * `DATABASE_URL` (keeps `next build` and static analysis safe).
 */
export function getDb(): Database {
  if (client) return client;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not configured. Add your Neon connection string to the environment.",
    );
  }

  client = drizzle(neon(url), { schema });
  return client;
}
