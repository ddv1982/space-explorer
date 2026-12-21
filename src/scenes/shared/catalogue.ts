const attempted = new Set<string>();

export async function catalogue(url: string, integrity: string, signal?: AbortSignal) {
  // WebKit can integrity-check an empty 304 body. Trust a cached, content-addressed
  // response only with SRI, and bypass a damaged entry on explicit retry.
  const cache = attempted.has(url) ? 'reload' : 'force-cache';
  attempted.add(url);
  const response = await fetch(url, { integrity, cache, signal });
  if (!response.ok) throw Error(url);
  return response.json();
}
