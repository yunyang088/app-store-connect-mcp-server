import type { AppStoreConnectClient } from '../services/index.js';

// 顺着 links.next 把分页取完（next 是绝对地址，已带上原来的查询参数）
export async function fetchAllPages<T extends { data: any[]; included?: any[]; links?: { next?: string } }>(
  client: AppStoreConnectClient,
  url: string,
  params?: Record<string, any>,
  maxPages = 20
): Promise<T> {
  const first = await client.get<T>(url, params);
  if (!Array.isArray(first.data)) throw new Error('Unexpected API response: missing data array');
  let next = parseNextUrl(first.links?.next);
  for (let page = 1; next && page < maxPages; page++) {
    const res = await client.get<T>(next.href);
    if (!Array.isArray(res.data)) throw new Error('Unexpected API response: missing data array');
    first.data.push(...res.data);
    if (res.included?.length) {
      first.included = [...(first.included ?? []), ...res.included];
    }
    next = parseNextUrl(res.links?.next);
  }
  if (next) throw new Error(`Pagination exceeded ${maxPages} pages; narrow the filters`);
  if (first.links) first.links.next = undefined;
  return first;
}

function parseNextUrl(next: string | undefined): URL | undefined {
  if (!next) return undefined;
  const url = new URL(next, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com' || url.username || url.password) {
    throw new Error('Unexpected pagination origin');
  }
  return url;
}
