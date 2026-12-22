// The existing project aliases serve the full application. All other verified
// project domains are public profile origins. Never accept a forwarded host.
const siteNames = [
  "supernova2177.com", "2177.tech", "sn2177.com", "2177.ai",
  "2277.tech", "2377.tech", "2477.tech", "2577.tech", "xn--01-f12i.com",
  "digitalrightsarehumanrights.com", "digitalrightsarehumaneights.com",
  "thefutureisnonprofit.com",
];
export const mainOrigin = "https://www.2177.tech";
export function siteHost(hostname) {
  const name = hostname.toLowerCase().replace(/\.$/, "");
  return ["localhost", "127.0.0.1", "[::1]"].includes(name) ||
    name.endsWith(".vercel.app") || siteNames.includes(name.replace(/^www\./, ""));
}

export function segment(name) {
  if (typeof name !== "string" || !name.trim() || name === "." || name === ".." ||
      /[\\/%?#\x00-\x1f\x7f]/.test(name)) return "";
  return encodeURIComponent(name);
}
export function sharePath(name, account) {
  const part = segment(name);
  return part ? "/@" + part : account ? "/id/" + account : "";
}
export function profilePath(path) {
  const match = /^\/(?:@|%40)([^/]+)\/?$/i.exec(path);
  if (!match) return null;
  try {
    const name = segment(decodeURIComponent(match[1]));
    return name ? "/users/" + name : "";
  } catch {
    return "";
  }
}
export function onCreatorDomain() {
  return typeof window !== "undefined" && !siteHost(window.location.hostname);
}

export function leaveCreatorDomain() {
  if (!onCreatorDomain()) return false;
  window.location.assign(mainOrigin + "/");
  return true;
}

// Guests can stay in the public experience. Account and transaction routes
// always run on the trusted origin. Never use a supplied path as an origin.
export function creatorRoute(path, profile) {
  const own = segment(profile?.username);
  if (!own) return null;
  if (/^\/(?:universe|proposals(?:\/[1-9][0-9]{0,9})?)\/?$/.test(path)) return path;
  const name = (profilePath(path) || path).match(/^\/users\/([^/]+)\/?$/)?.[1];
  if (path === "/" || (profile.account_number && path === "/id/" + profile.account_number)) {
    return "/users/" + own;
  }
  if (name) {
    try {
      if (decodeURIComponent(name).toLowerCase() === profile.username.toLowerCase()) return "/users/" + own;
    } catch { return null; }
  }
  return null;
}

export function creatorLink(host, path) {
  if (typeof host === "string" && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) && !siteHost(host)) {
    return "https://" + host + path;
  }
  return (onCreatorDomain() ? mainOrigin : "") + path;
}
