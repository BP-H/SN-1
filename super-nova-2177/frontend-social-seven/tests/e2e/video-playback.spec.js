import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const nativeVideo = Buffer.from(readFileSync("tests/fixtures/video.webm.base64", "utf8").trim(), "base64");
const media = { images: [], image: "", video: "", link: "", file: "" };

async function expectSeeked(video, fraction) {
  await expect.poll(() => video.evaluate((element, target) => ({
    reachedTarget: element.currentTime / element.duration > target,
    currentTime: element.currentTime,
    duration: element.duration,
    slider: element.parentElement.querySelector('input[type="range"]')?.value,
    seekable: Array.from({ length: element.seekable.length }, (_, i) => [element.seekable.start(i), element.seekable.end(i)]),
  }), fraction)).toMatchObject({ reachedTarget: true });
}

function post(id, overrides = {}) {
  return {
    id, title: `Video ${id}`, text: `Video fixture ${id}`, userName: "video-human", author_type: "human",
    time: "2026-06-05T00:00:00Z", media, comments: [], likes: [], dislikes: [],
    like_count: 0, dislike_count: 0, comment_count: 0, ...overrides,
  };
}

async function mockFeed(page, posts) {
  await page.route("**/proposals?**", (route) => route.fulfill({ json: posts }));
  await page.route("**/system-vote**", (route) => route.fulfill({ json: { question: "Video fixture", deadline: "2099-01-01T00:00:00Z", likes: [], dislikes: [] } }));
  await page.route("**/notifications?**", (route) => route.fulfill({ json: [] }));
  await page.route("**/social-graph?**", (route) => route.fulfill({ json: { nodes: [], edges: [] } }));
  await page.route("**/uploads/video-fixture.webm", (route) => {
    const range = route.request().headers().range?.match(/^bytes=(\d*)-(\d*)$/);
    const headers = { "Accept-Ranges": "bytes" };
    if (!range) return route.fulfill({ contentType: "video/webm", headers, body: nativeVideo });
    const start = range[1] ? Number(range[1]) : Math.max(0, nativeVideo.length - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), nativeVideo.length - 1) : nativeVideo.length - 1;
    if (start > end || start >= nativeVideo.length) return route.fulfill({ status: 416, headers: { ...headers, "Content-Range": `bytes */${nativeVideo.length}` } });
    return route.fulfill({ status: 206, contentType: "video/webm", headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${nativeVideo.length}` }, body: nativeVideo.subarray(start, end + 1) });
  });
  await page.route("https://i.ytimg.com/**", (route) => {
    // Missing max-resolution images can return a successful tiny placeholder.
    const width = route.request().url().includes("maxresdefault") ? 120 : 640;
    return route.fulfill({ contentType: "image/svg+xml", body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="360"><rect width="100%" height="100%" fill="#ff4f8f"/></svg>` });
  });
  await page.route("https://www.youtube.com/embed/**", (route) => route.fulfill({ contentType: "text/html", body: "<button>Native YouTube controls</button>" }));
  await page.route("https://www.youtube.com/iframe_api", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `window.__ytPlayers = []; window.YT = { Player: function(frame, config) {
      this.pauses = 0;
      this.pauseVideo = () => { this.pauses += 1; };
      window.__ytPlayers.push(this);
      queueMicrotask(() => { config.events.onReady({ target: this }); config.events.onStateChange({ target: this, data: 1 }); });
    }}; window.onYouTubeIframeAPIReady();`,
  }));
}

test("one tap opens a visible inline YouTube player without replacing it with a second poster", async ({ page }) => {
  await mockFeed(page, [post(1, { media: { ...media, link: "https://www.youtube.com/watch?si=shared&v=M7lc1UVf-VE&t=83" } })]);
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play video: Video 1", exact: true });
  await expect(play).toBeVisible();
  await expect(page.getByRole("link", { name: "Watch on YouTube" })).toHaveCount(0);
  await expect(page.locator("iframe")).toHaveCount(0);
  await expect(play.locator("img")).toHaveAttribute("src", /sddefault\.jpg$/);
  await play.click();
  const frame = page.locator('iframe[title="Video 1"]');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute("src", /autoplay=1/);
  await expect(frame).toHaveAttribute("src", /playsinline=1/);
  await expect(frame).toHaveAttribute("src", /start=83/);
  await expect(play).toHaveCount(0);
  await expect(page.getByText("Use player controls for sound")).toHaveCount(0);
  await expect(page.getByText("Video fixture 1", { exact: true })).toBeVisible();
});

