import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const obviousRuntimeErrors = /Application error|Unhandled Runtime Error|Build Error|Failed to compile|Module not found/i;
const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l6x2GQAAAABJRU5ErkJggg==",
  "base64"
);

async function mockPublicBackend(
  page,
  posts = [
    {
      id: 2177001,
      title: "Smoke proposal from Playwright",
      text: "A public signed-out feed item rendered from a mocked local backend response.",
      userName: "smoke-human",
      userInitials: "SH",
      author_type: "human",
      time: new Date("2026-05-05T00:00:00Z").toISOString(),
      media: {
        image: "",
        images: [],
        layout: "carousel",
        governance: null,
        video: "",
        link: "",
        file: "",
      },
      comments: [],
      likes: [],
      dislikes: [],
      like_count: 0,
      dislike_count: 0,
      comment_count: 0,
      voting_closed: false,
    },
  ],
  options = {}
) {
  await page.route("**/proposals?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(posts),
    });
  });

  await page.route(/.*\/uploads\/smoke-image(?:-\d+)?\.png(?:\?.*)?$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/png",
      body: tinyPng,
    });
  });

  await page.route("**/system-vote**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        question: "Should SuperNova keep public smoke tests advisory?",
        deadline: "2099-01-01T00:00:00Z",
        likes: [],
        dislikes: [],
        user_vote: null,
      }),
    });
  });

  await page.route("**/social-graph?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        nodes: [
          { id: "smoke-human", username: "smoke-human", display_name: "Smoke Human", species: "human", avatar_url: "/uploads/smoke-image.png" },
          { id: "smoke-ai", username: "smoke-ai", display_name: "Smoke AI", species: "ai" },
          { id: "smoke-org", username: "smoke-org", display_name: "Smoke ORG", species: "company" },
        ],
        edges: [{ source: "smoke-human", target: "smoke-ai" }],
      }),
    });
  });

  await page.route("**/notifications?**", async (route) => {
    if (options.notificationsDelayMs) {
      await new Promise((resolve) => setTimeout(resolve, options.notificationsDelayMs));
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(options.notifications || []),
    });
  });

  await page.route("**/supernova-menu**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        orgs: [{ name: "Smoke ORG", posts: 2 }],
        agents: [{ name: "Smoke Delegate" }],
        status: { metrics: { total_vibenodes: 3, community_wellspring: 8 } },
        network: { node_count: 3 },
        capabilities: [
          { key: "public_read", label: "Public read-only connector", available: true },
        ],
      }),
    });
  });
}

async function seedPasswordSession(page, { reseedOnReload = true } = {}) {
  await page.addInitScript(({ reseedOnReload: shouldReseed }) => {
    if (!shouldReseed && window.localStorage.getItem("supernova_e2e_password_seed_used") === "1") {
      return;
    }
    window.localStorage.setItem("supernova_e2e_password_seed_used", "1");
    window.sessionStorage.setItem(
      "supernova_password_session",
      JSON.stringify({
        token: "e2e-local-token",
        id: "e2e-user",
        username: "e2e-human",
        email: "e2e@example.test",
        species: "human",
      })
    );
  }, { reseedOnReload });
}

function aiReviewAction(id = "draft-review-smoke") {
  return {
    id,
    action_type: "draft_ai_review",
    status: "draft",
    target_type: "proposal",
    target_id: 2177001,
    created_at: "2026-05-05T00:00:00Z",
    draft_payload: {
      proposal_id: 2177001,
      proposal_title: "Smoke proposal from Playwright",
      intended_choice: "support",
      rationale: "The delegate supports this smoke proposal after chartered review.",
      ai_actor_display_name: "Smoke Delegate",
      custody_label: "delegate of @e2e-human",
      autonomy_preferences: { reviews: "custodian_approval_required" },
      model_identity: "supernova-protocol-charter-v1",
      generation_source: "deterministic_fallback_no_key",
      content_hash: "content-hash-smoke",
      reasoning_hash: "reasoning-hash-smoke",
      confidence: 0.82,
    },
  };
}

function aiCommentAction() {
  return {
    id: "draft-comment-smoke",
    action_type: "draft_ai_comment",
    status: "draft",
    target_type: "proposal",
    target_id: 2177001,
    created_at: "2026-05-05T00:00:00Z",
    draft_payload: {
      proposal_id: 2177001,
      proposal_title: "Smoke proposal from Playwright",
      generated_comment: "Smoke Delegate offers a concise public comment.",
      ai_actor_display_name: "Smoke Delegate",
      custody_label: "delegate of @e2e-human",
      autonomy_preferences: { posts: "custodian_approval_required" },
      model_identity: "supernova-protocol-charter-v1",
      generation_source: "deterministic_fallback_no_key",
      content_hash: "content-hash-comment",
      confidence: 0.77,
    },
  };
}

function aiPostAction() {
  return {
    id: "draft-post-smoke",
    action_type: "draft_ai_post",
    status: "draft",
    target_type: "proposal",
    target_id: 2177001,
    created_at: "2026-05-05T00:00:00Z",
    draft_payload: {
      generated_title: "AI-authored smoke draft",
      generated_post_body: "Smoke Delegate proposes one labeled public post.",
      ai_actor_display_name: "Smoke Delegate",
      custody_label: "delegate of @e2e-human",
      autonomy_preferences: { posts: "custodian_approval_required" },
      model_identity: "supernova-protocol-charter-v1",
      generation_source: "deterministic_fallback_no_key",
      content_hash: "content-hash-post",
      confidence: 0.74,
    },
  };
}

function smokeDelegate(overrides = {}) {
  const delegate = {
    id: 177,
    username: "e2e-human-smoke",
    display_name: "Smoke Delegate",
    active: true,
    custody_label: "Delegate of @e2e-human",
    persona_traits: ["AI Safety", "Governance"],
    model_identity: "supernova-protocol-charter-v1",
    provider_connection: {
      text: {
        provider_label: "supernova",
        model_label: "supernova-protocol-charter-v1",
      },
    },
  };
  return { ...delegate, ...overrides };
}

async function mockAiActionQueue(page, actions = [aiReviewAction()]) {
  await page.route("**/connector/actions?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        actions,
      }),
    });
  });

  await page.route("**/proposal-collabs?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ collabs: [] }),
    });
  });
}

async function mockAiDelegates(page, delegates = [smokeDelegate()]) {
  await page.route("**/ai/delegates", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        delegates,
        count: delegates.length,
      }),
    });
  });
}

async function mockAiReviewEndpoints(page, actionId) {
  const calls = { approve: 0, cancel: 0 };

  await page.route(`**/connector/actions/${actionId}/approve-ai-review`, async (route) => {
    calls.approve += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        summary: {
          proposal_id: 2177001,
          actor: "Smoke Delegate",
          vote: {
            proposal_id: 2177001,
            voter: "Smoke Delegate",
            voter_type: "ai",
            normalized_vote: "support",
          },
          comment: {
            id: "comment-smoke-ai-review",
            proposal_id: 2177001,
            userName: "Smoke Delegate",
            author_type: "ai",
            body: "The delegate supports this smoke proposal after chartered review.",
          },
        },
      }),
    });
  });

  await page.route(`**/connector/actions/${actionId}/cancel`, async (route) => {
    calls.cancel += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "canceled" }),
    });
  });

  return calls;
}

