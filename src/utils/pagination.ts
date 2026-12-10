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
  let pages = 1;
  while (next) {
    // maxPages counts the first page too: fail only when another page is
    // actually available, instead of throwing one page early.
    if (pages >= maxPages) throw new Error(`Pagination exceeded ${maxPages} pages; narrow the filters`);
    const res = await client.get<T>(next.href);
    if (!Array.isArray(res.data)) throw new Error('Unexpected API response: missing data array');
    first.data.push(...res.data);
    if (res.included?.length) mergeIncluded(first, res.included);
    pages++;
    next = parseNextUrl(res.links?.next);
  }
  if (first.links) first.links.next = undefined;
  return first;
}

// Apple repeats the same included resources on every page. Keep one copy per
// type+id so large listings do not grow quadratically.
function mergeIncluded<T extends { included?: any[] }>(target: T, incoming: any[]): void {
  const merged = new Map<string, any>((target.included ?? []).map((item) => [includedKey(item), item]));
  for (const item of incoming) {
    const key = includedKey(item);
    if (!merged.has(key)) merged.set(key, item);
  }
  target.included = [...merged.values()];
}

function includedKey(item: any): string {
  return `${item?.type ?? ''}:${item?.id ?? ''}`;
}

function parseNextUrl(next: string | undefined): URL | undefined {
  if (!next) return undefined;
  const url = new URL(next, 'https://api.appstoreconnect.apple.com');
  if (url.origin !== 'https://api.appstoreconnect.apple.com' || url.username || url.password) {
    throw new Error('Unexpected pagination origin');
  }
  return url;
}
