/** The session cookie. The __Host- prefix requires Secure, Path=/, and no Domain (instructions.md 11.3). */
export const SESSION_COOKIE = "__Host-sid";

/** The lifetime of the cookie, in seconds: the 12-hour limit of the session. */
const COOKIE_MAX_AGE_SECONDS = 12 * 60 * 60;

/** A session id of 256 bits in base64url is 43 characters. */
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isWellFormedSessionId(value: string): boolean {
  return SESSION_ID_PATTERN.test(value);
}

/**
 * The value of the session cookie in a Cookie header, or null when there is none. The value is
 * not trusted: the caller checks its format and then the database.
 */
export function sessionIdFromCookieHeader(header: string | undefined): string | null {
  if (header === undefined) {
    return null;
  }
  const prefix = `${SESSION_COOKIE}=`;
  for (const pair of header.split(";")) {
    const trimmed = pair.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length);
    }
  }
  return null;
}

/** The Set-Cookie header that issues a session. */
export function sessionSetCookie(sessionId: string): string {
  return `${SESSION_COOKIE}=${sessionId}; Max-Age=${COOKIE_MAX_AGE_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

/** The Set-Cookie header that ends a session: the cookie is cleared at once (instructions.md 11.3). */
export function sessionClearCookie(): string {
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