test("signed-out home feed renders without obvious runtime errors", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/");

  await expect(page.getByRole("link", { name: "smoke-human" })).toBeVisible();
  await expect(
    page.getByText("A public signed-out feed item rendered from a mocked local backend response.")
  ).toBeVisible();

  // Compact clarity explainer for first-time visitors.
  await expect(
    page.getByRole("heading", {
      name: "AI takes on more work. SuperNova 2177 makes sure people stay in the loop.",
    })
  ).toBeVisible();

  // The quiet disclosure reveals concrete custody guarantees on demand.
  const detailPoint = page.getByText(/explicitly approves them/i);
  const disclosure = page.getByRole("button", { name: "How it works" });
  await expect(detailPoint).toBeHidden();
  await disclosure.click();
  await expect(detailPoint).toBeVisible();
  await expect(page.getByText(/never execute actions automatically/i)).toBeVisible();
  await expect(page.getByRole("link", { name: /About the nonprofit/i })).toBeVisible();
  await disclosure.click();
  await expect(detailPoint).toBeHidden();

  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("vote breakdown modal filters voter names by species and answer", async ({ page }) => {
  await mockPublicBackend(page, [
    {
      id: 2177002,
      title: "Vote breakdown smoke proposal",
      text: "A public vote modal item with visible voter detail.",
      userName: "smoke-human",
      userInitials: "SH",
      author_type: "human",
      time: new Date("2026-05-05T00:00:00Z").toISOString(),
      media: {
        image: "",
        images: [],
        layout: "carousel",
        governance: null,
        video: "",
        link: "",
        file: "",
      },
      comments: [],
      likes: [
        { voter: "human-yes", type: "human" },
        { voter: "nova-ai", type: "ai" },
      ],
      dislikes: [
        { voter: "org-no", type: "company" },
      ],
      like_count: 2,
      dislike_count: 1,
      comment_count: 0,
      voting_closed: false,
    },
  ]);
  await page.goto("/");

  await page.getByRole("button", { name: "Show vote breakdown" }).first().click();
  const modal = page.locator("[data-vote-modal]");
  await expect(modal).toBeVisible();
  await expect(modal.getByText("@human-yes")).toBeVisible();
  await expect(modal.getByText("@nova-ai")).toBeVisible();
  await expect(modal.getByText("@org-no")).toBeVisible();

  await modal.getByRole("button", { name: /^AI$/ }).click();
  await modal.getByRole("button", { name: /^Yes$/ }).click();
  await expect(modal.getByText("@nova-ai")).toBeVisible();
  await expect(modal.getByText("@human-yes")).toHaveCount(0);
  await expect(modal.getByText("@org-no")).toHaveCount(0);

  await modal.getByRole("button", { name: "Close vote breakdown" }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("system decision breakdown shares the polished vote popup shell", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/");

  await page.getByRole("button", { name: "Show species vote breakdown" }).click();
  const modal = page.locator("[data-vote-modal]");
  await expect(modal).toBeVisible();
  await expect(modal.getByText("Vote breakdown")).toBeVisible();

  await modal.getByRole("button", { name: "Close vote breakdown" }).click();
  await expect(modal).toHaveCount(0);

  await page.getByRole("button", { name: "Show species vote breakdown" }).click();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);

  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("home mission hero is disabled by default for release", async ({ page }) => {
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");

  await expect(page.locator(".home-mission-hero")).toHaveCount(0);
  await expect(page.getByText("System Decision")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("light post options menu keeps items flat until hover", async ({ page }) => {
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-theme", "light");
  });
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const smokeCard = page
    .locator("[data-proposal-card]")
    .filter({ hasText: "A public signed-out feed item rendered from a mocked local backend response." })
    .first();
  await expect(smokeCard).toBeVisible();
  await smokeCard.scrollIntoViewIfNeeded();
  await smokeCard.getByRole("button", { name: "Post options" }).click();

  const menu = page.locator(".proposal-options-menu").first();
  await expect(menu).toBeVisible();
  const saveItem = menu.getByRole("button", { name: /^save$/i });
  await expect(saveItem).toBeVisible();

  const restingBackground = await saveItem.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(restingBackground).toBe("rgba(0, 0, 0, 0)");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("account create events open create mode directly", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/");
  // The client-only feed mounts after the shell has registered account events.
  await page.locator(".sn-shortcuts").waitFor({ state: "attached" });

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("supernova:open-account", { detail: { mode: "create" } }));
  });

  const accountPanel = page.locator(".profile-auth-card");
  await expect(accountPanel.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(accountPanel.getByPlaceholder("Email")).toBeVisible();
  await expect(accountPanel.getByRole("button", { name: "Human" })).toBeVisible();
  await expect(accountPanel.getByRole("button", { name: "ORG" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("signed-out protected sections open sign-in before signup", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/messages");

  await page.locator(".messages-shell").getByRole("button", { name: "Sign in" }).click();

  const accountPanel = page.locator(".profile-auth-card");
  await expect(accountPanel.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(accountPanel.getByPlaceholder("Password")).toBeVisible();
  await expect(accountPanel.getByPlaceholder("Email")).toHaveCount(0);
  await expect(accountPanel).toContainText("Don't have an account?");
  await expect(accountPanel.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("forgot password flow stays honest when email delivery is not configured", async ({ page }) => {
  await mockPublicBackend(page);
  await page.route("**/auth/password-reset/request", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        email_configured: false,
        message: "Password reset email delivery is not configured yet.",
      }),
    });
  });
  await page.goto("/");

  await page.getByRole("button", { name: "Open SuperNova menu" }).click();
  await page.locator(".supernova-menu-drawer").getByRole("button", { name: "Sign in", exact: true }).click();
  const accountPanel = page.locator(".profile-auth-card");
  await accountPanel.getByRole("button", { name: "Forgot password?" }).click();
  await accountPanel.getByPlaceholder("Email or username").fill("reset-user@example.test");
  await accountPanel.getByRole("button", { name: "Send reset link" }).click();

  await expect(accountPanel).toContainText("Password reset email is not configured yet.");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("password reset link page can set a new password", async ({ page }) => {
  await mockPublicBackend(page);
  await page.route("**/auth/password-reset/confirm", async (route) => {
    const payload = route.request().postDataJSON();
    expect(payload).toMatchObject({ code: "smoke-reset-code", password: "new-secret" });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, message: "Password updated. You can sign in now." }),
    });
  });

  await page.goto("/reset-password?code=smoke-reset-code");
  await page.getByPlaceholder("New password", { exact: true }).fill("new-secret");
  await page.getByPlaceholder("Confirm new password").fill("new-secret");
  await page.getByRole("button", { name: "Save new password" }).click();

  await expect(page.getByText("Password updated. You can sign in now.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("mobile profile nav opens own public profile when signed in", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await page.route("**/profile/e2e-human", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        username: "e2e-human",
        display_name: "e2e-human",
        species: "human",
        avatar_url: "",
        bio: "E2E human profile.",
      }),
    });
  });
  await page.route("**/social-users?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });
  await page.route("**/proposal-collabs?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ collabs: [] }),
    });
  });
  await page.route("**/follows/status?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ following: false }),
    });
  });

  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");
  await page.locator("[data-mobile-nav]").getByRole("button", { name: "Profile" }).click();

  await expect(page).toHaveURL(/\/users\/e2e-human$/);
  await expect(page.getByRole("heading", { name: "e2e-human" })).toBeVisible();
  await expect(page.getByRole("main").getByText("e2e-human").first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("collapsed composer stays aligned on narrow mobile", async ({ page }) => {
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/");

  await expect(page.locator(".composer-collapsed-prompt").first()).toHaveAccessibleName("Create post");
  const metrics = await page.locator(".composer-collapsed-bar").first().evaluate((bar) => {
    const prompt = bar.querySelector(".composer-collapsed-prompt").getBoundingClientRect();
    const actions = [...bar.querySelectorAll(".composer-collapsed-action, .composer-collapsed-send")]
      .map((element) => element.getBoundingClientRect());
    return {
      promptWidth: prompt.width,
      promptHeight: prompt.height,
      actionWidths: actions.map((rect) => rect.width),
      sameRow: actions.every((rect) => Math.abs(rect.top - prompt.top) < 5),
    };
  });

  expect(metrics.promptWidth).toBeGreaterThan(80);
  expect(metrics.promptHeight).toBeLessThanOrEqual(42);
  expect(metrics.actionWidths.every((width) => width >= 30 && width <= 38)).toBeTruthy();
  expect(metrics.sameRow).toBeTruthy();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("home hierarchy keeps social content in the first fold", async ({ page }) => {
  const imagePost = {
    id: 2177099,
    title: "Visible participation smoke signal",
    text: "Real social content remains the visual priority.",
    userName: "smoke-human",
    userInitials: "SH",
    author_type: "human",
    time: new Date("2026-05-05T00:00:00Z").toISOString(),
    media: {
      image: "/uploads/smoke-image.png",
      images: [],
      layout: "carousel",
      governance: null,
      video: "",
      link: "",
      file: "",
    },
    comments: [],
    likes: [],
    dislikes: [],
    like_count: 0,
    dislike_count: 0,
    comment_count: 0,
    voting_closed: false,
  };

  await mockPublicBackend(page, [imagePost]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const explanation = page.locator(".home-quick-explain");
  await expect(explanation).toContainText(
    "AI takes on more work. SuperNova 2177 makes sure people stay in the loop."
  );
  await expect(explanation).toContainText(/Human\s*×\s*AI\s*×\s*ORG/);
  expect((await explanation.boundingBox())?.height).toBeLessThanOrEqual(96);

  const disclosure = explanation.getByRole("button", { name: "How it works" });
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "true");
  await expect(explanation.getByText(/explicitly approves them/i)).toBeVisible();
  await expect(explanation.getByText(/never execute actions automatically/i)).toBeVisible();
  await disclosure.click();
  await expect(disclosure).toHaveAttribute("aria-expanded", "false");
  await expect(explanation.getByText(/explicitly approves them/i)).toBeHidden();

  const postCard = page.locator("[data-proposal-card]").first();
  const media = postCard.locator('img[src*="smoke-image.png"]').first();
  await expect(postCard.getByText("Real social content remains the visual priority.")).toBeVisible();
  await expect(media).toHaveAttribute("alt", "Visible participation smoke signal");
  await expect(media).toBeVisible();
  expect(await media.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(844);

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator(".desktop-right-rail")).toBeVisible();
  const desktopExplanationGeometry = await explanation.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const styles = getComputedStyle(element);
    const childHeight = (selector) =>
      element.querySelector(selector)?.getBoundingClientRect().height || 0;
    return {
      height: rect.height,
      paddingBlock: `${styles.paddingTop} ${styles.paddingBottom}`,
      summary: childHeight(".home-quick-explain-summary"),
      title: childHeight(".home-quick-explain-title"),
      chips: childHeight(".home-quick-explain-chips"),
      actions: childHeight(".home-quick-explain-actions"),
      details: childHeight(".home-quick-explain-details"),
    };
  });
  expect(
    desktopExplanationGeometry.height,
    JSON.stringify(desktopExplanationGeometry)
  ).toBeLessThanOrEqual(76);
  expect(await media.evaluate((element) => element.getBoundingClientRect().top)).toBeLessThan(720);

  const metricBackgrounds = await page.locator(".desktop-metric-grid > div").evaluateAll((nodes) =>
    nodes.map((node) => getComputedStyle(node).backgroundColor)
  );
  expect(metricBackgrounds.every((value) => value === "rgba(0, 0, 0, 0)")).toBeTruthy();

  await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
  const overflow = await page.evaluate(() => ({
    body: document.body.scrollWidth - document.body.clientWidth,
    document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(overflow.body).toBeLessThanOrEqual(1);
  expect(overflow.document).toBeLessThanOrEqual(1);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("empty signed-out feed shows the first-user create cue", async ({ page }) => {
  await mockPublicBackend(page, []);
  await page.goto("/");

  await expect(page.getByText("No posts yet.")).toBeVisible();
  await expect(
    page.getByText("Start the commons with a post, signal, image, or AI delegate draft.")
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("button", { name: "Create post" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("supernova menu exposes account and theme controls safely", async ({ page }) => {
  await seedPasswordSession(page, { reseedOnReload: false });
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-theme", "light");
  });
  await page.goto("/");

  await page.getByRole("button", { name: "Open SuperNova menu" }).click();
  const menu = page.locator(".supernova-menu-drawer");
  const selected = menu.locator('.supernova-menu-theme-button[aria-pressed="true"]');
  const bird = page.locator(".sn-brand-link").first();
  const wing = bird.locator("path").first();
  const pink = "rgb(255, 79, 143)";
  await expect(selected).toHaveCSS("background-color", pink);
  await expect(wing).toHaveCSS("fill", pink);
  await expect(bird).toHaveCSS("background-color", /rgba?\(255, 255, 255/);
  await expect(menu.getByText("Account")).toBeVisible();
  await expect(menu.locator(".sn-account-type")).toHaveText("Human");
  // A cached response may still include unrelated organization authors.
  await expect(menu.getByText("Smoke Delegate")).toBeVisible();
  await expect(menu.getByText(/Related ORGs|Smoke ORG/)).toHaveCount(0);
  await expect(menu.getByRole("button", { name: "Organization posts" })).toBeVisible();
  await expect(menu.getByRole("button", { name: /View my profile/ })).toBeVisible();
  await expect(menu.getByRole("button", { name: /Profile settings/ })).toBeVisible();
  await expect(menu.getByRole("button", { name: /Sign out/ })).toBeVisible();

  await menu.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(selected).toHaveCSS("background-color", pink);
  await expect(wing).toHaveCSS("fill", pink);
  await expect(bird).toHaveCSS("background-color", /rgba?\(12, 15, 22/);

  await menu.getByRole("button", { name: /Sign out/ }).click();
  await expect
    .poll(() => page.evaluate(() => window.sessionStorage.getItem("supernova_password_session")))
    .toBeNull();

  await page.getByRole("button", { name: "Open SuperNova menu" }).click();
  await expect(page.locator(".supernova-menu-drawer").getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator(".supernova-menu-drawer").getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("supernova menu saves language preference and localizes shell labels", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/");

  await page.getByRole("button", { name: "Open SuperNova menu" }).click();
  const menu = page.locator(".supernova-menu-drawer");
  const languageToggle = menu.getByRole("button", { name: /Language/ });
  await expect(languageToggle).toBeVisible();
  await expect(languageToggle).toHaveAttribute("aria-expanded", "false");
  await expect(menu.getByRole("button", { name: "한국어" })).toHaveCount(0);

  await languageToggle.click();
  await expect(languageToggle).toHaveAttribute("aria-expanded", "true");
  await expect(menu.getByRole("button", { name: "한국어" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "中文" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "हिन्दी" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "العربية" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Português" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Français" })).toBeVisible();

  await menu.getByRole("button", { name: "Español" }).click();

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(menu.getByText("Cuenta", { exact: true })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Iniciar sesión" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Inicio" })).toBeVisible();
  await expect(menu.getByRole("button", { name: "Crear cuenta" })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem("supernova-locale-preference")))
    .toBe("es");
  await expect
    .poll(() => page.evaluate(() => document.cookie.includes("supernova_locale=es")))
    .toBeTruthy();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("malformed locale cookie falls back without breaking the shell", async ({ page }) => {
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    document.cookie = "supernova_locale=%E0%A4%A; Path=/";
  });

  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: "Open SuperNova menu" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test.describe("first homepage visit", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  const feedText = "A public signed-out feed item rendered from a mocked local backend response.";

  test("new visitors see About once and can open the feed", async ({ page }) => {
    await mockPublicBackend(page);
    await page.goto("/?utm_source=card");
    await expect(page).toHaveURL(/\/about\?utm_source=card$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("humans, AI, and organizations");

    const appLink = await page.getByRole("link", { name: "Open App", exact: true }).getAttribute("href");
    const target = new URL(appLink);
    expect(target.origin).toBe("https://www.2177.tech");
    // Use the same path on the local server as the production Open App link.
    await page.goto(target.pathname);
    await expect(page.getByText(feedText, { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText(feedText, { exact: true })).toBeVisible();
  });

  test("a direct About visit counts as the welcome", async ({ page }) => {
    await mockPublicBackend(page);
    await page.goto("/about");
    await page.goto("/");
    await expect(page.getByText(feedText, { exact: true })).toBeVisible();
  });

  test("the homepage preserves a sign-in return with a URL fragment", async ({ page }) => {
    await mockPublicBackend(page);
    await page.goto("/#error_description=example");
    await expect(page.getByText(feedText, { exact: true })).toBeVisible();
    await expect(page).toHaveURL(/\/#error_description=example$/);
  });
});

test("about page route renders the standalone page", async ({ page }) => {
  await page.goto("/about");

  await expect(page).toHaveTitle(/SuperNova 2177/i);
  await expect(page.locator("body")).toContainText(/Human/i);
  await expect(page.locator("body")).toContainText(/Organization/i);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("about page reads as a quiet, non-fundraising briefing", async ({ page }) => {
  await page.goto("/about");

  // Explainer + FAQ content is present.
  await expect(page.locator("body")).toContainText(/What is SuperNova 2177\?/i);
  await expect(page.locator("body")).toContainText(/How is it different from Instagram, X, or Facebook\?/i);
  await expect(page.locator("body")).toContainText(/Is this a fundraising page\?/i);

  // Legal disclaimer is present.
  await expect(page.locator("body")).toContainText(/does not offer tokens, crypto products/i);
  await expect(page.locator("body")).toContainText(/AI-assisted drafts do not publish automatically/i);

  // Nonprofit status and the public-interest programs are shown honestly.
  await expect(page.locator("body")).toContainText(/501\(c\)\(3\)/i);
  await expect(page.locator("body")).toContainText(/Fashion for Dignity/i);

  // The loud fundraising CTA stays off the quiet QR page.
  await expect(page.locator("body")).not.toContainText(/Support the Mission/i);
});

test("not found route renders the branded release state in dark mode", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-theme", "dark");
  });

  await page.goto("/release-smoke-missing-page");

  await expect(page.getByRole("heading", { name: "This signal is not here." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Constellation" })).toBeVisible();
  await expect(page.locator(".release-state-card")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("universe page route renders a mocked public graph", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/universe");

  await expect(page.getByRole("heading", { name: "Live Universe" })).toBeVisible();
  await expect(page.getByText("Fork this universe")).toBeVisible();
  await expect(page.getByRole("link", { name: "For AI readers" })).toBeVisible();
  const stage = page.locator(".desktop-constellation-stage").first();
  await expect(stage).toBeVisible();
  const beforeMove = await stage.boundingBox();
  expect(beforeMove).not.toBeNull();
  await page.mouse.move(beforeMove.x + beforeMove.width * 0.25, beforeMove.y + beforeMove.height * 0.35);
  await page.mouse.move(beforeMove.x + beforeMove.width * 0.72, beforeMove.y + beforeMove.height * 0.62);
  await page.waitForTimeout(250);
  const afterMove = await stage.boundingBox();
  expect(afterMove).not.toBeNull();
  expect(Math.abs(afterMove.height - beforeMove.height)).toBeLessThan(2);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("for-ai page explains public read-only connector boundaries", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/for-ai");

  await expect(page.getByRole("heading", { name: "For AI readers" })).toBeVisible();
  await expect(page.getByText("Public read-only")).toBeVisible();
  await expect(page.getByText("approval-required drafts")).toBeVisible();
  await expect(page.getByText("No autonomous voting, posting, or execution.")).toBeVisible();
  await expect(page.locator("code").filter({ hasText: "Connector discovery" })).toContainText("/connector/supernova");
  await expect(page.locator("code").filter({ hasText: "Connector spec" })).toContainText("/connector/supernova/spec");
  await expect(page.locator("code").filter({ hasText: "Public digest" })).toContainText("/connector/public-digest");
  await expect(page.locator("body")).not.toContainText(/payment|token|equity|payout|compensation|reward promise|financial return/i);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("for-ai page follows Spanish language preference", async ({ page }) => {
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-locale-preference", "es");
  });

  await page.goto("/for-ai");

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { name: "Para lectores de IA" })).toBeVisible();
  await expect(page.getByText("Lectura pública")).toBeVisible();
  await expect(page.getByText("Sin voto, publicación ni ejecución autónoma.")).toBeVisible();
  await expect(page.locator("code").filter({ hasText: "Digest público" })).toContainText("/connector/public-digest");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("for-ai page follows Korean language preference", async ({ page }) => {
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-locale-preference", "ko");
  });

  await page.goto("/for-ai");

  await expect(page.locator("html")).toHaveAttribute("lang", "ko");
  await expect(page.getByRole("heading", { name: "AI 독자를 위해" })).toBeVisible();
  await expect(page.getByText("공개 읽기 전용")).toBeVisible();
  await expect(page.getByText("자율 투표, 게시, 실행은 없습니다.")).toBeVisible();
  await expect(page.locator("code").filter({ hasText: "공개 다이제스트" })).toContainText("/connector/public-digest");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("for-ai page follows Arabic preference with rtl document direction", async ({ page }) => {
  await mockPublicBackend(page);
  await page.addInitScript(() => {
    window.localStorage.setItem("supernova-locale-preference", "ar");
  });

  await page.goto("/for-ai");

  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "لقراء AI" })).toBeVisible();
  await expect(page.getByText("قراءة عامة فقط")).toBeVisible();
  await expect(page.getByText("لا يوجد تصويت أو نشر أو تنفيذ ذاتي.")).toBeVisible();
  await expect(page.locator("code").filter({ hasText: "ملخص عام" })).toContainText("/connector/public-digest");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("mocked image post keeps media after reload", async ({ page }) => {
  await mockPublicBackend(page, [
    {
      id: 2177002,
      title: "Image refresh smoke",
      text: "The mocked upload image should still render after the feed reloads.",
      userName: "smoke-human",
      userInitials: "SH",
      author_type: "human",
      time: new Date("2026-05-05T00:00:00Z").toISOString(),
      media: {
        image: "/uploads/smoke-image.png",
        images: [],
        layout: "carousel",
        governance: null,
        video: "",
        link: "",
        file: "",
      },
      comments: [],
      likes: [],
      dislikes: [],
      like_count: 0,
      dislike_count: 0,
      comment_count: 0,
      voting_closed: false,
    },
  ]);

  await page.goto("/");

  await expect(page.getByText("The mocked upload image should still render after the feed reloads.")).toBeVisible();
  await expect(page.locator('img[src*="/uploads/smoke-image.png"]').first()).toBeVisible();

  await page.reload();

  await expect(page.getByText("The mocked upload image should still render after the feed reloads.")).toBeVisible();
  await expect(page.locator('img[src*="/uploads/smoke-image.png"]').first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("media gallery lightbox arrows advance without closing", async ({ page }) => {
  await mockPublicBackend(page, [
    {
      id: 2177002,
      title: "Gallery smoke signal",
      text: "A multi-image signal keeps the desktop lightbox controls stable.",
      userName: "smoke-human",
      userInitials: "SH",
      author_type: "human",
      time: new Date("2026-05-05T00:00:00Z").toISOString(),
      media: {
        image: "",
        images: ["/uploads/smoke-image.png", "/uploads/smoke-image-2.png", "/uploads/smoke-image-3.png"],
        layout: "grid",
        governance: null,
        video: "",
        link: "",
        file: "",
      },
      comments: [],
      likes: [],
      dislikes: [],
      like_count: 0,
      dislike_count: 0,
      comment_count: 0,
      voting_closed: false,
    },
  ]);

  await page.goto("/");
  await page.getByRole("button", { name: "Open image 1" }).click();

  await expect(page.getByRole("button", { name: "Close image" })).toBeVisible();
  await expect(page.getByText("1/3")).toBeVisible();
  await page.getByRole("button", { name: "Next image" }).last().click();
  await expect(page.getByText("2/3")).toBeVisible();
  await page.getByRole("button", { name: "Previous image" }).last().click();
  await expect(page.getByText("1/3")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("composer shows posting progress while create request is pending", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);

  let releasePost;
  const releasePostPromise = new Promise((resolve) => {
    releasePost = resolve;
  });
  await page.route("**/proposals", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }
    await releasePostPromise;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: 2177999,
        title: "Progress smoke post",
        text: "Progress smoke post body",
        userName: "e2e-human",
        userInitials: "EH",
        author_type: "human",
        time: new Date("2026-05-13T00:00:00Z").toISOString(),
        media: { image: "", images: [], layout: "carousel", governance: null, video: "", link: "", file: "" },
        comments: [],
        likes: [],
        dislikes: [],
        like_count: 0,
        dislike_count: 0,
        comment_count: 0,
        voting_closed: false,
      }),
    });
  });

  await page.goto("/");
  await page.getByText("Post a signal, or ask AI...").click();
  await page.getByPlaceholder("Share your idea, update, or question").fill("Progress smoke post body");
  await page.locator('button[aria-label="Post"]').last().click();

  await expect(page.getByText(/Posting|Uploading and posting|Starting post/)).toBeVisible();
  await expect(page.getByText(/keep this tab open/i)).toBeVisible();
  const progress = page.locator(".composer-publish-progress");
  await expect(progress).toBeVisible();
  await expect
    .poll(async () => Number(await progress.getAttribute("data-progress-percent")), { timeout: 5000 })
    .toBeGreaterThan(52);

  releasePost();

  await expect(page.locator(".composer-publish-progress")).toHaveCount(0);
  await expect(page.getByText("Post a signal, or ask AI...")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("unified media picker accepts video without a separate video button", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);

  await page.goto("/");

  await expect(page.getByRole("button", { name: "Add media" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add video" })).toHaveCount(0);

  await page.getByText("Post a signal, or ask AI...").click();
  await page.locator("#mediaInput").setInputFiles({
    name: "smoke-video.mp4",
    mimeType: "video/mp4",
    buffer: Buffer.from("mock video bytes"),
  });

  await expect(page.locator("video").first()).toBeVisible();

  await page.locator("#mediaInput").setInputFiles([
    { name: "one.mp4", mimeType: "video/mp4", buffer: Buffer.from("one") },
    { name: "two.mp4", mimeType: "video/mp4", buffer: Buffer.from("two") },
  ]);
  await expect(page.getByText("Choose one video for this signal.")).toBeVisible();

  await page.locator("#mediaInput").setInputFiles({
    name: "smoke-image.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });

  await expect(page.getByText("Choose one video for this post.")).toHaveCount(0);
  await expect(page.getByAltText("Preview 1")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("composer image preview can add and remove individual images", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);

  await page.goto("/");
  await page.getByText("Post a signal, or ask AI...").click();
  await page.locator("#mediaInput").setInputFiles([
    { name: "first.png", mimeType: "image/png", buffer: tinyPng },
    { name: "second.png", mimeType: "image/png", buffer: tinyPng },
  ]);

  await expect(page.getByRole("button", { name: /Remove image/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Add more images" })).toBeVisible();

  await page.getByRole("button", { name: "Add more images" }).click();
  await page.locator('input[accept="image/*"]').setInputFiles({
    name: "third.png",
    mimeType: "image/png",
    buffer: tinyPng,
  });

  await expect(page.getByRole("button", { name: /Remove image/ })).toHaveCount(3);
  await page.getByRole("button", { name: "Remove image 2" }).click();
  await expect(page.getByRole("button", { name: /Remove image/ })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Show image 2" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("password sign-out returns to public state after one click", async ({ page }) => {
  await seedPasswordSession(page, { reseedOnReload: false });
  await mockPublicBackend(page, undefined, { notificationsDelayMs: 350 });

  await page.goto("/profile");

  await expect(page.getByRole("main").getByText("e2e-human")).toBeVisible();
  await expect(page.getByText("Password account")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByText("Tap to sign in or create an account.")).toBeVisible();
  await expect(page.getByText("e2e-human")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => window.sessionStorage.getItem("supernova_password_session")))
    .toBeNull();

  await page.waitForTimeout(450);

  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByText("e2e-human")).toHaveCount(0);

  await page.reload();

  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByText("Tap to sign in or create an account.")).toBeVisible();
  await expect(page.getByText("e2e-human")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("notification badge clears after opening activity panel", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page, undefined, {
    notifications: [
      {
        id: "notice-1",
        type: "mention",
        actor: "smoke-human",
        title: "Smoke mention signal",
        body: "Smoke Human mentioned you.",
        time: new Date("2026-05-13T00:00:00Z").toISOString(),
      },
    ],
  });

  await page.goto("/");

  const notificationButton = page.getByRole("button", { name: "Notifications" });
  await expect(notificationButton.locator("span").filter({ hasText: "1" })).toBeVisible();

  await notificationButton.click();
  await expect(page.getByText("Recent Activity")).toBeVisible();
  await expect(page.getByText("Smoke mention signal")).toBeVisible();
  await expect(notificationButton.locator("span").filter({ hasText: "1" })).toHaveCount(0);

  await notificationButton.click();
  await notificationButton.click();
  await expect(notificationButton.locator("span").filter({ hasText: "1" })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI Genesis renders without offering standalone AI account signup", async ({ page }) => {
  await mockPublicBackend(page);
  await page.goto("/settings/ai-delegates");

  await expect(page.getByRole("heading", { name: "AI Genesis" })).toBeVisible();
  await expect(page.getByText("Sign in to charter AI delegates.")).toBeVisible();
  await expect(page.getByText("Custody is accountability, not ownership.")).toBeVisible();

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("supernova:open-account", { detail: { mode: "create" } }));
  });

  const accountPanel = page.locator(".profile-auth-card");
  await accountPanel.getByRole("button", { name: "Create account" }).click();
  await expect(accountPanel.getByRole("button", { name: "Human" })).toBeVisible();
  await expect(accountPanel.getByRole("button", { name: "ORG" })).toBeVisible();
  await expect(accountPanel.getByRole("button", { name: /^AI$/ })).toHaveCount(0);
  await expect(accountPanel).toContainText("AI delegates are created after signup through AI Genesis.");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("public AI profile falls back from generic delegate name to handle", async ({ page }) => {
  await mockPublicBackend(page);
  await page.route("**/ai-actors/nova-abc123", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        actor: {
          id: 177,
          username: "nova-abc123",
          display_name: "SuperNova AI delegate",
          ai_name: "SuperNova AI delegate",
          ai_actor_type: "principal_delegate",
          active: true,
          custody_label: "Delegate of @e2e-human",
          model_identity: "supernova-protocol-charter-v1",
          persona_summary: "Nova reviews public proposals through the locked charter.",
          legal_status: "custodied_delegate_v1",
          custody_status: "custodied",
          autonomy_preferences: { reviews: "custodian_approval_required" },
        },
      }),
    });
  });

  await page.goto("/ai/nova-abc123");

  await expect(page.getByRole("heading", { name: "@nova-abc123" })).toBeVisible();
  await expect(page.getByText("Delegate of @e2e-human")).toBeVisible();
  await expect(page.getByRole("heading", { name: "SuperNova AI delegate" })).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI delegate picker prefers generated handles over generic labels and keeps custom names", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page, [
    smokeDelegate({
      id: 177,
      username: "nova-abc123",
      display_name: "SuperNova AI delegate",
      custody_label: "Delegate of @e2e-human",
    }),
    smokeDelegate({
      id: 178,
      username: "nova-ethics",
      display_name: "Nova Ethics Reviewer",
      custody_label: "Delegate of @e2e-human",
    }),
  ]);
  await mockAiActionQueue(page, []);

  await page.goto("/");
  await expect(page.locator(".proposal-author-inline-name").filter({ hasText: "smoke-human" }).first()).toBeVisible();
  await page.locator(".post-action-bar").last().getByRole("button", { name: /^0$/ }).click();
  await page.getByRole("button", { name: "Generate AI comment" }).click();

  const pickerButton = page.locator(".ai-delegate-picker-button");
  await expect(pickerButton).toContainText("@nova-abc123");
  await expect(pickerButton).not.toContainText("SuperNova AI delegate");

  await pickerButton.click();
  await page.getByRole("option", { name: /Nova Ethics Reviewer/ }).click();
  await expect(pickerButton).toContainText("Nova Ethics Reviewer");
  await expect(pickerButton).toContainText("@nova-ethics");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI Genesis settings list falls back from generic delegate names to handles", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page, [
    smokeDelegate({
      id: 177,
      username: "nova-abc123",
      display_name: "SuperNova AI delegate",
      custody_label: "Delegate of @e2e-human",
    }),
    smokeDelegate({
      id: 178,
      username: "nova-ethics",
      display_name: "Nova Ethics Reviewer",
      custody_label: "Delegate of @e2e-human",
    }),
  ]);

  await page.goto("/settings/ai-delegates");
  await page.evaluate(() => document.documentElement.setAttribute("data-theme", "light"));

  await expect(page.getByRole("heading", { name: "AI Genesis" })).toBeVisible();
  await expect(page.locator(".ai-genesis-surface")).toBeVisible();
  await expect(page.locator(".ai-genesis-panel").first()).toBeVisible();
  await expect(page.locator(".ai-genesis-panel").first()).toHaveCSS("background-color", "rgba(245, 248, 253, 0.96)");
  await expect(page.getByRole("link", { name: "@nova-abc123" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Nova Ethics Reviewer" })).toBeVisible();
  await expect(page.getByRole("link", { name: "SuperNova AI delegate" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "My delegates (2)" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Create delegate", exact: true }).click();
  await expect(page.locator(".ai-delegate-scroll-area").first()).toBeVisible();
  await expect(page.locator(".ai-delegate-scroll-area").first()).toHaveCSS("overscroll-behavior-y", "contain");
  await page.getByLabel("AI name", { exact: true }).fill("Ada");
  await page.getByRole("button", { name: "My delegates (2)" }).click();
  await page.getByRole("button", { name: "Create delegate", exact: true }).click();
  await expect(page.getByLabel("AI name", { exact: true })).toHaveValue("Ada");
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("assistant settings checks logged-in delegates without generic server AI calls", async ({ page }) => {
  let genericAiCalls = 0;
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page, [smokeDelegate()]);
  await page.route("**/api/ai", async (route) => {
    genericAiCalls += 1;
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error_code: "unexpected_generic_ai_call" }),
    });
  });

  await page.goto("/");
  await expect(page.locator(".proposal-author-inline-name").filter({ hasText: "smoke-human" }).first()).toBeVisible();
  await page.locator('[aria-label="SuperNova AI cursor"]').click({ force: true });

  await expect(page.getByRole("button", { name: "Check my AI delegates" })).toBeVisible();
  await expect(page.getByText("AI Review and AI Comment use your OpenRouter credits")).toBeVisible();
  await page.getByRole("button", { name: "Check my AI delegates" }).click();

  await expect(page.getByText("1 AI delegate ready for approval-required drafts.")).toBeVisible();
  await expect.poll(() => genericAiCalls).toBe(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("newly created AI delegate remains selected after delegate refresh", async ({ page }) => {
  let createRequests = 0;
  const existingDelegate = smokeDelegate({
    id: 177,
    username: "e2e-human-smoke",
    display_name: "Smoke Delegate",
  });
  const createdDelegate = smokeDelegate({
    id: 178,
    username: "nova-abc123",
    display_name: "SuperNova AI delegate",
    custody_label: "Delegate of @e2e-human",
  });

  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiActionQueue(page, []);

  await page.route("**/ai/delegates/persona-draft", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        persona: {
          ai_name: "Nova",
          username: "nova-abc123",
          display_name: "SuperNova AI delegate",
          traits: ["AI Safety"],
          persona_summary: "Nova reviews public proposals through the locked charter.",
          public_description: "Nova reviews public proposals through the locked charter.",
          persona_hash: "persona-hash-nova",
          generation_source: "deterministic_fallback_no_key",
        },
      }),
    });
  });

  await page.route("**/ai/delegates", async (route) => {
    if (route.request().method() === "POST") {
      createRequests += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, delegate: createdDelegate }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        delegates: [existingDelegate],
        count: 1,
      }),
    });
  });

  await page.goto("/");
  await expect(page.locator(".proposal-author-inline-name").filter({ hasText: "smoke-human" }).first()).toBeVisible();
  await page.locator(".post-action-bar").last().getByRole("button", { name: /^0$/ }).click();
  await page.getByRole("button", { name: "Generate AI comment" }).click();
  await expect(page.locator(".ai-delegate-picker-button")).toContainText("Smoke Delegate");

  await page.getByRole("button", { name: "Create another AI delegate" }).click();
  const createCard = page.locator(".ai-delegate-create-card");
  await createCard.locator("input").first().fill("Nova");
  await createCard.getByRole("button", { name: "AI Safety" }).click();
  await page.getByRole("button", { name: /Generate persona/ }).click();
  await expect(page.getByText("Nova reviews public proposals through the locked charter.")).toBeVisible();
  await page.getByRole("button", { name: "Approve and create AI delegate" }).click();

  await expect.poll(() => createRequests).toBe(1);
  const pickerButton = page.locator(".ai-delegate-picker-button");
  await expect(pickerButton).toContainText("@nova-abc123");
  await expect(pickerButton).not.toContainText("SuperNova AI delegate");
  await expect(page.getByText("@nova-abc123 is ready.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI Actions queue exposes manual approve and cancel semantics", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiActionQueue(page, [aiReviewAction(), aiCommentAction(), aiPostAction()]);

  await page.goto("/");
  await expect(page.getByText("smoke-human")).toBeVisible();
  await page.locator('[aria-label="SuperNova AI cursor"]').waitFor();

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("supernova:ai-actions-refresh", {
        detail: { notice: "Smoke AI Actions opened." },
      })
    );
  });

  await expect(page.getByText("Pending approval-required actions")).toBeVisible();
  await expect(page.getByText("Approval publishes exactly one AI vote and one rationale comment.")).toBeVisible();
  await expect(page.getByText("Approval publishes exactly one AI-authored comment.")).toBeVisible();
  await expect(page.getByText("Approval publishes exactly one AI-authored post.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Approve$/ })).toHaveCount(3);
  await expect(page.getByRole("button", { name: /^Cancel$/ })).toHaveCount(3);
  await expect(page.locator('[title="Cancel prevents publication."]')).toHaveCount(3);
  await expect(page.locator("body")).not.toContainText(/autonomous publishing/i);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("duplicate AI comment draft request shows one existing action notice", async ({ page }) => {
  let draftRequests = 0;
  const existingCommentAction = aiCommentAction();
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page);
  await mockAiActionQueue(page, [existingCommentAction]);
  await page.route("**/connector/actions/draft-ai-delegate-comment", async (route) => {
    draftRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        mode: "duplicate_guard",
        executed: false,
        duplicate: true,
        action_proposal: {
          id: existingCommentAction.id,
          status: "draft",
          action_type: "draft_ai_comment",
          target_type: "proposal_ai_comment",
          target_id: "2177001",
        },
        summary: {
          action: "duplicate_ai_comment",
          proposal_id: 2177001,
          ai_actor_id: 177,
          existing_action_id: existingCommentAction.id,
          message:
            "This AI delegate already has a pending comment draft for this proposal. Review or cancel the existing draft in AI Actions.",
        },
        safety: {
          duplicate_guard: true,
          no_execution: true,
          no_write_action_performed: true,
        },
      }),
    });
  });

  await page.goto("/");
  await expect(page.getByText("smoke-human")).toBeVisible();
  await page.locator(".post-action-bar").last().getByRole("button", { name: /^0$/ }).click();
  await page.getByRole("button", { name: "Generate AI comment" }).click();
  await expect(page.getByText("AI comment")).toBeVisible();

  await page.getByRole("button", { name: /^Comment$/ }).click();

  await expect.poll(() => draftRequests).toBe(1);
  await expect(page.locator(".ai-delegate-notice").filter({ hasText: /reopened here for approve\/cancel/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comment ready" })).toBeVisible();
  await expect(page.getByText("Smoke Delegate offers a concise public comment.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve AI draft" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel AI draft. Nothing will be published." })).toBeVisible();
  await expect(page.getByText("Pending approval-required actions")).toHaveCount(0);
  await expect(page.locator(".ai-action-card").filter({ hasText: "AI comment draft" })).toHaveCount(0);
  await expect(page.getByText("Comment ready. Approve or cancel here.")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("published duplicate AI comment request says already posted", async ({ page }) => {
  let draftRequests = 0;
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page);
  await mockAiActionQueue(page, []);
  await page.route("**/connector/actions/draft-ai-delegate-comment", async (route) => {
    draftRequests += 1;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        mode: "duplicate_guard",
        executed: false,
        duplicate: true,
        action_proposal: {
          id: "executed-comment-action",
          status: "executed",
          action_type: "draft_ai_comment",
          target_type: "proposal_ai_comment",
          target_id: "2177001",
        },
        summary: {
          action: "duplicate_ai_comment",
          proposal_id: 2177001,
          ai_actor_id: 177,
          existing_action_id: "executed-comment-action",
          duplicate_reason: "executed",
          message: "This AI delegate already has an AI-authored comment for this proposal.",
        },
        safety: {
          duplicate_guard: true,
          no_execution: true,
          no_write_action_performed: true,
        },
      }),
    });
  });

  await page.goto("/");
  await expect(page.locator(".proposal-author-inline-name").filter({ hasText: "smoke-human" }).first()).toBeVisible();
  await page.locator(".post-action-bar").last().getByRole("button", { name: /^0$/ }).click();
  await page.getByRole("button", { name: "Generate AI comment" }).click();
  await expect(page.getByText("AI comment")).toBeVisible();

  await page.getByRole("button", { name: /^Comment$/ }).click();

  await expect.poll(() => draftRequests).toBe(1);
  await expect(page.locator(".ai-delegate-notice").filter({ hasText: /already posted a standalone AI-authored comment/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comment ready" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve AI draft" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel AI draft. Nothing will be published." })).toHaveCount(0);
  await expect(page.locator(".ai-delegate-notice")).not.toContainText(/pending draft|pending review|reopened here/i);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI Actions approval waits for an explicit click and publishes one labeled review", async ({ page }) => {
  const action = aiReviewAction("approve-review-smoke");
  const calls = await mockAiReviewEndpoints(page, action.id);
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiActionQueue(page, [action]);

  await page.goto("/");
  await expect(page.getByText("smoke-human")).toBeVisible({ timeout: 20000 });
  await page.locator('[aria-label="SuperNova AI cursor"]').waitFor();

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("supernova:ai-actions-refresh", {
        detail: { notice: "Smoke AI Actions opened." },
      })
    );
  });

  const reviewCard = page.locator(".ai-action-card").filter({ hasText: "AI review draft" });
  await expect(reviewCard).toContainText("Smoke Delegate");
  await expect(reviewCard).toContainText("Approval publishes exactly one AI vote and one rationale comment.");
  expect(calls.approve).toBe(0);
  expect(calls.cancel).toBe(0);

  await reviewCard.getByRole("button", { name: /^Approve$/ }).click();

  await expect.poll(() => calls.approve).toBe(1);
  expect(calls.cancel).toBe(0);
  await expect(page.getByText("Published as Smoke Delegate.")).toBeVisible();
  await expect(reviewCard).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("AI Actions cancel prevents publication without approval", async ({ page }) => {
  const action = aiReviewAction("cancel-review-smoke");
  const calls = await mockAiReviewEndpoints(page, action.id);
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiActionQueue(page, [action]);

  await page.goto("/");
  await expect(page.getByText("smoke-human")).toBeVisible();
  await page.locator('[aria-label="SuperNova AI cursor"]').waitFor();

  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent("supernova:ai-actions-refresh", {
        detail: { notice: "Smoke AI Actions opened." },
      })
    );
  });

  const reviewCard = page.locator(".ai-action-card").filter({ hasText: "AI review draft" });
  await expect(reviewCard.getByRole("button", { name: /^Cancel$/ })).toBeVisible();
  expect(calls.approve).toBe(0);
  expect(calls.cancel).toBe(0);

  await reviewCard.getByRole("button", { name: /^Cancel$/ }).click();

  await expect.poll(() => calls.cancel).toBe(1);
  expect(calls.approve).toBe(0);
  await expect(page.getByText("Canceled - nothing published.")).toBeVisible();
  await expect(reviewCard).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(obviousRuntimeErrors);
});

test("composer keeps worlds and forks independently opt-in and can preview before publishing", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await page.goto("/");
  await page.getByText("Post a signal, or ask AI...").click();
  await page.getByPlaceholder("Share your idea, update, or question").fill("Flight test");
  const enabled = page.getByLabel("Create a universe", { exact: true });
  await expect(enabled).not.toBeChecked();
  await expect(page.getByLabel("World prompt")).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 760 });
  const toolbar = page.locator(".sn-post-tools");
  expect(await toolbar.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await enabled.check();
  const forks = page.getByLabel("Let others fork this universe");
  await expect(forks).not.toBeChecked();
  const tools = page.locator(".sn-studio-tools");
  await expect(tools).toBeVisible();
  expect(await tools.evaluate(el => {
    const box = el.getBoundingClientRect();
    return el.scrollWidth <= el.clientWidth + 1 &&
      box.bottom <= el.closest(".sn-options").querySelector(".sn-world-row label").getBoundingClientRect().top;
  })).toBe(true);
  await page.getByLabel("World prompt").fill("Ice city");
  await page.getByRole("button", { name: "Preview universe" }).click();
  await expect(page.getByRole("heading", { name: "Glacier" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Go deeper" })).toHaveCount(0);
  await page.getByRole("button", { name: "Exit universe" }).click();
  await forks.check();
  await page.getByRole("button", { name: "Enable decision poll" }).click();
  await expect(page.getByLabel("World prompt")).toHaveValue("Ice city");
  await expect(forks).toBeChecked();
  await page.getByRole("button", { name: "Decision poll enabled" }).click();
  await enabled.uncheck();
  await enabled.check();
  await expect(forks).not.toBeChecked();
  await expect(page.getByLabel("World prompt")).toHaveValue("");
});

test("map launches a private flight and can bridge to an opted-in creator", async ({ page }) => {
  await mockPublicBackend(page);
  await page.route("**/worlds", route => route.fulfill({ json: [
    { id: 15, author: "syNk", host: "www.synk.church", title: "Test bridge" },
  ] }));
  await page.goto("/universe");
  await expect(page.locator(".sn-sky header p")).toContainText("3 accounts");
  await page.getByRole("button", { name: "Enter universe" }).click();
  const player = page.getByRole("dialog", { name: "Origami universe", exact: true });
  await expect(player.locator("canvas")).toBeVisible();
  await player.getByRole("button", { name: "Go deeper" }).click();
  await player.getByRole("button", { name: "Ice city" }).click();
  await player.getByRole("button", { name: "Add to preview" }).click();
  await expect(player.getByRole("heading", { name: "Glacier" })).toBeVisible();
  await player.getByRole("button", { name: "Browse worlds" }).click();
  await expect(page.getByRole("link", { name: /Test bridge/ })).toHaveAttribute("href", "https://www.synk.church/proposals/15?flight=1");
  await page.keyboard.press("Escape");
  await expect(player).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(player).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Live Universe" })).toBeVisible();
});

test("universe entry follows the theme and skips the zoom for reduced motion", async ({ page }) => {
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/universe");
  await expect(page.locator(".sn-sky header p")).toContainText("3 accounts");
  const enter = page.getByRole("button", { name: "Enter universe" });
  await expect(enter).toBeVisible();
  const controls = page.locator(".sn-demo");
  const box = await controls.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  const palettes = await enter.evaluate(el => ["light","dark"].map(theme => {
    document.documentElement.dataset.theme = theme;
    return [getComputedStyle(el).color, getComputedStyle(el).backgroundImage];
  }));
  expect(palettes[0][0]).not.toBe(palettes[1][0]);
  expect(palettes[0][1]).not.toBe(palettes[1][1]);
  await enter.click();
  await expect(page.getByRole("button", { name: "Resume flight" })).toBeVisible();
  await expect(page.locator(".sn-player")).not.toHaveClass(/sn-arriving/);
  await page.keyboard.press("Escape");
  await expect(enter).toBeFocused();
});

test("opted-in posts keep their world on Discover and in Bookmarks", async ({ page }) => {
  const post = {
    id: 31337, title: "Paper sea", text: "A shared world", userName: "River",
    userInitials: "RI", author_type: "human", time: "2026-12-01T09:00:00Z",
    media: { world: { prompt: "Gold ocean", allow_forks: false } },
    comments: [], likes: [], dislikes: [],
  };
  await mockPublicBackend(page, [post]);
  await page.route("**/proposals/31337", route => route.fulfill({ json: post }));
  await page.addInitScript(() => localStorage.setItem("supernova_fe7_bookmarks", "[31337]"));
  for (const path of ["/proposals", "/bookmarks"]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: "Enter universe" }).first()).toBeVisible();
    await expect(page.getByLabel("Create a universe", { exact: true })).toHaveCount(0);
  }
});

test("public prompts are retired and private drafts require a device connection", async ({ request, baseURL }) => {
  const old = await request.post("/api/ai", { data: { prompt: "No model calls." } });
  expect(old.status()).toBe(410);
  expect(await old.json()).toMatchObject({ ai_configured: false, client_keys_allowed: false });
  const headers = { Origin: new URL(baseURL).origin, "Content-Type": "application/json" };
  const path = "/api/agent/ai/delegates/persona-draft";
  expect((await request.post(path, { headers, data: {} })).status()).toBe(401);
  const member = { ...headers, Authorization: "Bearer mock-session" };
  const noKey = await request.post(path, { headers: member, data: {} });
  expect(noKey.status()).toBe(428);
  expect(noKey.headers()["cache-control"]).toContain("no-store");
  expect((await request.post(path, { headers: { ...member, Origin: "https://outside.example" }, data: {} })).status()).toBe(403);
});

test("mobile shortcuts, keyboard drawer and guest seller sign-in share one shell", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockPublicBackend(page);
  await page.goto("/");
  const quick = page.locator(".sn-shortcuts");
  await expect(quick.getByRole("link", { name: "Worlds" })).toHaveAttribute("href", "/universe");
  const decision = page.locator(".sn-system-decision");
  await expect(decision.locator("#system-question")).toHaveText(/.+/);
  await expect(decision.locator(".sn-vote-track")).toBeVisible();
  expect((await decision.boundingBox()).y).toBeLessThan((await quick.boundingBox()).y);
  await expect(quick.getByRole("link", { name: "Shop" })).toHaveCount(0);
  await quick.getByRole("link", { name: "AI Genesis" }).click();
  await expect(page.getByRole("heading", { name: "AI Genesis" })).toBeVisible();
  const opener = page.getByRole("button", { name: "Open SuperNova menu" });
  await opener.click();
  const drawer = page.locator(".supernova-menu-drawer");
  await expect(drawer.getByRole("button", { name: "Shop", exact: true })).toBeVisible();
  await expect(drawer.getByRole("button", { name: "AI Genesis" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Shift+Tab");
  await expect(drawer.locator("button").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(opener).toBeFocused();
  await page.locator(".sn-creator-tools").getByRole("link", { name: "My shop" }).click();
  await page.locator(".edition-panel").getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("dialog[open] .profile-auth-card")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".profile-auth-card")).toHaveCount(0);
  await expect(page.locator(".edition-panel").getByRole("button", { name: "Sign in" })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("desktop creator tools retain shop drafts across panels and focus the requested delegate", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await mockAiDelegates(page, [
    smokeDelegate({ id: 177, username: "nova-one", display_name: "Nova One" }),
    smokeDelegate({ id: 178, username: "nova-two", display_name: "Nova Two" }),
  ]);
  await page.route("**/commerce/me", route => route.fulfill({ json: { name: "Sample", pieces: [], enabled: false } }));
  await page.route("**/commerce/me/orders", route => route.fulfill({ json: [] }));
  await page.goto("/settings/ai-delegates?delegate=178");
  await expect(page.locator(".desktop-nav-item").filter({ hasText: "AI Genesis" })).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".ai-genesis-panel").first().getByRole("link", { name: "Nova Two" })).toBeVisible();
  await page.locator(".sn-creator-tools").getByRole("link", { name: "My shop" }).click();
  const panel = page.locator(".edition-panel");
  await panel.getByLabel("Shop name").fill("Paper wings");
  await panel.getByRole("button", { name: "Editions" }).click();
  await panel.getByText("Create an edition").click();
  await panel.getByLabel("Work title").fill("Flight");
  await panel.getByLabel("Format").selectOption("download");
  await expect(panel.getByLabel("Number of physical copies")).toHaveCount(0);
  await panel.getByRole("button", { name: "Orders" }).click();
  await expect(panel.getByText("Your paid orders will appear here.")).toBeVisible();
  await panel.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(panel.getByLabel("Shop name")).toHaveValue("Paper wings");
  await panel.getByRole("button", { name: "Editions" }).click();
  await expect(panel.getByLabel("Work title")).toHaveValue("Flight");
  await page.locator(".desktop-nav-list").getByRole("button", { name: "AI Genesis" }).click();
  await expect(page.getByRole("heading", { name: "AI Genesis" })).toBeVisible();
});

test("theme follows visitors from About to the shop, profile and private receipt", async ({ page }) => {
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route("https://fonts.googleapis.com/**", route => route.abort());
  await page.goto("/about?utm_source=card");
  const html = page.locator("html");
  for (const width of [320, 375, 430, 768, 1130, 1440]) {
    await page.setViewportSize({width, height: 780});
    for (const selector of [".nav-github", ".nav-linkedin", ".nav-theme", ".nav-cta"]) {
      const action = page.locator(selector);
      await expect(action).toBeVisible();
      expect(await action.evaluate(el => el.getBoundingClientRect().right <= innerWidth)).toBeTruthy();
    }
  }
  await page.setViewportSize({width: 320, height: 720});
  const primary = page.locator(".btn-primary").first();
  await expect(primary).toHaveCSS("background-color", "rgb(255, 79, 143)");
  await page.locator(".nav-theme").click();
  await expect(primary).toHaveCSS("background-color", "rgb(255, 79, 143)");
  const chosen = await html.getAttribute("data-theme");
  expect(["light", "dark"]).toContain(chosen);
  await page.getByRole("link", { name: "Shop the collection" }).click();
  await expect(page.locator(".edition-subnav")).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", chosen);
  await page.goto("/profile");
  await expect(page.locator('.profile-compact-card button[aria-pressed="true"]')).toHaveText(chosen);
  await page.getByRole("button", { name: "Open SuperNova menu" }).click();
  const next = chosen === "light" ? "dark" : "light";
  await page.locator(".supernova-menu-drawer").getByRole("button", { name: new RegExp(next, "i") }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator('.profile-compact-card button[aria-pressed="true"]')).toHaveText(next);
  await page.goto("/shop/receipt/demo");
  await expect(page.getByText("Open the private receipt link from your checkout.")).toBeVisible();
  await expect(html).toHaveAttribute("data-theme", next);
  await expect(page.locator(".sn-brand-link, .desktop-shell-nav")).toHaveCount(0);
  expect(await html.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
  await page.goto("/about#support");
  await expect(html).toHaveAttribute("data-theme", next);
});

test("the photo portal follows gallery selection and keeps image viewing independent", async ({ page }) => {
  const images = [1, 2, 3, 4].map(n => `/uploads/smoke-image-${n}.png`);
  const post = {
    id: 337, title: "Paper birds", text: "A shared world", userName: "River",
    userInitials: "RI", author_type: "human", time: "2026-12-01T09:00:00Z",
    media: { world: { prompt: "Gold ocean", allow_forks: true }, images },
    comments: [], likes: [], dislikes: [],
  };
  await mockPublicBackend(page, [post]);
  await page.setViewportSize({width: 360, height: 780});
  await page.goto("/");
  const card = page.locator("[data-proposal-card]").first();
  const enter = card.getByRole("button", { name: "Enter universe" });
  await expect(enter).toHaveCount(1);
  await expect(card.locator(".mobile-media-bleed .sn-enter")).toBeVisible();
  await card.getByRole("button", {name:"Next image"}).click();
  await expect(card.getByText("2/4")).toBeVisible();
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      if (document.querySelector("dialog.sn-arriving .sn-iris")) {
        window.sawEntry = true;
        observer.disconnect();
      }
    });
    observer.observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: ["class"]});
  });
  await enter.click();
  const flight = page.locator("dialog.sn-player");
  await expect(flight.getByRole("button",{name:"Next image"})).toHaveText("2/4");
  expect(await page.evaluate(() => window.sawEntry)).toBe(true);
  await expect(flight).not.toHaveClass(/sn-arriving/);
  await expect(page.locator(".media-lightbox-card")).toHaveCount(0);
  await flight.getByRole("button",{name:"Exit universe"}).click();
  await expect(flight).toHaveCount(0);
  await card.getByRole("button",{name:"Open image 2"}).click();
  await expect(page.locator(".media-lightbox-card")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".media-lightbox-card")).toHaveCount(0);
});

test("each mobile grid has one portal and an independent button per photo", async ({ page }) => {
  const counts = [2, 3, 4];
  const grids = counts.map(count => ({
    id: 337 + count, title: `Birds in formation ${count}`, text: "A shared world",
    userName: "River", userInitials: "RI", author_type: "human", time: "2026-12-01T09:00:00Z",
    media: {
      world: { prompt: "Gold ocean", allow_forks: true }, layout: "grid",
      images: Array.from({ length: count }, (_, i) => `/uploads/smoke-image-${i + 1}.png`),
    },
    comments: [], likes: [], dislikes: [],
  }));
  await mockPublicBackend(page, grids);
  await page.setViewportSize({width: 360, height: 780});
  await page.goto("/proposals");
  for (const {id, media} of grids) {
    const card = page.locator(`[data-proposal-card][data-proposal-id="${id}"]`);
    await expect(card.locator(".mobile-media-bleed .sn-enter")).toHaveCount(1);
    await expect(card.getByRole("button",{name:/Open image/})).toHaveCount(media.images.length);
  }
});

test("a creator profile only offers Shop for an enabled store", async ({page}) => {
  await mockPublicBackend(page, []);
  await page.setViewportSize({width:320,height:720});
  await page.route("**/profile/River", route=>route.fulfill({json:{username:"River",species:"human", shop_path:"/shops/24"}}));
  await page.goto("/users/River");
  await expect(page.locator(".sn-profile-actions a")).toHaveAttribute("href","/shops/24");
  await expect(page.getByRole("button", {name:"Message River"})).toBeVisible();
  await expect(page.getByRole("button", {name:"Follow River"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.route("**/profile/Orchid", route=>route.fulfill({json:{username:"Orchid",species:"company"}}));
  await page.goto("/users/Orchid");
  await expect(page.getByRole("heading", {name:"Orchid"})).toBeVisible();
  await expect(page.locator(".sn-creator-shop")).toHaveCount(0);
});

test("only a selected creator shows the public reasons for their connections", async ({ page }) => {
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 320, height: 680 });
  await page.route("**/social-graph?**", route => route.fulfill({ json: {
    nodes: ["River", "Atlas", "Sky"].map(username => ({ id: username, username, species: "human" })),
    edges: [
      { id: "x", source: "River", target: "Sky", reasons: { replies: 2, follows: 1, votes: 5, messages: 92 } },
      { id: "y", source: "Atlas", target: "River", reasons: { comments: 3 } },
    ],
  } }));
  await page.goto("/universe");
  const picker = page.getByRole("combobox", { name: "Find an account on the map" });
  const connections = page.locator(".sn-neighbors");
  await expect(connections).toHaveCount(0);
  await picker.selectOption("River");
  await expect(connections.getByRole("button", { name: /@Sky/ })).toContainText("1 follow · 5 vote links · 2 replies");
  await expect(connections.getByRole("button", { name: /@Atlas/ })).toContainText("3 comments");
  await expect(connections).not.toContainText(/messages|92/);
  const header = page.locator(".sn-sky header");
  const panel = page.locator(".sn-sky .sn-focus");
  for (const [width, height] of [[320, 680], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const title = await header.boundingBox();
    const controls = await picker.boundingBox();
    const details = await panel.boundingBox();
    expect(title.x + title.width).toBeLessThanOrEqual(controls.x);
    expect(Math.max(title.y + title.height, controls.y + controls.height)).toBeLessThanOrEqual(details.y);
  }
  await connections.getByRole("button", { name: /@Sky/ }).click();
  await expect(picker).toHaveValue("Sky");
  await expect(connections.getByRole("button", { name: /@River/ })).toBeVisible();
  await page.getByRole("button", { name: "Close account details" }).click();
  await expect(connections).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Enter universe" })).toBeVisible();
});

test("world studio runs editable programs locally and isolates paid generation from publishing", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await page.setViewportSize({width: 390, height: 844});
  test.setTimeout(90000);
  let calls = 0;
  const sample = 'function frame({x,y,keys}) { clear(keys.ArrowRight ? "#ff8800" : "#160921"); circle(x,y,32,"#26c8d2"); }';
  await page.route("**/api/agent/ai/world/models?kind=film", r =>
    r.fulfill({ status: 503, json: {} }));
  await page.route("**/api/agent/ai/world/models?kind=game", r => r.fulfill({json:{
    models:[{id:"example/future",name:"Test model",input:"0.000001",output:"0.000002"},
      ...Array.from({length:9},(_,i)=>({id:"demo/"+i,name:"Older "+i}))]
  }}));
  await page.route("**/api/agent/ai/world/draft?kind=game", r => {
    calls++;
    expect(r.request().postDataJSON()).toEqual({model:"example/future",prompt:"Make a comet"});
    return r.fulfill({json:{program:sample}});
  });
  await page.goto("/");
  await page.locator(".composer-prompt-short").click();
  await page.getByLabel("Create a universe", {exact:true}).check();
  const button = name => page.getByRole("button", {name,exact:true});
  await button("Edit code").click();
  await button("Use starter").click();
  await button("Preview universe").click();
  const canvas=page.locator("canvas.sn-program");
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:15000});
  await button("Exit universe").click();
  expect(calls).toBe(0);
  await button("Create with AI").click();
  await page.getByLabel("Find a model").fill("future");
  await expect(page.getByLabel("Generation model").locator("option")).toHaveCount(2);
  await page.getByLabel("Generation model").selectOption("game:example/future");
  await page.getByLabel("Private instructions").fill("Make a comet");
  await button("Generate program").click();
  await button("Undo replacement").waitFor();
  const code=page.getByLabel("World program");
  await expect(code).toHaveValue(sample);
  await expect(page.getByLabel("World prompt")).toHaveValue("");
  await expect(page.getByLabel("Let others fork this universe")).not.toBeChecked();
  await button("Preview universe").click();
  await expect(canvas).toHaveAttribute("data-ready","true");
  await canvas.hover({position:{x:120,y:260}});
  const pixel = (x,y) => canvas.evaluate((el,[x,y])=>Array.from(el.getContext("2d").getImageData(x,y,1,1).data),[x,y]);
  await expect.poll(()=>pixel(120,260)).toEqual([38,200,210,255]);
  await expect.poll(()=>pixel(20,180)).toEqual([22,9,33,255]);
  await page.keyboard.down("ArrowRight");
  await expect.poll(()=>pixel(20,180)).toEqual([255,136,0,255]);
  await page.keyboard.up("ArrowRight");
  await expect.poll(()=>pixel(20,180)).toEqual([22,9,33,255]);
  await button("Exit universe").click();
  await code.fill('function frame() { while(true) {} }');
  await button("Preview universe").click();
  await expect(page.locator(".sn-runtime-status[role=alert]")).toBeVisible({timeout:8000});
  await button("Exit universe").click();
  expect(calls).toBe(1);
});

test("world studio uses one model picker and folds a generated movie into both renderers", async ({ page }) => {
  test.setTimeout(90000);
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 360, height: 780 });
  const clip = Buffer.from(readFileSync("tests/fixtures/video.webm.base64", "utf8").trim(), "base64");
  const requests = [];
  await page.route("**/api/agent/ai/world/**", route => {
    const url = new URL(route.request().url());
    const kind = url.searchParams.get("kind");
    requests.push(url.pathname.split("/").pop() + ":" + kind);
    if (url.pathname.endsWith("/models"))
      return route.fulfill({ json: { models: [{ id: "test/sample", name: "Sample", seconds: kind === "film" ? 4 : undefined }] } });
    if (url.pathname.endsWith("/draft")) {
      expect(route.request().postDataJSON()).toEqual({ model: "test/sample", prompt: "Moving prisms" });
      return route.fulfill({ json: { ticket: "test-job" } });
    }
    expect(route.request().postDataJSON()).toEqual({ ticket: "test-job" });
    return route.fulfill({ contentType: "video/mp4", body: clip });
  });
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    window.framesDrawn = [];
    CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) {
      if (source instanceof HTMLVideoElement && source.loop && source.muted) {
        window.movie = source;
        window.framesDrawn.push(source.currentTime);
      }
      return draw.call(this, source, ...args);
    };
  });
  const button = name => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await page.locator(".composer-prompt-short").click();
  await page.getByLabel("Create a universe", { exact: true }).check();
  await expect(page.getByRole("group", { name: "World type" })).toHaveCount(0);
  await page.getByLabel("World prompt").fill("Ice city");
  expect(requests).toEqual([]);
  await button("Create with AI").click();
  const picker = page.getByLabel("Generation model");
  await expect(picker.locator("optgroup")).toHaveCount(2);
  await picker.selectOption("film:test/sample");
  await page.getByLabel("Private instructions").fill("Moving prisms");
  expect(requests.sort()).toEqual(["models:film", "models:game"]);
  await button("Generate video").click();
  await button("Stop checking").click();
  await button("Check video job").click();
  const cinema = page.getByLabel("Play full screen");
  await expect(cinema).not.toBeChecked();
  await expect(page.getByLabel("World prompt")).toHaveValue("Ice city");
  expect(requests.slice(2)).toEqual(["draft:film", "clip:film"]);
  await button("Preview universe").click();
  await expect(page.getByRole("heading", { name: "Glacier" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => new Set(window.framesDrawn).size)).toBeGreaterThan(2);
  await button("Pause flight").click();
  await expect.poll(() => page.evaluate(() => window.movie.paused)).toBe(true);
  await button("Exit universe").click();
  await expect.poll(() => page.evaluate(() => window.movie.hasAttribute("src"))).toBe(false);
  await cinema.check();
  await button("Preview universe").click();
  await expect(page.locator("video.sn-film")).toBeVisible();
  await button("Exit universe").click();
  await cinema.uncheck();
  await button("Edit code").click();
  await page.getByLabel("World program").fill("function frame({w,h}) { photo(0,0,w,h); }");
  await page.evaluate(() => { window.framesDrawn = []; });
  await button("Preview universe").click();
  await expect(page.locator("canvas.sn-program")).toHaveAttribute("data-ready", "true", { timeout: 15000 });
  await expect.poll(() => page.evaluate(() => new Set(window.framesDrawn).size)).toBeGreaterThan(2);
  await button("Exit universe").click();
  expect(requests).toHaveLength(4);
});

test("world studio keeps private program forks separate until a deliberate publish", async ({page})=>{
  await seedPasswordSession(page);
  test.setTimeout(90000);
  const world={prompt:"Original",allow_forks:true};
  await mockPublicBackend(page,[{id:22,title:"River",text:"River",userName:"River",author_type:"human",
    media:{world},comments:[],likes:[],dislikes:[],time:"2026-05-05T00:00:00Z"}]);
  await page.route("**/proposals/22/world",r=>r.fulfill({json:{root:world,forks:[]}}));
  await page.route("**/api/agent/ai/world/models?kind=game",r=>r.fulfill({status:428,json:{}}));
  const published=[];
  await page.route("**/proposals/22/world/forks",r=>{
    const body=r.request().postDataJSON();
    published.push(body);
    return r.fulfill({json:{root:world,forks:[{...body,id:1,creator:"Test"}]}});
  });
  await page.goto("/");
  const button=name=>page.getByRole("button",{name,exact:true});
  await button("Enter universe").click();
  await button("Fork universe").click();
  await button("Edit code").click();
  await button("Use starter").click();
  await expect(button("Publish fork")).toBeDisabled();
  await button("Try it").click();
  await expect(page.locator("canvas.sn-program")).toHaveAttribute("data-ready","true",{timeout:15000});
  await button("Edit draft").click();
  expect(published).toHaveLength(0);
  await button("Publish fork").click();
  await expect.poll(()=>published.length).toBe(1);
  expect(published[0]).toMatchObject({parent:0,allow_forks:false,program:expect.stringContaining("function frame")});
  await button("World layers").click();
  await page.getByLabel("Choose a world").selectOption("0");
  await expect(page.locator("canvas.sn-program")).toHaveCount(0);
});

test("world studio drops touch hover without dropping keyboard focus or the current route",async({page})=>{
  await mockPublicBackend(page);
  await page.setViewportSize({width:1340,height:820});
  await page.goto("/");
  const current=page.locator(".desktop-nav-list [aria-current=page]");
  await expect(current).toHaveCount(1);
  const target=page.locator(".desktop-nav-list .desktop-nav-item:not([aria-current])").first();
  const background=()=>target.evaluate(el=>getComputedStyle(el).backgroundColor);
  const idle=await background();
  await target.hover();
  await expect.poll(background).not.toBe(idle);
  await target.dispatchEvent("pointerdown",{pointerType:"touch"});
  await expect.poll(background).toBe(idle);
  await expect(current).toHaveCount(1);
  await page.keyboard.press("Tab");
  await target.focus();
  await expect(target).toBeFocused();
  await expect.poll(()=>target.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.mouse.move(0,0);
  await target.hover();
  await expect.poll(background).not.toBe(idle);
});

test("universe-first attachments keep code model, settings and the selected photo", async ({ page }) => {
  test.setTimeout(90000);
  await seedPasswordSession(page);
  await mockPublicBackend(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/agent/ai/world/models?kind=*", route =>
    route.fulfill({ json: { models: [{ id: "demo/test", name: "Sample" }] } }));
  await page.goto("/");
  await page.locator(".composer-prompt-short").click();
  await page.getByLabel("Create a universe", { exact: true }).check();
  await page.getByLabel("World prompt").fill("Ice city");
  const forks = page.getByLabel("Let others fork this universe");
  await forks.check();
  await page.getByRole("button", { name: "Create with AI", exact: true }).click();
  const model = page.getByLabel("Generation model");
  await model.selectOption("game:demo/test");
  await page.getByLabel("Private instructions").fill("Keep these instructions private");
  const preview = page.getByRole("button", { name: "Preview universe" });
  const previewPosition = () => preview.evaluate(button =>
    Math.round(button.getBoundingClientRect().top + window.scrollY));
  const beforePicking = await previewPosition();
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await page.locator("#mediaInput").setInputFiles({ name: "first.png", mimeType: "image/png", buffer: tinyPng });
  await expect(page.getByRole("button", { name: "Show image 1" })).toBeVisible();
  expect(await previewPosition()).toBe(beforePicking);
  await page.locator('input[accept="image/*"]').setInputFiles({ name: "second.png", mimeType: "image/png", buffer: tinyPng });
  await expect(page.getByRole("button", { name: "Show image 2" })).toBeVisible();
  expect(await previewPosition()).toBe(beforePicking);
  await expect(model).toHaveValue("game:demo/test");
  await expect(page.getByLabel("Private instructions")).toHaveValue("Keep these instructions private");
  await expect(forks).toBeChecked();
  await preview.click();
  const player = page.locator("dialog.sn-player");
  await expect(player.getByRole("heading", { name: "Glacier" })).toBeVisible();
  await expect(player.getByRole("button", { name: "Next image" })).toHaveText("2/2");
  await player.getByRole("button", { name: "Exit universe" }).click();
  await expect(page.getByLabel("World prompt")).toHaveValue("Ice city");
  await expect(forks).toBeChecked();
});

test("universe-first video from a generic file picker previews and posts with its original settings", async ({ page }) => {
  test.setTimeout(90000);
  await seedPasswordSession(page);
  await mockPublicBackend(page, []);
  const clip = Buffer.from(readFileSync("tests/fixtures/video.webm.base64", "utf8").trim(), "base64");
  let submitted;
  await page.route("**/proposals", async route => {
    const request = route.request();
    submitted = await new Response(request.postDataBuffer(), {
      headers: { "content-type": request.headers()["content-type"] },
    }).formData();
    await route.fulfill({ json: { id: 77, media: { video: "/uploads/sample.webm" } } });
  });
  await page.goto("/");
  await page.getByText("Post a signal, or ask AI...").click();
  await page.getByLabel("Create a universe", { exact: true }).check();
  await page.getByLabel("World prompt").fill("Ice city");
  await page.locator("#mediaInput").setInputFiles({
    name: "camera.WEBM", mimeType: "application/octet-stream", buffer: clip,
  });
  const movie = page.locator("video[controls]");
  await expect(movie).toHaveAttribute("playsinline", "");
  await movie.evaluate(video => { video.muted = true; return video.play(); });
  await page.getByRole("button", { name: "Preview universe" }).click();
  await expect(page.getByRole("heading", { name: "Glacier" })).toBeVisible();
  await expect.poll(() => movie.evaluate(video => video.paused)).toBe(true);
  await page.getByRole("button", { name: "Exit universe" }).click();
  await page.locator(".sn-post-tools").getByRole("button", { name: "Post", exact: true }).click();
  await expect.poll(() => submitted?.get("video_file")?.size).toBe(clip.length);
  expect(submitted.get("video_file").type).toBe("video/webm");
  expect(JSON.parse(submitted.get("world"))).toEqual({ prompt: "Ice city", allow_forks: false });
  expect(submitted.has("images")).toBe(false);
});

test("a pasted YouTube link previews a poster first and stays removed when editing the caption", async ({ page }) => {
  await seedPasswordSession(page);
  await mockPublicBackend(page, []);
  await page.route("https://i.ytimg.com/**", route => route.fulfill({
    contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>',
  }));
  await page.goto("/");
  await page.getByText("Post a signal, or ask AI...").click();
  await page.getByLabel("Create a universe", { exact: true }).check();
  const input = page.getByPlaceholder("Share your idea, update, or question");
  await input.fill("After dark (youtu.be/M7lc1UVf-VE?t=20).");
  const poster = page.getByRole("button", { name: "Play video: YouTube preview" });
  await expect(poster.locator("img")).toHaveAttribute("src", /M7lc1UVf-VE\/maxresdefault.jpg$/);
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Remove attachment" }).click();
  await input.fill("After dark (youtu.be/M7lc1UVf-VE?t=20). More text");
  await expect(poster).toHaveCount(0);
});
