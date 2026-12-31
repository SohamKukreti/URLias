import { BUILTIN_SEARCH_TPL } from "./builtIns.js";

/* ---------- url normalization ---------- */

// Local servers rarely have a valid certificate, so they are opened over
// http. This also matches public IPv4 addresses, which usually have none.
function isLocalHost(host) {
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "[::1]" ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  );
}

export function normalizeUrl(url) {
  // "localhost:3000" parses as scheme "localhost:", so catch host:port first.
  // The part before ":" must look like a host, so "tel:5551234" stays a scheme.
  const isHostPort =
    /^(localhost|[^\/?#:@\s]+\.[^\/?#:@\s]+|\[[^\]]+\]):\d{1,5}(?:[\/?#]|$)/i.test(url);
  if (!isHostPort) {
    try {
      new URL(url);
      return url;
    } catch (e) {
      // no scheme at all, for example "github.com"
    }
  }
  try {
    const host = new URL(`http://${url}`).hostname;
    return `${isLocalHost(host) ? "http" : "https"}://${url}`;
  } catch (e) {
    return `https://${url}`;
  }
}

/* ---------- search helpers ---------- */

export function hostnameChain(host) {
  const chain = [];
  let h = host;
  while (h) {
    chain.push(h);
    const dot = h.indexOf(".");
    if (dot === -1) break;
    h = h.slice(dot + 1);            // peel one sub-domain level
  }
  return chain;
}

export function templateFor(url) {
  url = normalizeUrl(url);
  let host;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch (error){
    return null;
  }
  for (const h of hostnameChain(host)) {
    if (BUILTIN_SEARCH_TPL[h]) return BUILTIN_SEARCH_TPL[h];
  }
  return null;
}

export function buildSearchUrl(homeUrl, query) {
  if (!query) return normalizeUrl(homeUrl);          // just open alias
  homeUrl = normalizeUrl(homeUrl);
  const tpl =
    templateFor(homeUrl) ||
    `https://www.google.com/search?q=site:${encodeURIComponent(
      new URL(homeUrl).hostname
    )}+%s`;
  return tpl.replace("%s", encodeURIComponent(query.trim()));
}

export function resolveAlias(text, aliases, searchTrigger) {
  const [aliasKey, ...args] = text.trim().split(/\s+/);
  const homeUrl = Object.hasOwn(aliases, aliasKey) ? aliases[aliasKey] : undefined;
  if (!homeUrl) {
    return { url: "https://www.google.com/search?q=" + encodeURIComponent(text) };
  }

  let url = homeUrl;
  if (args.length && args[0] === searchTrigger) {
    url = buildSearchUrl(homeUrl, args.slice(1).join(" "));
  } else if (args.length) {
    const path = args.map(encodeURIComponent).join("/");
    url = homeUrl.replace(/\/+$/, "") + "/" + path + "/";
  }
  return { aliasKey, url: normalizeUrl(url) };
}
