export type SearchEngineId = 'duckduckgo' | 'google' | 'bing' | 'wikipedia';

export interface ParsedNavigation {
  kind: 'home' | 'search' | 'url';
  targetUrl: string;
  query?: string;
  title: string;
}

/**
 * Classifies omnibox input into an internal home view, a search query, or a navigable URL.
 */
export function parseBrowserInput(raw: string): ParsedNavigation {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'lurax://home') {
    return {
      kind: 'home',
      targetUrl: 'lurax://home',
      title: 'Lurax Start',
    };
  }

  if (trimmed.startsWith('lurax://search?')) {
    const params = new URLSearchParams(trimmed.slice('lurax://search?'.length));
    const q = (params.get('q') ?? '').trim();
    if (!q) {
      return { kind: 'home', targetUrl: 'lurax://home', title: 'Lurax Start' };
    }
    return {
      kind: 'search',
      targetUrl: `lurax://search?q=${encodeURIComponent(q)}`,
      query: q,
      title: `Search: ${q}`,
    };
  }

  if (/^https?:\/\//i.test(trimmed)) {
    let title = trimmed;
    try {
      title = new URL(trimmed).hostname || trimmed;
    } catch {
      // keep raw
    }
    return { kind: 'url', targetUrl: trimmed, title };
  }

  // Localhost with optional port/path, or bare domain without spaces
  const looksLikeLocalhost = /^localhost(:\d+)?(\/.*)?$/i.test(trimmed);
  const looksLikeIp = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/.*)?$/.test(trimmed);
  const looksLikeDomain =
    !trimmed.includes(' ') &&
    /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/[^\s]*)?$/i.test(trimmed);

  if (looksLikeLocalhost || looksLikeIp) {
    const url = `http://${trimmed}`;
    return { kind: 'url', targetUrl: url, title: trimmed.split('/')[0] };
  }

  if (looksLikeDomain) {
    const url = `https://${trimmed}`;
    let title = trimmed;
    try {
      title = new URL(url).hostname || trimmed;
    } catch {
      // keep raw
    }
    return { kind: 'url', targetUrl: url, title };
  }

  return {
    kind: 'search',
    targetUrl: `lurax://search?q=${encodeURIComponent(trimmed)}`,
    query: trimmed,
    title: `Search: ${trimmed}`,
  };
}

export function getExternalSearchUrl(engine: SearchEngineId, query: string): string {
  const encoded = encodeURIComponent(query);
  switch (engine) {
    case 'google':
      return `https://www.google.com/search?q=${encoded}`;
    case 'bing':
      return `https://www.bing.com/search?q=${encoded}`;
    case 'wikipedia':
      return `https://en.wikipedia.org/wiki/Special:Search?search=${encoded}`;
    case 'duckduckgo':
    default:
      return `https://duckduckgo.com/?q=${encoded}`;
  }
}
