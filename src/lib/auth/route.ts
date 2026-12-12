import { getAuth } from "./server";

/** Session lookup for route handlers (uses the request's own headers). */
export async function getRouteSession(request: Request) {
  return getAuth().api.getSession({ headers: request.headers });
}
