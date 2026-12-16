import { NextResponse } from "next/server";
import { logEvent } from "@/lib/analyzer/log";
import { getRouteSession } from "@/lib/auth/route";
import { getAnalysisForUser } from "@/lib/db/queries/analyses";
import { buildReportMarkdown, exportFileName } from "@/lib/export-markdown";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

/**
 * Downloads the fix list as Markdown. Scoped by `userId`, so another account's
 * report id is indistinguishable from a missing one.
 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "md";

  if (format !== "md") {
    return NextResponse.json(
      { error: "Unsupported export format. Use format=md." },
      { status: 400 },
    );
  }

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
    const report = await getAnalysisForUser(session.user.id, id);
    if (!report) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }

    const markdown = buildReportMarkdown(report);

    logEvent("report_exported", { format });

    return new NextResponse(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFileName(report)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    logEvent("report_export_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "The report could not be exported." },
      { status: 500 },
    );
  }
}
