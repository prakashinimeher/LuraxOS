import dns from 'dns/promises';

export function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(lower);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return true;
    }
  }
  return false;
}

export function validatePublicUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (isDisallowedHostname(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';

interface SearchHit {
  title: string;
  url: string;
  snippet: string;
  source: string;
  thumbnail?: string;
}

async function searchDuckDuckGoHtml(query: string): Promise<SearchHit[]> {
  const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: {
      'User-Agent': DESKTOP_CHROME_UA,
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const hits: SearchHit[] = [];

  const anchorRe =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe =
    /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

  const anchors: { href: string; title: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = anchorRe.exec(html)) !== null && anchors.length < 10) {
    let href = decodeHtmlEntities(m[1]);
    if (href.startsWith('//')) href = `https:${href}`;
    if (href.includes('uddg=')) {
      try {
        const u = new URL(href.startsWith('http') ? href : `https://duckduckgo.com${href}`);
        const uddg = u.searchParams.get('uddg');
        if (uddg) href = uddg;
      } catch {
        // ignore
      }
    }
    const title = stripTags(m[2]);
    if (href.startsWith('http') && title) {
      anchors.push({ href, title });
    }
  }

  const snippets: string[] = [];
  while ((m = snippetRe.exec(html)) !== null && snippets.length < 10) {
    snippets.push(stripTags(m[1] || m[2] || ''));
  }

  anchors.forEach((a, idx) => {
    hits.push({
      title: a.title,
      url: a.href,
      snippet: snippets[idx] || a.href,
      source: 'Web',
    });
  });

  return hits;
}

async function searchWikipedia(query: string): Promise<SearchHit[]> {
  const apiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=6&prop=pageimages|extracts|info&inprop=url&exintro=1&explaintext=1&exsentences=2&pithumbsize=320&format=json`;
  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': 'LuraxOS-Browser/0.2' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          index?: number;
          title?: string;
          fullurl?: string;
          extract?: string;
          thumbnail?: { source?: string };
        }
      >;
    };
  };
  const pages = Object.values(data.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99)
  );
  return pages
    .filter((p) => p.title && p.fullurl)
    .map((p) => ({
      title: p.title!,
      url: p.fullurl!,
      snippet: p.extract || 'Wikipedia article',
      source: 'Wikipedia',
      thumbnail: p.thumbnail?.source,
    }));
}

export function buildProxiedHtml(rawHtml: string, finalUrl: string): string {
  let html = rawHtml
    .replace(/<meta[^>]+http-equiv=["'](?:Content-Security-Policy|X-Frame-Options)["'][^>]*>/gi, '')
    .replace(/<base[^>]*>/gi, '');

  const baseTag = `<base href="${escapeHtmlAttr(finalUrl)}" target="_self">`;
  const navBridgeScript = `<script>
(function(){
  try {
    var baseUrl = ${JSON.stringify(finalUrl)};
    if (document.title) {
      window.parent.postMessage({ type: 'lurax-proxy-title', title: document.title }, '*');
    }
    document.addEventListener('click', function(e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (!href || href.charAt(0) === '#' || /^javascript:/i.test(href) || /^mailto:/i.test(href)) return;
      try {
        var resolved = new URL(href, baseUrl).toString();
        if (/^https?:/i.test(resolved)) {
          e.preventDefault();
          var isDl = a.hasAttribute('download') || new RegExp('\\\\.(zip|tar|gz|pdf|py|java|sh|bat|exe|deb|apk|dmg|json|csv|txt|md)(\\\\?.*)?$', 'i').test(resolved);
          window.parent.postMessage({ type: isDl ? 'lurax-proxy-download' : 'lurax-proxy-nav', url: resolved }, '*');
        }
      } catch (err) {}
    }, true);
    document.addEventListener('submit', function(e) {
      var form = e.target;
      if (!form || !form.action) return;
      var method = (form.getAttribute('method') || 'get').toLowerCase();
      if (method !== 'get') return;
      try {
        var actionUrl = new URL(form.getAttribute('action') || baseUrl, baseUrl);
        var fd = new FormData(form);
        fd.forEach(function(v, k) {
          if (typeof v === 'string') actionUrl.searchParams.set(k, v);
        });
        e.preventDefault();
        window.parent.postMessage({ type: 'lurax-proxy-nav', url: actionUrl.toString() }, '*');
      } catch (err) {}
    }, true);
  } catch (err) {}
})();
</script>`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${baseTag}`);
  } else {
    html = `<head>${baseTag}</head>${html}`;
  }

  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, () => `${navBridgeScript}</body>`);
  } else {
    html = `${html}${navBridgeScript}`;
  }
  return html;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function normalizeApiPath(pathname: string): string {
  if (pathname.startsWith('/.netlify/functions/api')) {
    return `/api${pathname.slice('/.netlify/functions/api'.length)}`;
  }
  return pathname;
}

