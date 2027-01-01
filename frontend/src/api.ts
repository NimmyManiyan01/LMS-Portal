export function getApiBaseUrl(): string {
  const envUrl = import.meta.env.VITE_API_URL

  if (!envUrl || !envUrl.trim() || envUrl === "." || envUrl === "./") {
    if (
      typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1")
    ) {
      return "http://localhost:4000"
    }
    return "https://kgs-lms-backend-cafdhmc2gtdtfde4.centralindia-01.azurewebsites.net"
  }

  return envUrl.trim().replace(/\/$/, "")
}

export const API_BASE_URL = getApiBaseUrl()

function authTokenKey(isAdmin: boolean): string {
  return isAdmin ? "kgs_admin_token" : "kgs_student_token"
}

export function getAuthToken(isAdmin?: boolean): string | null {
  if (typeof isAdmin === "boolean") {
    return localStorage.getItem(authTokenKey(isAdmin))
  }
  return (
    localStorage.getItem("kgs_student_token") ||
    localStorage.getItem("kgs_admin_token")
  )
}

export function setAuthToken(token: string, isAdmin = false): void {
  localStorage.setItem(authTokenKey(isAdmin), token)
  localStorage.removeItem("kgs_token")
}

export function clearAuthToken(isAdmin?: boolean): void {
  if (typeof isAdmin === "boolean") {
    localStorage.removeItem(authTokenKey(isAdmin))
  } else {
    localStorage.removeItem("kgs_student_token")
    localStorage.removeItem("kgs_admin_token")
  }
  localStorage.removeItem("kgs_token")
}

export function getAuthHeaders(
  isAdmin?: boolean,
  url?: string,
): Record<string, string> {
  const isRouteAdmin = url
    ? /\/api\/(?:admin|auth\/admin)(?:\/|\?|$)/.test(
        url.replace(/^https?:\/\/[^/]+/, ""),
      )
    : false
  const effectiveIsAdmin =
    typeof isAdmin === "boolean" ? isAdmin : isRouteAdmin
  const token = getAuthToken(effectiveIsAdmin)

  return token ? { Authorization: `Bearer ${token}` } : {}
}

export function getCsrfHeaders(): Record<string, string> {
  const csrf = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("kgs_csrf="))
    ?.slice("kgs_csrf=".length)
  return csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {}
}

export async function authFetch(
  url: string,
  options: RequestInit = {},
  isAdmin?: boolean,
): Promise<Response> {
  const authHeaders = getAuthHeaders(isAdmin, url)

  const headers = {
    ...authHeaders,
    ...getCsrfHeaders(),
    ...(options.headers || {}),
  }

  return fetch(url, {
    ...options,

    headers,
    credentials: "include",
  })
}

