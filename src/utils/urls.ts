// Upload operations and CDN links in API responses are trusted Apple data,
// but pinning them to Apple hosts keeps a malformed/tampered response from
// turning a local file upload into an arbitrary HTTPS request.
const ALLOWED_HOST_SUFFIXES = ['apple.com', 'mzstatic.com'];

export function isAppleHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return ALLOWED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}
