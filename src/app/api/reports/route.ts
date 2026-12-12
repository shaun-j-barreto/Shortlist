import { NextResponse } from "next/server";
import { logEvent } from "@/lib/analyzer/log";
import { getRouteSession } from "@/lib/auth/route";
import { deleteAllAnalyses } from "@/lib/db/queries/analyses";

export const runtime = "nodejs";

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

export async function DELETE(request: Request): Promise<Response> {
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
    await deleteAllAnalyses(session.user.id);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    logEvent("reports_clear_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "Reports could not be deleted." },
      { status: 500 },
    );
  }
}
