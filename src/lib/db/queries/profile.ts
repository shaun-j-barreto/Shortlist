import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";

export type ProfileDefaults = {
  role: string;
  domain: string;
  experience: string;
};

/**
 * Reads the three form defaults from the signed-in user. Only user-provided
 * preference strings are selected; nothing from a resume is involved.
 */
export async function getProfileDefaults(
  userId: string,
): Promise<ProfileDefaults> {
  const rows = await getDb()
    .select({
      role: user.defaultRole,
      domain: user.defaultDomain,
      experience: user.defaultExperience,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);

  const row = rows[0];

  return {
    role: row?.role ?? "",
    domain: row?.domain ?? "",
    experience: row?.experience ?? "",
  };
}
