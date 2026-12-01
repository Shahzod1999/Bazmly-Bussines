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

/** Bir vaqtda bitta yangilash: parallel so'rovlar shu natijani kutadi */
let refreshing: Promise<RefreshResult> | null = null;

/** token — yangilandi; "rejected" — server rad etdi (qayta kirish kerak); "offline" — aloqa yoki server xatosi (sessiya saqlanadi) */
type RefreshResult = { token: string } | "rejected" | "offline";

async function requestRefresh(): Promise<RefreshResult> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return "rejected";
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (res.status === 429 || res.status >= 500) return "offline";
    if (!res.ok) return "rejected";
    const data: TokenPair = await res.json();
    setTokens({ access_token: data.access_token, refresh_token: data.refresh_token });
    return { token: data.access_token };
  } catch {
    return "offline";
  }
}

function refreshTokens(): Promise<RefreshResult> {
  refreshing ??= requestRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Aloqa xatosi: status 0 (brauzerning "Failed to fetch" matni o'rniga tushunarli xabar) */
const offlineError = () => new BazmlyApiError(0, { code: "network_error", message: tr("Internet aloqasini tekshiring.") });

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw offlineError();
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

  let response = await send(url, { ...restOptions, headers });

  // Token eskirgan: bir marta yangilab, so'rov qaytariladi
  if (response.status === 401 && !skipAuth) {
    // Boshqa so'rov tokenni allaqachon yangilagan bo'lsa — yangisi bilan qaytariladi
    const latest = getAccessToken();
    const result: RefreshResult = latest && latest !== token ? { token: latest } : await refreshTokens();
    if (result === "offline") throw offlineError();
    if (result === "rejected") {
      clearTokens();
      if (typeof window !== "undefined") window.dispatchEvent(new Event("auth:logout"));
    } else {
      headers.set("Authorization", `Bearer ${result.token}`);
      response = await send(url, { ...restOptions, headers });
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
