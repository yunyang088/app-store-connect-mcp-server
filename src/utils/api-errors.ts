import type { ApiErrorResponse } from '../types/index.js';

export function formatApiErrorResponse(response: unknown, fallback: string): string {
  const errors = (response as Partial<ApiErrorResponse> | undefined)?.errors;
  if (!Array.isArray(errors) || errors.length === 0) return fallback;

  const messages = errors.map((error) => {
    const code = typeof error.code === 'string' ? error.code : undefined;
    const detail = typeof error.detail === 'string' ? error.detail : undefined;
    const pointer = typeof error.source?.pointer === 'string' ? error.source.pointer : undefined;
    const parameter = typeof error.source?.parameter === 'string' ? error.source.parameter : undefined;
    const message = [code, detail].filter(Boolean).join(': ') || error.title || 'Unknown API error';
    const location = pointer ? `pointer ${pointer}` : parameter ? `parameter ${parameter}` : undefined;
    return location ? `${message} (${location})` : message;
  });

  return messages.join('; ');
}