test("an opened YouTube video pauses when it scrolls out of view", async ({ page }) => {
  await mockFeed(page, [post(1, { media: { ...media, video: "https://youtu.be/M7lc1UVf-VE" } }), ...Array.from({ length: 10 }, (_, i) => post(10 + i))]);
  await page.goto("/");
  await page.getByRole("button", { name: "Play video: Video 1", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__ytPlayers?.length || 0)).toBe(1);
  const before = await page.evaluate(() => window.__ytPlayers[0].pauses);
  await page.getByText("Video fixture 19", { exact: true }).scrollIntoViewIfNeeded();
  await expect.poll(() => page.evaluate(() => window.__ytPlayers[0].pauses)).toBeGreaterThan(before);
});

test("native feed videos have inline controls, autoplay muted, and pause offscreen", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } }), ...Array.from({ length: 10 }, (_, i) => post(10 + i))]);
  await page.goto("/");
  const video = page.locator("video").first();
  await video.scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty("muted", true);
  await expect(video).toHaveJSProperty("playsInline", true);
  await expect(video).toHaveJSProperty("controls", false);
  await expect(page.getByRole("slider", { name: "Seek video" })).toBeEnabled();
  await expect.poll(() => video.evaluate((element) => element.paused)).toBe(false);
  await page.getByText("Video fixture 19", { exact: true }).scrollIntoViewIfNeeded();
  await expect(video).toHaveJSProperty("paused", true);
});

test("starting another video pauses the first, and manual pause survives rerenders", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 1300 });
  await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } }), post(2, { media: { ...media, video: "/uploads/video-fixture.webm" } }), ...Array.from({ length: 10 }, (_, i) => post(10 + i))]);
  await page.goto("/");
  const videos = page.locator("video");
  await expect(videos).toHaveCount(2);
  await videos.first().evaluate((element) => element.play());
  await expect(videos.first()).toHaveJSProperty("paused", false);
  await videos.nth(1).evaluate((element) => element.play());
  await expect(videos.first()).toHaveJSProperty("paused", true);
  await expect(videos.nth(1)).toHaveJSProperty("paused", false);
  await videos.nth(1).evaluate((element) => element.pause());
  await expect(videos.nth(1)).toHaveJSProperty("paused", true);
  await page.getByText("Video fixture 19", { exact: true }).scrollIntoViewIfNeeded();
  await videos.nth(1).scrollIntoViewIfNeeded();
  await expect(videos.nth(1)).toHaveJSProperty("paused", true);
});

test("reduced-motion preference keeps native autoplay off but allows manual playback", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } })]);
  await page.goto("/");
  const video = page.locator("video").first();
  await video.scrollIntoViewIfNeeded();
  await expect.poll(() => video.evaluate((element) => element.readyState)).toBeGreaterThan(0);
  await expect(video).toHaveJSProperty("paused", true);
  await video.evaluate((element) => element.play());
  await expect(video).toHaveJSProperty("paused", false);
});

test("a blocked YouTube API leaves controls available and unloads the iframe offscreen", async ({ page }) => {
  await mockFeed(page, [post(1, { media: { ...media, video: "https://youtu.be/M7lc1UVf-VE" } }), ...Array.from({ length: 10 }, (_, i) => post(10 + i))]);
  await page.route("https://www.youtube.com/iframe_api", (route) => route.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "Play video: Video 1", exact: true }).click();
  await expect(page.locator('iframe[title="Video 1"]')).toBeVisible();
  await page.getByText("Video fixture 19", { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.locator('iframe[title="Video 1"]')).toHaveCount(0);
});

test("mobile portrait videos fit the feed and the page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockFeed(page, [post(1, { media: { ...media, video: "https://www.youtube.com/shorts/M7lc1UVf-VE" } })]);
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play video: Video 1", exact: true });
  await play.scrollIntoViewIfNeeded();
  await expect(page.locator(".feed-video-frame--portrait")).toBeVisible();
  await play.click();
  await expect(page.locator('iframe[title="Video 1"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/video-mobile.png", fullPage: true });
});

test("uploaded video controls play, pause, unmute and drag to a different time", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } })]);
  await page.goto("/");
  const video = page.locator("video").first();
  await video.scrollIntoViewIfNeeded();
  const seek = page.getByRole("slider", { name: "Seek video" });
  await expect(seek).toBeEnabled();
  await page.getByRole("button", { name: "Play video", exact: true }).click();
  await expect(video).toHaveJSProperty("paused", false);
  await page.getByRole("button", { name: "Pause playback", exact: true }).click();
  await expect(video).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Unmute video", exact: true }).click();
  await expect(video).toHaveJSProperty("muted", false);
  const box = await seek.boundingBox();
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expectSeeked(video, 0.6);
  await expect(video).toHaveJSProperty("paused", true);
  await seek.focus();
  const before = Number(await seek.inputValue());
  await seek.press("ArrowLeft");
  await expect.poll(async () => Number(await seek.inputValue())).toBeLessThan(before);
  await page.screenshot({ path: "test-results/uploaded-video-controls.png" });
});

