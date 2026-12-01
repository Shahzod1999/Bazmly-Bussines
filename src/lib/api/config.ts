import { tr } from "@/lib/i18n";
import { ApiErrorResponse, TokenPair } from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL !== undefined
    ? process.env.NEXT_PUBLIC_API_BASE_URL
    : typeof window !== "undefined"
    ? ""
    : "https://bazmly-backend-production.up.railway.app";

export class BazmlyApiError extends Error {
  public code: string;
  public status: number;
  public details?: Record<string, any> | null;
  public requestId?: string;

  constructor(status: number, data: any) {
    let msg = data?.message;
    if (!msg && Array.isArray(data?.detail)) {
      msg = data.detail.map((d: any) => d.msg || `${d.loc?.join(".")}: ${d.msg}`).join(", ");
    } else if (!msg && typeof data?.detail === "string") {
      msg = data.detail;
    }
    super(msg || tr("So'rov bajarilmadi ({0})", status));
    this.name = "BazmlyApiError";
    this.status = status;
    this.code = data?.code || "unknown_error";
    this.details = data?.details || (Array.isArray(data?.detail) ? { errors: data.detail } : null);
    this.requestId = data?.request_id;
  }
}

// Token storage helpers
export const TOKEN_STORAGE_KEY = "bazmly_access_token";
export const REFRESH_TOKEN_STORAGE_KEY = "bazmly_refresh_token";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
}

export function setTokens(tokens: { access_token: string; refresh_token: string }) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_STORAGE_KEY, tokens.access_token);
  localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, tokens.refresh_token);
  document.cookie = `access_token=${tokens.access_token}; path=/; max-age=2592000; SameSite=Lax`;
}

export function clearTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  document.cookie = "access_token=; path=/; max-age=0";
}

let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function onTokenRefreshed(newToken: string) {
  refreshSubscribers.forEach((cb) => cb(newToken));
  refreshSubscribers = [];
}

function addRefreshSubscriber(cb: (token: string) => void) {
  refreshSubscribers.push(cb);
}

async function tryRefreshToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearTokens();
    return null;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!res.ok) {
      clearTokens();
      return null;
    }

    const data: TokenPair = await res.json();
    setTokens({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    return data.access_token;
  } catch {
    clearTokens();
    return null;
  }
}

export interface FetchOptions extends RequestInit {
  params?: Record<string, any>;
  skipAuth?: boolean;
}

export async function apiFetch<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { params, skipAuth, headers: customHeaders, ...restOptions } = options;

  let url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += (url.includes("?") ? "&" : "?") + queryString;
    }
  }

  const token = !skipAuth ? getAccessToken() : null;

  const headers = new Headers(customHeaders || {});
  if (!headers.has("Content-Type") && !(restOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response = await fetch(url, {
    ...restOptions,
    headers,
  });

  // Handle 401 token refresh
  if (response.status === 401 && !skipAuth) {
    if (getRefreshToken()) {
      if (!isRefreshing) {
        isRefreshing = true;
        const newToken = await tryRefreshToken();
        isRefreshing = false;

        if (newToken) {
          onTokenRefreshed(newToken);
          headers.set("Authorization", `Bearer ${newToken}`);
          response = await fetch(url, { ...restOptions, headers });
        } else {
          clearTokens();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("auth:logout"));
          }
        }
      } else {
        // Wait for existing refresh to complete
        const retryPromise = new Promise<Response>((resolve) => {
          addRefreshSubscriber(async (newToken) => {
            headers.set("Authorization", `Bearer ${newToken}`);
            const retryRes = await fetch(url, { ...restOptions, headers });
            resolve(retryRes);
          });
        });
        response = await retryPromise;
      }
    } else {
      clearTokens();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("auth:logout"));
      }
    }
  }

  if (!response.ok) {
    let errorData: Partial<ApiErrorResponse> = {};
    try {
      errorData = await response.json();
    } catch {
      errorData = {
        code: "http_error",
        message: tr("HTTP xatosi: {0} {1}", response.status, response.statusText),
      };
    }
    throw new BazmlyApiError(response.status, errorData);
  }

  // 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  return (await response.json()) as T;
}

export function isApiError(err: unknown): err is BazmlyApiError {
  return err instanceof BazmlyApiError;
}
