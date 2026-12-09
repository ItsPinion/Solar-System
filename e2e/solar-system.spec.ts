import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

declare global {
  interface Window {
    __solarSystemPerformance?: unknown;
  }
}


test("provides a favicon and complete social sharing metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /Solar System/);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /social-preview\.png$/);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
  const preview = await page.request.get("/social-preview.png");
  expect(preview.ok()).toBe(true);
  const favicon = await page.request.get("/favicon.svg");
  expect(favicon.ok()).toBe(true);
});

test("serves the SPA entry point for direct deep links and refreshes", async ({ page }) => {
  const deepLink = "/__phase5__/direct-navigation/deep-link?source=production-check";
  const initialResponse = await page.goto(deepLink);

  expect(initialResponse?.status()).toBe(200);
  expect(initialResponse?.headers()["content-type"]).toContain("text/html");
  await expect(page.getByRole("heading", { name: "SOLAR SYSTEM" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toBeVisible();

  const refreshResponse = await page.reload();
  // A conditional revalidation may correctly return 304 while the browser
  // reuses the cached HTML document and still renders the application.
  expect([200, 304]).toContain(refreshResponse?.status());
  if (refreshResponse?.status() === 200) {
    expect(refreshResponse.headers()["content-type"]).toContain("text/html");
  }
  await expect(page.getByRole("heading", { name: "SOLAR SYSTEM" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toBeVisible();
});

test("starts correctly in a clean browser session without stored preferences", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/");

  const browserState = await page.evaluate(() => ({
    cookies: document.cookie,
    savedQuality: window.localStorage.getItem("solar-system-quality"),
    sessionEntries: Object.keys(window.sessionStorage),
  }));

  expect(browserState.cookies).toBe("");
  expect(browserState.savedQuality).toBeNull();
  expect(browserState.sessionEntries).toEqual([]);
  await expect(page.locator("#quality-feedback")).toHaveText("Current preset: High");
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toBeVisible();
});

test("shows a dedicated recovery screen when WebGL 2 is unavailable", async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type === "webgl2" || type === "webgl" || type === "experimental-webgl") return null;
      return Reflect.apply(originalGetContext, this, [type, options]);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  await page.goto("/");
  await expect(page.locator("#webgl-fallback")).toBeVisible();
  await expect(page.getByRole("heading", { name: "3D rendering is unavailable" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Check WebGL 2 support" })).toHaveAttribute("href", "https://get.webgl.org/webgl2/");
  await expect(page.getByRole("link", { name: "Report this problem" })).toHaveAttribute("href", /issues\/new\?template=incident_report\.yml/);
  await expect(page.locator("#status-label")).toHaveText("WEBGL UNAVAILABLE");
});

test("boots the Three.js scene with a live WebGL context", async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const shaderErrors: string[] = [];
  const failedRequests: string[] = [];
  const applicationOrigin = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:4175").origin;
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (request) => {
    if (new URL(request.url()).origin === applicationOrigin) {
      failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? "unknown error"}`);
    }
  });
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    consoleErrors.push(message.text());
    if (/shader|WebGLProgram|GL_INVALID/i.test(message.text())) shaderErrors.push(message.text());
  });
  await page.goto("/");
  await expect(page.locator("#status-label")).not.toContainText("WEBGL UNAVAILABLE");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/, { timeout: 20_000 });
  await expect(page.locator("#search-count")).toContainText("OBJECTS");
  const webgl = await page.locator("#scene-canvas").evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext("webgl2");
    return { contextCreated: Boolean(context), width: context?.drawingBufferWidth ?? 0, height: context?.drawingBufferHeight ?? 0 };
  });
  expect(webgl.contextCreated).toBe(true);
  expect(webgl.width).toBeGreaterThan(0);
  expect(webgl.height).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(shaderErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __solarSystemPerformance: { lodUpdateCount: number } }).__solarSystemPerformance.lodUpdateCount,
  )).toBeGreaterThan(0);
  const initialLod = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: { planetLodLevels: number[]; cameraDistance: number; frameCounter: number; lodUpdateCount: number; nearestPlanetDistance: number } }).__solarSystemPerformance;
    return { levels: diagnostics.planetLodLevels, cameraDistance: diagnostics.cameraDistance };
  });
  expect(initialLod.levels).toHaveLength(8);
  expect(initialLod.levels.every((level) => level >= 0 && level <= 3)).toBe(true);
  expect(Math.max(...initialLod.levels)).toBeLessThanOrEqual(3);
  await expect.poll(() => page.evaluate(() => (
    window as Window & { __solarSystemPerformance: { qualityPreset: string } }
  ).__solarSystemPerformance.qualityPreset)).toBe("high");
  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  await page.getByRole("button", { name: "Earth, planet" }).click();
  await expect.poll(() => page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: { cameraDistance: number } }).__solarSystemPerformance;
    return diagnostics.cameraDistance;
  }), { timeout: 20_000 }).toBeLessThan(initialLod.cameraDistance);
  const zoomedLod = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: { planetLodLevels: number[]; cameraDistance: number; frameCounter: number; lodUpdateCount: number; nearestPlanetDistance: number } }).__solarSystemPerformance;
    return { levels: diagnostics.planetLodLevels, cameraDistance: diagnostics.cameraDistance };
  });
  console.log("[planet-lod]", JSON.stringify({ initialLod, zoomedLod }));
  expect(zoomedLod.cameraDistance).toBeLessThan(initialLod.cameraDistance);
  expect(Math.max(...zoomedLod.levels)).toBeLessThanOrEqual(3);
});

test("uses the original full-detail population budget by default on desktop and mobile", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await expect.poll(() => page.evaluate(() => {
    const diagnostics = (window as Window & {
      __solarSystemPerformance?: { extendedCatalogueReady: boolean; qualityPreset: string };
    }).__solarSystemPerformance;
    return diagnostics?.extendedCatalogueReady && diagnostics.qualityPreset === "high";
  }), { timeout: 30_000 }).toBe(true);

  const summary = await page.locator("#population-summary").textContent();
  expect(summary).toContain("180 generated moonlets");
  expect(summary).toContain("17,350 generated small-body particles");
});

test("lets users choose and persist a lower quality preset", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("button", { name: "Quality" }).click();
  await expect(page.locator("#quality-panel")).toBeVisible();
  await page.locator('input[name="quality-preset"][value="low"]').check();
  await expect(page.locator("#quality-apply")).toBeEnabled();
  await page.getByRole("button", { name: "Apply quality" }).click();

  // The application reloads to apply the profile. Wait for its boot sequence
  // before reading diagnostics; Firefox can dispatch the load before the
  // scene's final diagnostics getter has been installed.
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/, { timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => (
    window as Window & { __solarSystemPerformance?: { qualityPreset: string } }
  ).__solarSystemPerformance?.qualityPreset ?? null), { timeout: 20_000 }).toBe("low");

  await expect.poll(() => page.locator("#population-summary").textContent(), { timeout: 30_000 })
    .toContain("25 generated moonlets");
  await expect(page.locator("#population-summary")).toContainText("9,543 generated small-body particles");
});

test("quick-jump destinations populate the object catalogue search", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("button", { name: "Mars", exact: true }).click();
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toHaveValue("Mars");
  await expect(page.getByRole("button", { name: "Mars, planet" })).toBeVisible();
});

test("shows published Earth facts separately from live simulation telemetry", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  await page.getByRole("button", { name: "Earth, planet" }).click();
  await expect(page.locator("#object-info-facts")).toContainText("12,756 km");
  await expect(page.locator("#object-info-facts")).toContainText("149.6 million km");
  await expect(page.locator("#object-info-facts")).toContainText("365.256 days");
  await expect(page.locator("#object-info-details")).toContainText("MODEL DISTANCE FROM SUN");
  await expect(page.locator("#object-info-source")).toHaveAttribute("href", /nssdc\.gsfc\.nasa\.gov/);
});

test("searches for Earth, selects it, shows information and focuses the camera", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  const earth = page.getByRole("button", { name: "Earth, planet" });
  await expect(earth).toBeVisible();
  await earth.click();
  await expect(page.locator("#object-info-panel")).toBeVisible();
  await expect(page.locator("#object-info-name")).toHaveText("EARTH");
  await expect(page.locator("#object-info-category")).toHaveText("PLANET");
  await expect(page.getByText("REAL-WORLD REFERENCE")).toBeVisible();
  await expect(page.locator("#object-info-facts")).toContainText("12,756 km");
  await expect(page.locator("#object-info-facts")).toContainText("149.6 million km");
  await expect(page.locator("#object-info-source")).toHaveAttribute("href", /nssdc\.gsfc\.nasa\.gov/);
  await expect(page.getByText("LIVE SIMULATION")).toBeVisible();
  await expect(page.locator("#object-info-details")).toContainText("MODEL DISTANCE FROM SUN");
  await expect(page.locator("#status-label")).toContainText("SELECTED EARTH");
  await expect(page.locator('#search-results .search-result[aria-pressed="true"]')).toHaveCount(1);
  console.log("[tracking-center]", await page.evaluate(() => (window as Window & { __solarSystemPerformance: unknown }).__solarSystemPerformance));
  await expect.poll(async () => page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: { trackedObjectCenterOffset: { x: number; y: number } | null } }).__solarSystemPerformance;
    const offset = diagnostics.trackedObjectCenterOffset;
    return offset ? Math.hypot(offset.x, offset.y) : Number.POSITIVE_INFINITY;
  }), { timeout: 30_000 }).toBeLessThan(2);
  await page.getByRole("button", { name: "Close object information" }).click();
  await expect(page.locator("#object-info-panel")).toBeHidden();
});

test("shows live object telemetry and follows the selected object until manual camera input", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  await page.getByRole("button", { name: "Earth, planet" }).click();

  const info = page.locator("#object-info-details");
  await expect(info).toContainText("RENDERED MODEL RADIUS");
  await expect(info).toContainText("MODEL DISTANCE FROM SUN");
  await expect(info).toContainText("MODEL WORLD POSITION");
  await expect(info).toContainText("MODEL VELOCITY");
  await expect(page.locator("#object-track-toggle")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#object-track-toggle")).toContainText("Camera follow: ON");

  const livePosition = info.locator('[data-live-value="position"]');
  await expect(livePosition).not.toHaveText("Calculating…");
  if (isMobile) {
    await page.locator("#object-track-toggle").click();
  } else {
    await page.locator("#scene-canvas").hover({ position: { x: 450, y: 350 } });
    await page.mouse.wheel(0, -120);
  }
  await expect(page.locator("#object-track-toggle")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#object-track-toggle")).toContainText("Camera follow: OFF");
});

test("supports pause, resume, speed selection and simulation time stepping", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toHaveAttribute("aria-pressed", "false");
  const time = page.locator("#simulation-time");
  const before = await time.textContent();
  const pausedFrame = await page.evaluate(() => (window as Window & { __solarSystemPerformance: { frameCounter: number } }).__solarSystemPerformance.frameCounter);
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __solarSystemPerformance: { frameCounter: number } }).__solarSystemPerformance.frameCounter,
  )).toBeGreaterThan(pausedFrame);
  await expect(time).toHaveText(before ?? "");
  await page.getByRole("button", { name: "Step forward" }).click();
  await expect(time).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Step backward" }).click();
  await page.getByLabel("Simulation speed").selectOption("5");
  await expect(page.getByLabel("Simulation speed")).toHaveValue("5");
  const pausedTime = await time.textContent();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => time.textContent()).not.toBe(pausedTime);
});

test("toggles orbital paths, trajectories and scene visibility layers", async ({ page }) => {
  await page.goto("/");
  const paths = page.getByLabel("Orbital paths");
  const trajectories = page.getByLabel("Trajectories");
  await paths.uncheck();
  await expect(paths).not.toBeChecked();
  await paths.check();
  await trajectories.uncheck();
  await expect(trajectories).not.toBeChecked();
  await trajectories.check();
  await page.getByRole("button", { name: /Layers/ }).click();
  const layer = page.locator('[data-layer="moons"]');
  await expect(layer).toBeVisible();
  await layer.uncheck();
  await expect(layer).not.toBeChecked();
  await layer.check();
  await expect(page.locator("#layers-toggle")).toHaveAttribute("aria-expanded", "true");
});

test("keeps the desktop and mobile control zones separated", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  const bounds = async (selector: string) => page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
  });
  const intersects = (a: Awaited<ReturnType<typeof bounds>>, b: Awaited<ReturnType<typeof bounds>>) =>
    a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

  const header = await bounds(".topbar");
  const search = await bounds("#search-panel");
  const dock = await bounds(".simulation-panel");
  const footer = await bounds(".bottombar");
  expect(header.bottom).toBeLessThanOrEqual(search.top);
  if (isMobile) {
    expect(search.bottom).toBeLessThan(dock.top);
    expect(dock.bottom).toBeLessThan(footer.top);
  } else {
    expect(search.right).toBeLessThan(dock.left);
  }

  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  await page.getByRole("button", { name: "Earth, planet" }).click();
  const info = await bounds("#object-info-panel");
  await expect(page.locator("#search-panel")).toBeHidden();
  await expect(page.locator("#object-info-panel")).toBeVisible();
  expect(intersects(dock, info)).toBe(false);

  await page.getByRole("button", { name: "Explore" }).click();
  await expect(page.locator("#search-panel")).toBeVisible();
  await expect(page.locator("#object-info-panel")).toBeHidden();

  await page.getByRole("button", { name: "Guide" }).click();
  await expect(page.locator("#instruction-panel")).toBeVisible();
  await expect(page.locator("#help-toggle")).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator("#instruction-panel")).toBeHidden();
  await page.getByRole("button", { name: /Layers/ }).click();
  await expect(page.locator("#layers-panel")).toBeVisible();
  await expect(page.locator("#object-info-panel")).toBeHidden();
  await expect(page.locator("#layers-toggle")).toHaveAttribute("aria-expanded", "true");
});

test("supports slash, space, Escape and reset keyboard shortcuts", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.getByRole("button", { name: /Layers/ }).click();
  await page.keyboard.press("Escape");
  await expect(page.locator("#layers-toggle")).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("r");
  await expect(page.locator("#status-label")).toContainText("READY");
});

test("handles touch input on a mobile viewport without runtime errors", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Touch interaction is covered by mobile browser projects.");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  const bounds = await page.locator("#scene-canvas").boundingBox();
  expect(bounds).not.toBeNull();
  await page.touchscreen.tap(bounds!.x + bounds!.width * 0.72, bounds!.y + bounds!.height * 0.55);
  await expect(page.locator("#scene-canvas")).toBeVisible();
  expect(errors).toEqual([]);
});

test("suspends rendering while the tab is hidden and resumes when visible", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  const diagnostics = () => page.evaluate(() =>
    (window as Window & { __solarSystemPerformance: { frameCounter: number; renderLoopActive: boolean } }).__solarSystemPerformance,
  );
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async () => (await diagnostics()).renderLoopActive).toBe(false);
  const hiddenFrame = (await diagnostics()).frameCounter;
  const stableWhileHidden = await page.evaluate(async () => {
    const readFrame = () => (window as Window & { __solarSystemPerformance: { frameCounter: number } }).__solarSystemPerformance.frameCounter;
    const before = readFrame();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    return readFrame() === before;
  });
  expect(stableWhileHidden).toBe(true);
  expect((await diagnostics()).frameCounter).toBe(hiddenFrame);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(async () => (await diagnostics()).renderLoopActive).toBe(true);
  await expect.poll(async () => (await diagnostics()).frameCounter).toBeGreaterThan(hiddenFrame + 3);
});

test("recovers cleanly after repeated full-page navigation", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (let navigation = 0; navigation < 3; navigation += 1) {
    await page.goto("/");
    await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
    await expect(page.locator("#status-label")).toHaveText("READY");
    await expect(page.locator("#scene-canvas")).toHaveCount(1);
    await page.goto("about:blank");
  }
  expect(errors).toEqual([]);
});

test("keeps the scene usable at mobile, tablet and desktop viewport widths", async ({ page }) => {
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
    await expect(page.locator("#scene-canvas")).toBeVisible();
    await expect(page.locator(".topbar")).toBeVisible();
    await expect(page.locator("#search-panel")).toBeVisible();
    await expect(page.locator(".simulation-panel")).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  }
});

test("continues rendering when optional cinematic resources fail to load", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  const cinematicEnabled = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance?: { cinematicEnabled: boolean } }).__solarSystemPerformance;
    return diagnostics?.cinematicEnabled ?? false;
  });
  if (cinematicEnabled) {
    await page.route(/(?:\/src\/cinematic\.ts|\/assets\/cinematic-[^/]+\.js)(?:\?.*)?$/, (route) => route.abort("failed"));
    await page.reload();
  }
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await expect(page.locator("#status-label")).not.toHaveText("RENDER ERROR");
  expect(errors).toEqual([]);
});


test("keeps WebGL geometry and texture counts stable during a 60-second session", async ({ page, isMobile }, testInfo) => {
  test.skip(isMobile || testInfo.project.name !== "chromium", "The soak benchmark runs once on desktop Chromium to keep CI duration bounded.");
  await page.goto("/");
  await page.waitForFunction(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance?: { extendedCatalogueReady: boolean } }).__solarSystemPerformance;
    return diagnostics?.extendedCatalogueReady === true;
  }, { timeout: 30_000 });
  await page.waitForTimeout(5_000);
  const initial = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: {
      geometries: number; textures: number; programs: number; fps: number; pixelRatio: number;
    } }).__solarSystemPerformance;
    return { ...diagnostics };
  });
  await page.waitForTimeout(60_000);
  const final = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance: {
      geometries: number; textures: number; programs: number; fps: number; pixelRatio: number;
    } }).__solarSystemPerformance;
    return { ...diagnostics };
  });
  console.log("[performance-soak]", JSON.stringify({
    initial: {
      geometries: initial.geometries,
      textures: initial.textures,
      programs: initial.programs,
      fps: initial.fps,
      pixelRatio: initial.pixelRatio,
    },
    final: {
      geometries: final.geometries,
      textures: final.textures,
      programs: final.programs,
      fps: final.fps,
      pixelRatio: final.pixelRatio,
    },
  }));
  expect(final.geometries).toBe(initial.geometries);
  expect(final.textures).toBe(initial.textures);
  expect(final.programs).toBe(initial.programs);
  expect(final.pixelRatio).toBeGreaterThanOrEqual(0.65);
  expect(final.pixelRatio).toBeLessThanOrEqual(1.75);
});

test("recovers the application UI after a WebGL context is restored", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.locator("#scene-canvas").evaluate((canvas: HTMLCanvasElement) => {
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(page.locator("#app-state")).not.toHaveClass(/is-hidden/);
  await expect(page.locator("#app-state-message")).toContainText("Graphics context lost");
  await expect(page.locator("#webgl-fallback")).toBeVisible();
  await expect(page.locator("#webgl-fallback-message")).toContainText("lost the active WebGL 2 graphics context");
  await expect(page.locator("#status-label")).toHaveText("RENDER ERROR");

  await page.locator("#scene-canvas").evaluate((canvas: HTMLCanvasElement) => {
    canvas.dispatchEvent(new Event("webglcontextrestored"));
  });
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await expect(page.locator("#webgl-fallback")).toBeHidden();
  await expect(page.locator("#app-state")).not.toHaveClass(/is-error/);
  await expect(page.locator("#status-label")).not.toHaveText("RENDER ERROR");
});


test("restores a real WebGL context without requiring a page reload", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "The deterministic context-loss integration test runs on Chromium.");
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  const previousFrame = await page.evaluate(() => {
    const diagnostics = (window as Window & { __solarSystemPerformance?: { frameCounter: number } }).__solarSystemPerformance;
    return diagnostics?.frameCounter ?? 0;
  });
  const supported = await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#scene-canvas")!;
    const context = canvas.getContext("webgl2");
    const extension = context?.getExtension("WEBGL_lose_context");
    if (!extension) return false;
    (window as Window & { __webglLossExtension?: WEBGL_lose_context }).__webglLossExtension = extension;
    extension.loseContext();
    return true;
  });
  test.skip(!supported, "The browser does not expose WEBGL_lose_context.");
  await expect(page.locator("#app-state-message")).toContainText("Graphics context lost");
  await page.evaluate(() => {
    (window as Window & { __webglLossExtension?: WEBGL_lose_context }).__webglLossExtension?.restoreContext();
  });
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/, { timeout: 15_000 });
  await expect(page.locator("#status-label")).not.toHaveText("RENDER ERROR");
  await page.waitForFunction((previous) => {
    const diagnostics = (window as Window & { __solarSystemPerformance?: { frameCounter: number } }).__solarSystemPerformance;
    return (diagnostics?.frameCounter ?? 0) > previous + 3;
  }, previousFrame, { timeout: 15_000 });
});

test("exposes accessible landmarks, labelled controls and keyboard focus", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main controls" })).toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search celestial objects" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.tagName.toLowerCase());
  expect(focused).not.toBe("body");
  const unnamedButtons = await page.locator("button").evaluateAll((buttons) =>
    buttons.filter((button) => !button.textContent?.trim() && !button.getAttribute("aria-label") && !button.getAttribute("title")).length,
  );
  expect(unnamedButtons).toBe(0);
});


test("has no automated WCAG 2.1 A/AA accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
});
