import type { SessionInfo } from "@tradefast/types";
import { ApiError } from "./http";

/**
 * Asks the database about the caller's sessions, as the caller. A token stays
 * signed until it expires, so the API checks on every request that its
 * session has not been signed out.
 */
export interface SessionStore {
  isActive(token: string): Promise<boolean>;
  list(token: string): Promise<SessionInfo[]>;
  /** False when the session is not one of the caller's. */
  revoke(token: string, sessionId: string): Promise<boolean>;
}

interface SessionRow {
  id: string;
  created_at: string;
  last_active_at: string;
  user_agent: string | null;
  ip: string | null;
  aal: string;
  is_current: boolean;
}

export function supabaseSessionStore(options: {
  url: string;
  publishableKey: string;
  fetch?: typeof fetch;
}): SessionStore {
  const doFetch = options.fetch ?? fetch;

  async function rpc<T>(name: string, token: string, body: unknown = {}): Promise<T> {
    let response: Response;
    try {
      response = await doFetch(`${options.url}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: {
          apikey: options.publishableKey,
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ApiError("upstream_unavailable");
    }
    if (response.status === 401) throw new ApiError("invalid_token");
    if (response.status === 403) throw new ApiError("session_revoked");
    if (!response.ok) throw new ApiError("upstream_unavailable");
    return (await response.json()) as T;
  }

  return {
    async isActive(token) {
      const rows = await rpc<{ active: boolean }[]>("session_status", token);
      return rows[0]?.active === true;
    },
    async list(token) {
      const rows = await rpc<SessionRow[]>("my_sessions", token);
      return rows.map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        lastActiveAt: r.last_active_at,
        userAgent: r.user_agent,
        ip: r.ip,
        aal: r.aal === "aal2" ? "aal2" : "aal1",
        current: r.is_current,
      }));
    },
    async revoke(token, sessionId) {
      return rpc<boolean>("revoke_session", token, { target_session: sessionId });
    },
  };
}
