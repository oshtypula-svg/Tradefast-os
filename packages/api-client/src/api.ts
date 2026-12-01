import type { ApiErrorCode, CurrentCompany, Me } from "@tradefast/types";
import { API_ERROR_CODES } from "@tradefast/types";

/** An error from the TradeFast API, or from failing to reach it. */
export class ApiClientError extends Error {
  constructor(
    readonly code: ApiErrorCode | "network_error",
    readonly status: number,
    readonly requestId: string | null = null,
  ) {
    super(code);
    this.name = "ApiClientError";
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns a fresh access token, or null when signed out. */
  getAccessToken: () => Promise<string | null>;
  /** Called when the API says the session is no longer valid. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
}

export interface ApiClient {
  me(): Promise<Me>;
  company(companyId: string): Promise<CurrentCompany>;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const base = options.baseUrl.replace(/\/$/, "");

  async function request<T>(path: string, companyId?: string): Promise<T> {
    const token = await options.getAccessToken();
    if (!token) {
      options.onUnauthorized?.();
      throw new ApiClientError("unauthenticated", 401);
    }
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
      accept: "application/json",
    };
    if (companyId) headers["x-company-id"] = companyId;

    let response: Response;
    try {
      response = await doFetch(`${base}${path}`, { headers });
    } catch {
      throw new ApiClientError("network_error", 0);
    }
    const requestId = response.headers.get("x-request-id");
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      const code = (API_ERROR_CODES as readonly string[]).includes(body?.error ?? "")
        ? (body?.error as ApiErrorCode)
        : "internal_error";
      if (response.status === 401) options.onUnauthorized?.();
      throw new ApiClientError(code, response.status, requestId);
    }
    return (await response.json()) as T;
  }

  return {
    me: () => request<Me>("/v1/me"),
    company: (companyId) => request<CurrentCompany>("/v1/company", companyId),
  };
}
