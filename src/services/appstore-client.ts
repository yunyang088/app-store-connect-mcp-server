import axios, { AxiosInstance } from 'axios';
import { AuthService } from './auth.js';
import { AppStoreConnectConfig } from '../types/index.js';

// client 的 baseURL 是 /v1；v2 资源（inAppPurchases、appAvailabilities 等）用绝对地址，axios 遇到绝对地址会忽略 baseURL
export const API_V2_BASE = 'https://api.appstoreconnect.apple.com/v2';

const API_ORIGIN = 'https://api.appstoreconnect.apple.com';
const REQUEST_TIMEOUT_MS = 30_000;

function encodePathname(pathname: string): string {
  return pathname.split('/').map((segment) => {
    let decoded = segment;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      // Malformed percent-encoding: keep the raw segment; encoding below
      // percent-encodes the stray '%' so the server sees a literal.
    }
    if (decoded === '.' || decoded === '..') {
      throw new Error('Invalid API URL path segment');
    }
    return encodeURIComponent(decoded);
  }).join('/');
}

/**
 * This client attaches the App Store Connect bearer token to every
 * request, so it must never follow a caller-supplied URL off-origin and
 * must not let an ID containing '/' or '..' change the request path.
 * Absolute URLs are pinned to the App Store Connect origin; relative
 * URLs keep their form (axios joins them onto the /v1 baseURL) with each
 * path segment percent-encoded. Query strings pass through untouched.
 */
export function sanitizeApiUrl(url: string): string {
  if (!url) throw new Error('API URL is required');
  if (/^(https?:)?\/\//i.test(url)) {
    let parsed: URL;
    try {
      parsed = new URL(url, API_ORIGIN);
    } catch {
      throw new Error('Invalid API URL');
    }
    if (parsed.origin !== API_ORIGIN) {
      throw new Error('Unexpected API URL origin');
    }
    parsed.pathname = encodePathname(parsed.pathname);
    return parsed.href;
  }
  const queryIndex = url.indexOf('?');
  const pathname = queryIndex === -1 ? url : url.slice(0, queryIndex);
  const suffix = queryIndex === -1 ? '' : url.slice(queryIndex);
  return encodePathname(pathname) + suffix;
}

export class AppStoreConnectClient {
  private axiosInstance: AxiosInstance;
  private authService: AuthService;

  constructor(config: AppStoreConnectConfig) {
    this.authService = new AuthService(config);
    // Config is validated lazily on the first request (see AuthService):
    // constructing the server must not crash before it can list tools or
    // reject invalid arguments when credentials are absent.
    
    this.axiosInstance = axios.create({
      baseURL: 'https://api.appstoreconnect.apple.com/v1',
      timeout: REQUEST_TIMEOUT_MS,
    });
  }

  async request<T = any>(method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH', url: string, data?: any, params?: Record<string, any>): Promise<T> {
    const sanitizedUrl = sanitizeApiUrl(url);
    const token = await this.authService.generateToken();
    
    const response = await this.axiosInstance.request<T>({
      method,
      url: sanitizedUrl,
      data,
      params,
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    return response.data;
  }

  async get<T = any>(url: string, params?: Record<string, any>): Promise<T> {
    return this.request<T>('GET', url, undefined, params);
  }

  async post<T = any>(url: string, data: any): Promise<T> {
    return this.request<T>('POST', url, data);
  }

  async put<T = any>(url: string, data: any): Promise<T> {
    return this.request<T>('PUT', url, data);
  }

  async delete<T = any>(url: string, data?: any): Promise<T> {
    return this.request<T>('DELETE', url, data);
  }

  async patch<T = any>(url: string, data: any): Promise<T> {
    return this.request<T>('PATCH', url, data);
  }

}
