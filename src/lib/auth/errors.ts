/**
 * The session lookup hit the database and the database did not answer. This is
 * infrastructure, not an authentication outcome: the visitor is not signed out,
 * we simply could not tell. Callers must not treat it as "no session".
 */
export class AuthUnavailableError extends Error {
  constructor() {
    super("Sign-in is temporarily unavailable. Please retry.");
    this.name = "AuthUnavailableError";
  }
}
