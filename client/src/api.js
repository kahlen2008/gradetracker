// Every request to the Express API goes through here.
// VITE_API_URL is set at build time: the Render URL for GitHub Pages, localhost while developing.
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/+$/, '');

// The free Render server sleeps when idle and can take up to a minute to wake up,
// so requests wait up to 75 seconds before giving up.
const TIMEOUT_MS = 75_000;

export class ApiError extends Error {
  constructor(status, body) {
    const messages = body?.errors || (body?.error ? [body.error] : [`Request failed (${status})`]);
    super(messages.join('; '));
    this.status = status;
    this.messages = messages;
  }
}

export async function api(method, path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, { error: `Could not reach the server at ${API_URL}` });
  } finally {
    clearTimeout(timer);
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}
