"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import {
  deleteAllAnalyses,
  deleteAnalysis,
} from "@/lib/db/queries/analyses";

function readField(formData: FormData, key: string, maxLength: number): string {
  return String(formData.get(key) ?? "")
    .trim()
    .slice(0, maxLength);
}

export async function updateProfile(formData: FormData): Promise<void> {
  const session = await requireSession("/account");

  const name = readField(formData, "name", 120);
  const defaultRole = readField(formData, "defaultRole", 200);
  const defaultDomain = readField(formData, "defaultDomain", 200);
  const defaultExperience = readField(formData, "defaultExperience", 120);

  await getDb()
    .update(user)
    .set({
      name: name || session.user.name,
      defaultRole,
      defaultDomain,
      defaultExperience,
      updatedAt: new Date(),
    })
    .where(eq(user.id, session.user.id));

  redirect("/account?saved=1");
}

export async function deleteReportAction(formData: FormData): Promise<void> {
  const session = await requireSession("/account");
  const reportId = String(formData.get("reportId") ?? "");

  if (reportId.length > 0) {
    await deleteAnalysis(session.user.id, reportId);
  }

  redirect("/account?deleted=1");
}

export async function deleteAllReportsAction(): Promise<void> {
  const session = await requireSession("/account");
  await deleteAllAnalyses(session.user.id);
  redirect("/account?deleted=all");
}