export async function handleApiRequest(req: Request, clientIpOverride?: string): Promise<Response> {
  const url = new URL(req.url);
  const routePath = normalizeApiPath(url.pathname);

  if (routePath === '/api/network/ping') {
    return jsonResponse({ ok: true, timestamp: Date.now() });
  }

  if (routePath === '/api/network/info') {
    const xff = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for');
    const rawIp = clientIpOverride || (xff ? xff.split(',')[0].trim() : '127.0.0.1');
    const clientIp = rawIp.replace(/^::ffff:/, '') || '127.0.0.1';
    return jsonResponse({
      ok: true,
      clientIp,
      protocol: url.protocol.replace(':', ''),
      host: req.headers.get('host') || url.host || 'localhost:3000',
      gateway: 'lurax-gateway',
      dnsServers: dns.getServers().slice(0, 2),
      serverUptimeSec: Math.round(process.uptime()),
      timestamp: Date.now(),
    });
  }

  if (routePath === '/api/network/dns') {
    const host = (url.searchParams.get('host') ?? '').trim().toLowerCase();
    if (!host || !/^[a-z0-9.-]{1,253}$/.test(host) || !host.includes('.') || isDisallowedHostname(host)) {
      return jsonResponse({ error: 'Valid public domain name is required.' }, 400);
    }
    try {
      const [v4, v6] = await Promise.allSettled([dns.resolve4(host), dns.resolve6(host)]);
      const ipv4 = v4.status === 'fulfilled' ? v4.value : [];
      const ipv6 = v6.status === 'fulfilled' ? v6.value : [];
      if (ipv4.length === 0 && ipv6.length === 0) {
        return jsonResponse({ error: `No DNS records found for ${host}` }, 404);
      }
      return jsonResponse({ host, ipv4, ipv6 });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : 'DNS lookup failed.' }, 502);
    }
  }

  if (routePath === '/api/browser/download') {
    const rawUrl = (url.searchParams.get('url') ?? '').trim();
    const valid = validatePublicUrl(rawUrl);
    if (!valid) {
      return jsonResponse({ error: 'Invalid or restricted URL.' }, 400);
    }
    try {
      const upstream = await fetch(valid.toString(), {
        headers: { 'User-Agent': DESKTOP_CHROME_UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });
      const finalUrl = upstream.url || valid.toString();
      if (!validatePublicUrl(finalUrl)) {
        return jsonResponse({ error: 'Redirect target is restricted.' }, 403);
      }
      if (!upstream.ok) {
        return jsonResponse({ error: `Upstream HTTP ${upstream.status}` }, upstream.status);
      }
      const cl = Number(upstream.headers.get('content-length') || 0);
      if (cl > 10 * 1024 * 1024) {
        return jsonResponse({ error: 'File exceeds 10 MB browser download limit.' }, 413);
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > 10 * 1024 * 1024) {
        return jsonResponse({ error: 'File exceeds 10 MB browser download limit.' }, 413);
      }
      const disp = upstream.headers.get('content-disposition') || '';
      const dispMatch = /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i.exec(disp);
      const urlPathName = new URL(finalUrl).pathname.split('/').filter(Boolean).pop() || 'download.html';
      const rawName = dispMatch?.[1] ? decodeURIComponent(dispMatch[1]) : urlPathName;
      const safeName =
        rawName
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .replace(/^\.+/, '')
          .slice(0, 80) || 'download.bin';
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': ct,
          'X-Content-Type-Options': 'nosniff',
          'X-Lurax-Filename': safeName,
          'Access-Control-Expose-Headers': 'X-Lurax-Filename',
        },
      });
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : 'Download failed.' }, 502);
    }
  }

  if (routePath === '/api/browser/search') {
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 300);
    const engine = url.searchParams.get('engine') ?? 'duckduckgo';
    if (!q) {
      return jsonResponse({ error: 'Query is required.' }, 400);
    }
    try {
      const [ddgRes, wikiRes] = await Promise.allSettled([
        engine === 'wikipedia' ? Promise.resolve([] as SearchHit[]) : searchDuckDuckGoHtml(q),
        searchWikipedia(q),
      ]);

      const ddg = ddgRes.status === 'fulfilled' ? ddgRes.value : [];
      const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : [];
      const seen = new Set<string>();
      const merged: SearchHit[] = [];
      for (const item of [...ddg, ...wiki]) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        merged.push(item);
      }
      return jsonResponse({ query: q, engine, results: merged.slice(0, 14) });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Search provider unreachable.' },
        502
      );
    }
  }

  if (routePath === '/api/browser/proxy') {
    const rawUrl = (url.searchParams.get('url') ?? '').trim();
    const valid = validatePublicUrl(rawUrl);
    if (!valid) {
      return new Response('Invalid or restricted URL.', { status: 400 });
    }
    try {
      const upstream = await fetch(valid.toString(), {
        headers: {
          'User-Agent': DESKTOP_CHROME_UA,
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
      });

      const finalUrl = upstream.url || valid.toString();
      if (!validatePublicUrl(finalUrl)) {
        return new Response('Redirect target restricted.', { status: 403 });
      }

      const contentType = upstream.headers.get('content-type') || 'text/html';
      if (contentType.includes('text/html') || contentType.includes('xhtml')) {
        const rawHtml = (await upstream.text()).slice(0, 2_000_000);
        const proxied = buildProxiedHtml(rawHtml, finalUrl);
        return new Response(proxied, {
          status: upstream.status,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }

      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > 8 * 1024 * 1024) {
        return new Response('Upstream response too large.', { status: 413 });
      }
      return new Response(buf, {
        status: upstream.status,
        headers: { 'Content-Type': contentType },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to proxy site.';
      return new Response(
        `<!doctype html><html><body style="font-family:system-ui;padding:32px;background:#0f172a;color:#e2e8f0"><h3>Proxy Load Failed</h3><p>${escapeHtmlAttr(
          msg
        )}</p><p>Try Reader &amp; Media mode or External Browser tab.</p></body></html>`,
        {
          status: 502,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }
      );
    }
  }

  if (routePath === '/api/browser/fetch') {
    const rawUrl = (url.searchParams.get('url') ?? '').trim();
    const valid = validatePublicUrl(rawUrl);
    if (!valid) {
      return jsonResponse({ error: 'Invalid or restricted URL.' }, 400);
    }
    try {
      const upstream = await fetch(valid.toString(), {
        headers: {
          'User-Agent': DESKTOP_CHROME_UA,
          Accept:
            'text/html,application/xhtml+xml,text/plain,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(9000),
      });

      const finalUrl = upstream.url || valid.toString();
      if (!validatePublicUrl(finalUrl)) {
        return jsonResponse({ error: 'Redirect target is restricted.' }, 403);
      }

      const contentType = upstream.headers.get('content-type') || 'text/html';
      const xFrame = upstream.headers.get('x-frame-options') || '';
      const csp = upstream.headers.get('content-security-policy') || '';
      const iframeBlocked =
        Boolean(xFrame) || /frame-ancestors\s+(?:'none'|'self'|https?:)/i.test(csp);

      const rawText = (await upstream.text()).slice(0, 1_500_000);

      if (!contentType.includes('html')) {
        return jsonResponse({
          url: valid.toString(),
          finalUrl,
          contentType,
          iframeBlocked,
          title: finalUrl,
          description: '',
          textBlocks: [rawText.slice(0, 12000)],
          images: [],
          links: [],
        });
      }

      const titleMatch =
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i.exec(rawText) ||
        /<title[^>]*>([\s\S]*?)<\/title>/i.exec(rawText);
      const title = titleMatch ? stripTags(titleMatch[1]) : new URL(finalUrl).hostname;

      const descMatch =
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i.exec(rawText) ||
        /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i.exec(rawText) ||
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i.exec(rawText);
      const description = descMatch ? decodeHtmlEntities(descMatch[1]) : '';

      const cleanedHtml = rawText
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');

      const textBlocks: string[] = [];
      const blockRe = /<(h1|h2|h3|h4|p|li|blockquote|pre|figcaption)[^>]*>([\s\S]*?)<\/\1>/gi;
      let bm: RegExpExecArray | null;
      while ((bm = blockRe.exec(cleanedHtml)) !== null && textBlocks.length < 55) {
        const text = stripTags(bm[2]);
        if (text.length >= 16 && !textBlocks.includes(text)) {
          textBlocks.push(text);
        }
      }

      const images: { src: string; alt: string }[] = [];
      const imgSeen = new Set<string>();
      const ogImgMatch =
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(rawText);
      if (ogImgMatch?.[1]) {
        try {
          const ogAbs = new URL(decodeHtmlEntities(ogImgMatch[1]), finalUrl).toString();
          if (ogAbs.startsWith('http')) {
            imgSeen.add(ogAbs);
            images.push({ src: ogAbs, alt: title || 'Featured image' });
          }
        } catch {
          // ignore
        }
      }

      const imgRe = /<img[^>]+(?:src|data-src)=["']([^"']+)["'][^>]*>/gi;
      let im: RegExpExecArray | null;
      while ((im = imgRe.exec(cleanedHtml)) !== null && images.length < 24) {
        const tag = im[0];
        const rawSrc = decodeHtmlEntities(im[1]);
        if (!rawSrc || rawSrc.startsWith('data:image/svg')) continue;
        try {
          const abs = new URL(rawSrc, finalUrl).toString();
          if (!abs.startsWith('http') || imgSeen.has(abs)) continue;
          imgSeen.add(abs);
          const altM = /alt=["']([^"']*)["']/i.exec(tag);
          images.push({ src: abs, alt: altM ? decodeHtmlEntities(altM[1]) : 'Web image' });
        } catch {
          // ignore
        }
      }

      const links: { text: string; href: string }[] = [];
      const linkSeen = new Set<string>();
      const linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let lm: RegExpExecArray | null;
      while ((lm = linkRe.exec(cleanedHtml)) !== null && links.length < 28) {
        try {
          const abs = new URL(decodeHtmlEntities(lm[1]), finalUrl).toString();
          const label = stripTags(lm[2]);
          if (abs.startsWith('http') && label.length >= 3 && !linkSeen.has(abs)) {
            linkSeen.add(abs);
            links.push({ text: label.slice(0, 90), href: abs });
          }
        } catch {
          // ignore
        }
      }

      return jsonResponse({
        url: valid.toString(),
        finalUrl,
        contentType,
        iframeBlocked,
        title,
        description,
        textBlocks,
        images,
        links,
      });
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'Unable to fetch webpage.' },
        502
      );
    }
  }

  if (routePath === '/api/browser/image') {
    const rawUrl = (url.searchParams.get('url') ?? '').trim();
    const valid = validatePublicUrl(rawUrl);
    if (!valid) {
      return new Response('Invalid image URL', { status: 400 });
    }
    try {
      const upstream = await fetch(valid.toString(), {
        headers: { 'User-Agent': DESKTOP_CHROME_UA },
        signal: AbortSignal.timeout(8000),
      });
      if (!upstream.ok) {
        return new Response('Failed to fetch image', { status: upstream.status });
      }
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      if (!ct.startsWith('image/')) {
        return new Response('Resource is not an image', { status: 415 });
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.byteLength > 5 * 1024 * 1024) {
        return new Response('Image too large', { status: 413 });
      }
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': ct,
          'Cache-Control': 'public, max-age=300',
        },
      });
    } catch {
      return new Response('Image proxy failed', { status: 502 });
    }
  }

  return jsonResponse({ error: 'API route not found' }, 404);
}
