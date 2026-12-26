const YOUTUBE_HOSTS = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
  "youtube-nocookie.com", "www.youtube-nocookie.com",
]);

export function getYouTubeId(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const raw = value.trim();
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const segments = url.pathname.split("/").filter(Boolean);
    let id = "";
    if (["youtu.be", "www.youtu.be"].includes(url.hostname)) id = segments[0] || "";
    else if (YOUTUBE_HOSTS.has(url.hostname)) {
      if (url.pathname === "/watch") id = url.searchParams.get("v") || "";
      else if (["embed", "shorts", "live", "v"].includes(segments[0])) id = segments[1] || "";
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

export function youTubeStartSeconds(value) {
  try {
    const url = new URL(value);
    const time = url.searchParams.get("start") || url.searchParams.get("t") || new URLSearchParams(url.hash.slice(1)).get("t") || "";
    if (/^\d+$/.test(time)) return Math.min(Number(time), 86400);
    const parts = time.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    return parts ? Math.min(Number(parts[1] || 0) * 3600 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0), 86400) : 0;
  } catch {
    return 0;
  }
}

export function youTubeEmbedUrl(value, origin = "") {
  const id = getYouTubeId(value);
  if (!id) return "";
  const url = new URL(`https://www.youtube.com/embed/${id}`);
  url.search = new URLSearchParams({ autoplay: "1", mute: "1", playsinline: "1", enablejsapi: "1", rel: "0" }).toString();
  if (origin) url.searchParams.set("origin", origin);
  const start = youTubeStartSeconds(value);
  if (start) url.searchParams.set("start", String(start));
  return url.href;
}

// Only recognize a bare host for supported YouTube links. Trim punctuation
// around pasted URLs without interpreting arbitrary text as a media source.
export function firstPostLink(text) {
  const match = text.match(/(?:^|[\s(<\[{"'])(https?:\/\/[^\s<>]+|(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>]+)/i);
  if (!match) return "";
  // Only strip extra closers. A balanced pair can belong to a path or query.
  const url = match[1];
  const extra = { ")": 0, "]": 0, "}": 0 };
  const pairs = { "(": ")", "[": "]", "{": "}" };
  for (const char of url) {
    if (char in pairs) extra[pairs[char]]--;
    if (char in extra) extra[char]++;
  }
  let end = url.length;
  while (end) {
    const last = url[end - 1];
    if (extra[last] > 0) extra[last]--;
    else if (!/[.,;!?'"]/.test(last)) break;
    end--;
  }
  const raw = url.slice(0, end);
  if (/^https?:\/\//i.test(raw)) return raw;
  return getYouTubeId(raw) ? "https://" + raw : "";
}

export function youTubePosters(source) {
  const id = getYouTubeId(source);
  if (!id) return [];
  return ["maxresdefault", "sddefault", "hqdefault", "mqdefault"].map(
    size => `https://i.ytimg.com/vi/${id}/${size}.jpg`,
  );
}

// For drawings only. Resolve a validated ID to fixed poster locations. Never
// load the submitted URL into a canvas or try to read the embedded player.
export function loadYouTubePoster(source, ready, failed) {
  const candidates = youTubePosters(source);
  const image = new Image();
  image.referrerPolicy = "no-referrer";
  const timer = setTimeout(() => finish(null), 9000);
  function stop() {
    clearTimeout(timer);
    image.onload = image.onerror = null;
  }
  function finish(result) {
    stop();
    if (result) ready(result);
    else failed();
  }
  function next() {
    if (!candidates.length) return finish(null);
    image.src = candidates.shift();
  }
  image.onerror = next;
  image.onload = () => image.naturalWidth > 120 ? finish(image) : next();
  next();
  return { stop };
}
