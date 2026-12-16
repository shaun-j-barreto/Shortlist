import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { logEvent } from "@/lib/analyzer/log";
import { getRouteSession } from "@/lib/auth/route";
import {
  clearShareToken,
  setShareToken,
} from "@/lib/db/queries/analyses";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

async function authorize(
  request: Request,
): Promise<
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse }
> {
  let session: Awaited<ReturnType<typeof getRouteSession>>;

  try {
    session = await getRouteSession(request);
  } catch (error) {
    logEvent("auth_unavailable", { errorName: errorName(error) });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sign-in is temporarily unavailable." },
        { status: 503 },
      ),
    };
  }

  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sign in required." },
        { status: 401 },
      ),
    };
  }

  return { ok: true, userId: session.user.id };
}

/** Creates (or replaces) a share token for the report. */
export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const auth = await authorize(request);
  if (!auth.ok) return auth.response;

  const token = randomBytes(16).toString("base64url");

  try {
    const saved = await setShareToken(auth.userId, id, token);
    if (!saved) {
      return NextResponse.json({ error: "Report not found." }, { status: 404 });
    }
  } catch (error) {
    logEvent("share_create_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "The share link could not be created." },
      { status: 500 },
    );
  }

  logEvent("share_created", {});
  return NextResponse.json({ token, path: `/s/${token}` }, { status: 201 });
}

/** Revokes the token. A revoked link returns 404, not 410: nothing to confirm. */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const auth = await authorize(request);
  if (!auth.ok) return auth.response;

  try {
    const revoked = await clearShareToken(auth.userId, id);
    if (!revoked) {
      return NextResponse.json(
        { error: "No active share link for this report." },
        { status: 404 },
      );
    }
  } catch (error) {
    logEvent("share_revoke_failed", { errorName: errorName(error) });
    return NextResponse.json(
      { error: "The share link could not be revoked." },
      { status: 500 },
    );
  }

  logEvent("share_revoked", {});
  return new NextResponse(null, { status: 204 });
}
