import { NextResponse } from "next/server";
import { logEvent } from "@/lib/analyzer/log";
import { getRouteSession } from "@/lib/auth/route";
import { getProfileDefaults } from "@/lib/db/queries/profile";
import { getQuotaSnapshot } from "@/lib/db/queries/usage";

export const runtime = "nodejs";

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

export async function GET(request: Request): Promise<Response> {
  let session: Awaited<ReturnType<typeof getRouteSession>>;

  try {
    session = await getRouteSession(request);
  } catch (error) {
    logEvent("auth_unavailable", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "Sign-in is temporarily unavailable." },
      { status: 503 },
    );
  }

  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  try {
    const [snapshot, defaults] = await Promise.all([
      getQuotaSnapshot(session.user.id),
      getProfileDefaults(session.user.id),
    ]);
    return NextResponse.json({ ...snapshot, defaults });
  } catch (error) {
    logEvent("usage_read_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "Usage could not be loaded." },
      { status: 500 },
    );
  }
}
