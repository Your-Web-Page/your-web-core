/** Small JSON fetch helper used by the live provider adapters. */
import { SocialProviderError } from './types.js';

/** Fetch a URL with a timeout, returning parsed JSON or a classified error. */
export async function fetchJson(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<{ status: number; body: any; headers: Headers }> {
  const timeoutMs = init.timeoutMs ?? 20_000;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The provider did not respond.';
    throw new SocialProviderError(`Network error: ${message}`, {
      retryable: true,
      unknownOutcome: true,
    });
  }

  const text = await response.text().catch(() => '');
  let body: any = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    const detail =
      (body && typeof body === 'object' && (body.error?.message || body.error_description || body.message)) ||
      (typeof body === 'string' ? body.slice(0, 300) : '') ||
      response.statusText;
    throw new SocialProviderError(`Provider returned ${response.status}: ${detail}`, {
      retryable: response.status >= 500 || response.status === 429,
      // A 5xx after a write may have succeeded; do not blindly retry it.
      unknownOutcome: response.status >= 500,
      needsReconnect: response.status === 401 || response.status === 403,
      status: response.status,
    });
  }

  return { status: response.status, body, headers: response.headers };
}

/** POST JSON. */
export function postJson(
  url: string,
  body: unknown,
  init: RequestInit & { timeoutMs?: number } = {},
) {
  return fetchJson(url, {
    ...init,
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/** Fetch a binary resource with a timeout and a size cap. */
export async function fetchBytes(
  url: string,
  maxBytes = 12 * 1024 * 1024,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(30_000),
      redirect: 'follow',
    });
  } catch (error) {
    throw new SocialProviderError(
      `Could not fetch the image: ${error instanceof Error ? error.message : 'unknown error'}`,
      { retryable: true },
    );
  }
  if (!response.ok) {
    throw new SocialProviderError(`Image returned ${response.status}.`, {
      retryable: response.status >= 500,
      status: response.status,
    });
  }
  const length = Number(response.headers.get('content-length') ?? 0);
  if (length > maxBytes) {
    throw new SocialProviderError('The image is too large for a social upload.');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxBytes) {
    throw new SocialProviderError('The image is too large for a social upload.');
  }
  return {
    bytes,
    contentType: response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream',
  };
}