test("uploaded video fullscreen keeps the custom controls and exits cleanly", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } })]);
  await page.goto("/");
  await page.locator("video").first().scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Enter fullscreen", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.dataset.feedVideo)).toBe("native");
  await expect(page.getByRole("slider", { name: "Seek video" })).toBeVisible();
  await page.getByRole("button", { name: "Exit fullscreen", exact: true }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
});

test.describe("touch video controls", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("finger dragging seeks while a swipe on the video still scrolls the feed", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await mockFeed(page, [post(1, { media: { ...media, video: "/uploads/video-fixture.webm" } }), ...Array.from({ length: 10 }, (_, i) => post(10 + i))]);
    await page.goto("/");
    const video = page.locator("video").first();
    const frame = page.locator('[data-feed-video="native"]').first();
    await video.scrollIntoViewIfNeeded();
    const seek = page.getByRole("slider", { name: "Seek video" });
    await expect(seek).toBeEnabled();
    const box = await seek.boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const y = box.y + box.height / 2;
    await touch("touchStart", box.x + box.width * 0.15, y);
    for (const ratio of [0.3, 0.45, 0.6, 0.75]) await touch("touchMove", box.x + box.width * ratio, y);
    await touch("touchEnd");
    await expectSeeked(video, 0.55);
    await page.screenshot({ path: "test-results/uploaded-video-touch.png" });
    const initial = await frame.boundingBox();
    const startY = initial.y + initial.height * 0.4;
    const x = initial.x + initial.width / 2;
    await touch("touchStart", x, startY);
    for (const distance of [30, 70, 110, 160]) await touch("touchMove", x, startY - distance);
    await touch("touchEnd");
    await expect.poll(async () => (await frame.boundingBox()).y).toBeLessThan(initial.y - 40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await cdp.detach();
  });
});

test("a film world opens an uploaded clip, pauses and exits without competing playback", async ({page})=>{
  const world={prompt:"A film",film:true,allow_forks:false};
  await mockFeed(page,[post(29,{media:{...media,video:"/uploads/video-fixture.webm",world}})]);
  await page.route("**/proposals/29/world",r=>r.fulfill({json:{root:world,forks:[]}}));
  await page.goto("/");
  const button = name=>page.getByRole("button",{name,exact:true});
  await button("Enter universe").click();
  const film=page.locator("video.sn-film");
  await expect(film).toBeVisible();
  await expect.poll(()=>film.evaluate(v=>v.currentTime)).toBeGreaterThan(0);
  await button("Pause flight").click();
  await expect.poll(()=>film.evaluate(v=>v.paused)).toBe(true);
  await button("Exit universe").click();
  await expect(film).toHaveCount(0);
});

test("forkable YouTube worlds use the poster as a texture without covering playback", async ({ page }) => {
  test.setTimeout(90000);
  const world = { prompt: "Ice city", allow_forks: true };
  await mockFeed(page, [post(1, { media: { ...media, link: "https://youtu.be/M7lc1UVf-VE", world } })]);
  await page.route("**/proposals/1/world", route => route.fulfill({ json: { root: world, forks: [] } }));
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.posterDraws = [];
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image instanceof HTMLImageElement && image.src.startsWith("https://i.ytimg.com/"))
        window.posterDraws.push(image.src);
      return draw.call(this, image, ...args);
    };
  });
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");
  const enter = page.getByRole("button", { name: "Enter universe", exact: true });
  await expect(enter).toHaveAccessibleDescription("Open to forks");
  await expect(page.getByText("Open to forks", { exact: true })).toHaveCount(0);
  await expect(page.locator(".sn-poster-entry .sn-enter")).toHaveCount(1);
  await enter.click();
  await expect.poll(() => page.evaluate(() => window.posterDraws.at(-1))).toContain("/sddefault.jpg");
  await expect(page.getByRole("button", { name: "Fork universe" })).toBeVisible();
  await page.getByRole("button", { name: "Exit universe" }).click();
  await page.getByRole("button", { name: "Play video: Video 1", exact: true }).click();
  const frame = page.locator('iframe[title="Video 1"]');
  await expect(frame).toBeVisible();
  const bounds = await frame.boundingBox();
  expect((await enter.boundingBox()).y).toBeGreaterThanOrEqual(bounds.y + bounds.height - 1);
});
