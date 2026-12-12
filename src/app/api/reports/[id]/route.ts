import { NextResponse } from "next/server";
import { logEvent } from "@/lib/analyzer/log";
import { getRouteSession } from "@/lib/auth/route";
import { deleteAnalysis } from "@/lib/db/queries/analyses";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;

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
    const deleted = await deleteAnalysis(session.user.id, id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Report not found." },
        { status: 404 },
      );
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    logEvent("report_delete_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "The report could not be deleted." },
      { status: 500 },
    );
  }
}
