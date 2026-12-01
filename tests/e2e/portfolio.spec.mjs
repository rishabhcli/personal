import { expect, test } from "@playwright/test";

function trackConsole(page) {
  const issues = [];
  page.on("console", (message) => {
    if (message.type() === "error") issues.push(message.text());
  });
  page.on("pageerror", (error) => issues.push(error.message));
  return issues;
}

async function expectImagesLoaded(page) {
  const imageLocators = page.locator("img");
  const imageCount = await imageLocators.count();
  for (let index = 0; index < imageCount; index += 1) {
    const image = imageLocators.nth(index);
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((node) => node.complete && node.naturalWidth > 0)).toBe(true);
  }

  const images = await page.locator("img").evaluateAll((nodes) =>
    nodes.map((image) => ({
      src: image.getAttribute("src"),
      complete: image.complete,
      width: image.naturalWidth,
      height: image.naturalHeight,
    })),
  );

  expect(images.length).toBeGreaterThanOrEqual(7);
  for (const image of images) {
    expect(image.complete, `${image.src} did not finish loading`).toBe(true);
    expect(image.width, `${image.src} is blank`).toBeGreaterThan(0);
    expect(image.height, `${image.src} is blank`).toBeGreaterThan(0);
  }
}

test("desktop portfolio leads with impact and keeps the evidence available", async ({ page }) => {
  const consoleIssues = trackConsole(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page).toHaveTitle("Rishabh Bansal | Builder");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rishabh Bansal.");
  await expect(page.getByText("I build software for when the easy path fails", { exact: false })).toBeVisible();
  expect(await page.locator("#work .section-number").evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(900);
  const emailLinks = page.locator('a[href="mailto:hello@rishabhb.dev"]');
  await expect(emailLinks).toHaveCount(3);
  await expect(emailLinks.first()).toHaveAttribute("href", "mailto:hello@rishabhb.dev");

  const selectedProjects = [
    "Field Awareness",
    "SEPIA",
    "SafeRelay",
    "ZooVision",
    "Muscle Memory",
    "QAgent",
    "SmartCane",
    "Kinora",
  ];
  await expect(page.locator(".case h3")).toHaveCount(selectedProjects.length);
  expect(await page.locator(".case h3").allTextContents()).toEqual(selectedProjects);

  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.locator("#command-title, #constellation-canvas, #terminal-input")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("rishabh.rb@icloud.com");
  await expect(page.locator("body")).not.toContainText("rishabhb.me");
  await expect(page.locator("body")).not.toContainText("rishabhb.tech");
  await expect(page.locator("body")).not.toContainText("AnchorMesh");
  await expect(page.locator('a[href*="musclememory.space"]')).toHaveCount(0);
  await expect(page.locator(".hero-side")).toContainText("11x hackathon winner");

  const fieldDetails = page.locator(".case-field details");
  await fieldDetails.locator("summary").click();
  await expect(fieldDetails).toContainText("DEGRADED");
  await expect(page.locator(".case-sepia")).toContainText("research prototype");

  const zooDetails = page.locator(".case-zoo details");
  await zooDetails.locator("summary").click();
  await expect(zooDetails).toHaveAttribute("open", "");
  await expect(zooDetails).toContainText("DataGaps");

  await expect(page.getByRole("heading", { name: "Software Engineer Intern" })).toBeVisible();
  await expect(page.locator(".experience-heyblue")).toContainText("Supabase-backed live map");
  await expect(page.locator(".experience-heyblue")).toContainText("TestFlight");
  await expect(page.locator(".experience-club")).toContainText("VoiceOS");
  await expect(page.locator(".case-cane")).toContainText("preliminary bench and simulated trials");

  await page.locator("img").last().scrollIntoViewIfNeeded();
  await expectImagesLoaded(page);

  const hasNoHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(hasNoHorizontalOverflow).toBe(true);

  await page.screenshot({ path: "/tmp/personal-portfolio-desktop.png", fullPage: true });

  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.locator(".skip-link")).toBeFocused();

  expect(consoleIssues).toEqual([]);
});

test("mobile portfolio stays readable without clipping", async ({ page }) => {
  const consoleIssues = trackConsole(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".hero-side")).toBeVisible();
  await expect(page.getByRole("link", { name: "Say hello" })).toBeVisible();
  expect(await page.locator("#work .section-number").evaluate((node) => node.getBoundingClientRect().top)).toBeLessThan(844);

  const heroWidth = await page.locator(".hero").evaluate((node) => node.getBoundingClientRect().width);
  expect(heroWidth).toBeLessThanOrEqual(390);

  await page.getByRole("heading", { name: "SmartCane" }).scrollIntoViewIfNeeded();
  await expect(page.locator(".case-cane .impact-grid")).toBeVisible();
  await page.locator(".case-cane summary").click();
  await expect(page.locator(".case-cane details")).toHaveAttribute("open", "");

  await page.getByRole("heading", { name: "Have a hard problem with a real edge case?" }).scrollIntoViewIfNeeded();
  await expect(page.locator(".contact-email")).toHaveText("hello@rishabhb.dev");

  await page.locator("img").last().scrollIntoViewIfNeeded();
  await expectImagesLoaded(page);

  const hasNoHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(hasNoHorizontalOverflow).toBe(true);

  await page.screenshot({ path: "/tmp/personal-portfolio-mobile.png", fullPage: true });
  expect(consoleIssues).toEqual([]);
});
