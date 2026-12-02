import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { chromium, devices } from "playwright";

export const auditPage = async (url: string, assetDir = "/tmp") => {
  const args = ["--single-process"];

  // Setup
  const browser = await chromium.launch({ args });
  const context = await browser.newContext({
    ...devices["iPhone 11"],
    recordVideo: {
      dir: assetDir,
      size: {
        width: 640,
        height: 480,
      },
    },
  });

  // Add cookie to remove consent banner
  await context.addCookies([
    {
      name: "gu-cmp-disabled",
      value: "true",
      domain: ".theguardian.com",
      path: "/",
    },
  ]);

  const page = await context.newPage();

  // Add headers to permit browser timings
  // See https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming
  await page.route("**/*", async (route) => {
    if (route.request().isNavigationRequest()) {
      return route.continue();
    }

    const response = await route.fetch();

    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Timing-Allow-Origin": "*",
      },
    });
  });

  const response = await page.goto(url);
  if (response && !response.ok()) {
    await context.close();
    await browser.close();
    throw new Error(`Page navigation failed: HTTP ${response.status()} ${response.statusText()}`);
  }

  const waitForPageLoad = async (timeoutMs = 10000) =>
    await page.evaluate(async (timeoutMs) => {
      await new Promise<void>((resolve, reject) => {
        if (document.readyState == "complete") {
          resolve();
        }
        window.addEventListener("load", () => {
          resolve();
        });
        setTimeout(
          () => reject(`Page took longer than ${timeoutMs}ms to load`),
          timeoutMs
        );
      });
    }, timeoutMs);

  const gatherPerformanceData = () =>
    page.evaluate(async () => {
      const performanceData = window.performance;
      const entries = window.performance.getEntries();
      return {
        ...performanceData,
        entries,
      };
    });

  await waitForPageLoad();

  await new Promise((res) => setTimeout(res, 1000));

  const maxPages = 50;
  const seen = new Set<string>();
  for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
    if (pageNo > 1) {
      const moved = await page.evaluate(() => {
        const before = window.scrollY;
        window.scrollBy({ top: window.innerHeight, behavior: "instant" });
        return window.scrollY > before;
      });
      if (!moved) break;
    }

    const image = await page.screenshot({ type: "jpeg", quality: 50 });
    const hash = createHash("sha256").update(image).digest("hex");
    if (seen.has(hash)) continue;

    seen.add(hash);
    const path = `${assetDir}/page-${seen.size}.jpg`;
    await writeFile(path, image);
    console.log(`Saved screenshot: ${path}`);
  }

  const performanceData = await gatherPerformanceData();

  const files = performanceData.entries.reduce((acc, entry) => {
    if (entry.entryType !== "resource") {
      return acc;
    }
    return acc.concat({
      file: (entry as PerformanceResourceTiming).name,
      size: (entry as PerformanceResourceTiming).encodedBodySize,
    });
  }, [] as { file: string; size: number }[]);

  const fileSize = files.reduce((acc, f) => acc + f.size, 0);

  console.log(files);
  console.log(fileSize);

  await new Promise((res) => setTimeout(res, 1000));

  // Teardown
  await context.close();
  await browser.close();

  const video = await page.video()?.path();
  console.log({ video });

  console.log("done");
};
