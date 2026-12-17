export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: { code?: string; message?: string; details?: unknown } }
    | null;

  if (!res.ok || !payload || !payload.ok) {
    const msg =
      payload && !payload.ok && payload.error?.message
        ? payload.error.message
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return payload.data;
}
