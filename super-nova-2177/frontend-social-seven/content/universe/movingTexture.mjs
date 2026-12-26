// One decoder and one bounded canvas per active scene. The renderer pulls
// frames on its own clock. Guest programs never receive the URL or pixels.
export function movingTexture(url, ready, failed) {
  const clip = document.createElement("video");
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let paused = true,
    disposed = false,
    loaded = false,
    last = -1;
  const timer = setTimeout(fail, 9000);

  function sync() {
    if (disposed || clip.readyState < 2 || Math.abs(clip.currentTime - last) < 1 / 24) return;
    try {
      ctx.drawImage(clip, 0, 0, canvas.width, canvas.height);
      last = clip.currentTime;
    } catch {
      fail();
    }
  }
  function playback() {
    if (disposed) return;
    if (paused || document.hidden) clip.pause();
    else if (clip.paused) clip.play().catch(() => {}); // Keep the poster on autoplay denial.
  }
  function stop() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", playback);
    clip.onloadeddata = clip.oncanplay = clip.onerror = null;
    clip.pause();
    clip.removeAttribute("src");
    clip.load();
  }
  function fail() {
    if (disposed) return;
    stop();
    if (!loaded) failed();
  }
  clip.muted = clip.loop = clip.playsInline = true;
  clip.preload = "auto";
  clip.crossOrigin = "anonymous";
  clip.onerror = fail;
  clip.oncanplay = clip.onloadeddata = () => {
    if (disposed || loaded) return;
    clearTimeout(timer);
    const scale = Math.min(1, 640 / Math.max(clip.videoWidth, clip.videoHeight));
    canvas.width = Math.max(1, Math.round(clip.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(clip.videoHeight * scale));
    sync();
    if (disposed) return;
    loaded = true;
    ready(canvas);
    playback();
  };
  document.addEventListener("visibilitychange", playback);
  clip.src = url;
  return {
    sync,
    stop,
    pause(value) {
      paused = value;
      playback();
    },
  };
}
