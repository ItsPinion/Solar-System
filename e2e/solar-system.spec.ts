import { expect, test } from "@playwright/test";

test("boots the Three.js scene with a live WebGL context", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.locator("#status-label")).not.toContainText("WEBGL UNAVAILABLE");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/, { timeout: 20_000 });
  await expect(page.locator("#search-count")).toContainText("OBJECTS");
  const webgl = await page.locator("#scene-canvas").evaluate((canvas: HTMLCanvasElement) => {
    const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    return { contextCreated: Boolean(context), width: context?.drawingBufferWidth ?? 0, height: context?.drawingBufferHeight ?? 0 };
  });
  expect(webgl.contextCreated).toBe(true);
  expect(webgl.width).toBeGreaterThan(0);
  expect(webgl.height).toBeGreaterThan(0);
  expect(pageErrors).toEqual([]);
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
  await expect(page.locator("#object-info-details")).toContainText("MODEL DISTANCE");
  await expect(page.locator("#status-label")).toContainText("SELECTED EARTH");
  await expect(earth).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Close object information" }).click();
  await expect(page.locator("#object-info-panel")).toBeHidden();
});

test("shows live object telemetry and follows the selected object until manual camera input", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.getByRole("searchbox", { name: "Search celestial objects" }).fill("Earth");
  await page.getByRole("button", { name: "Earth, planet" }).click();

  const info = page.locator("#object-info-details");
  await expect(info).toContainText("APPROX. MODEL RADIUS");
  await expect(info).toContainText("MODEL DISTANCE FROM SUN · LIVE");
  await expect(info).toContainText("WORLD POSITION · LIVE");
  await expect(info).toContainText("VELOCITY · LIVE");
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
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toHaveAttribute("aria-pressed", "false");
  const time = page.locator("#simulation-time");
  const before = await time.textContent();
  await page.getByRole("button", { name: "Step forward" }).click();
  await expect(time).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Step backward" }).click();
  await page.getByLabel("Simulation speed").selectOption("5");
  await expect(page.getByLabel("Simulation speed")).toHaveValue("5");
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toHaveAttribute("aria-pressed", "true");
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
  test.skip(!isMobile, "Touch interaction is covered by the mobile Chromium project.");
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

test("continues rendering when optional cinematic resources fail to load", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/src/cinematic.ts", (route) => route.abort("failed"));
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await expect(page.locator("#status-label")).not.toHaveText("RENDER ERROR");
  expect(errors).toEqual([]);
});

test("reports WebGL context loss through the application status UI", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#app-state")).toHaveClass(/is-hidden/);
  await page.locator("#scene-canvas").evaluate((canvas: HTMLCanvasElement) => {
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
  });
  await expect(page.locator("#app-state")).not.toHaveClass(/is-hidden/);
  await expect(page.locator("#app-state-message")).toContainText("Graphics context lost");
  await expect(page.locator("#status-label")).toHaveText("RENDER ERROR");
});
