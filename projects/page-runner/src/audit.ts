import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { chromium, devices } from 'playwright';

export const auditPage = async (url: string, assetDir = '/tmp') => {
	const args = ['--single-process'];

	const browser = await chromium.launch({ args });
	const context = await browser.newContext({
		...devices['iPhone 11'],
		recordVideo: {
			dir: assetDir,
			size: {
				width: 640,
				height: 480,
			},
		},
	});

	await context.addCookies([
		{
			name: 'gu-cmp-disabled',
			value: 'true',
			domain: '.theguardian.com',
			path: '/',
		},
	]);

	const page = await context.newPage();

	// Add headers to permit browser timings.
	await page.route('**/*', async (route) => {
		if (route.request().isNavigationRequest()) {
			return route.continue();
		}

		const response = await route.fetch();
		await route.fulfill({
			response,
			headers: {
				...response.headers(),
				'Timing-Allow-Origin': '*',
			},
		});
	});

	const response = await page.goto(url);
	if (response && !response.ok()) {
		await context.close();
		await browser.close();
		throw new Error(
			`Page navigation failed: HTTP ${response.status()} ${response.statusText()}`,
		);
	}

	const waitForPageLoad = async (timeoutMs = 10000) =>
		page.evaluate(async (timeoutMs) => {
			await new Promise<void>((resolve, reject) => {
				if (document.readyState === 'complete') {
					resolve();
				}
				window.addEventListener('load', () => resolve());
				setTimeout(
					() =>
						reject(new Error(`Page took longer than ${timeoutMs}ms to load`)),
					timeoutMs,
				);
			});
		}, timeoutMs);

	const gatherPerformanceData = () =>
		page.evaluate(() => {
			const performanceData = window.performance;
			return {
				...performanceData,
				entries: window.performance.getEntries(),
			};
		});

	await waitForPageLoad();
	await new Promise((resolve) => setTimeout(resolve, 1000));

	const maxPages = 50;
	const seen = new Set<string>();
	for (let pageNo = 1; pageNo <= maxPages; pageNo++) {
		if (pageNo > 1) {
			const moved = await page.evaluate(() => {
				const before = window.scrollY;
				window.scrollBy({ top: window.innerHeight, behavior: 'instant' });
				return window.scrollY > before;
			});
			if (!moved) {
				break;
			}
		}

		const image = await page.screenshot({ type: 'jpeg', quality: 50 });
		const hash = createHash('sha256').update(image).digest('hex');
		if (seen.has(hash)) {
			continue;
		}

		seen.add(hash);
		const path = `${assetDir}/page-${seen.size}.jpg`;
		await writeFile(path, image);
		console.log(`Saved screenshot: ${path}`);
	}

	const performanceData = await gatherPerformanceData();
	const files = performanceData.entries.reduce<
		Array<{ file: string; size: number }>
	>((acc, entry) => {
		if (entry.entryType !== 'resource') {
			return acc;
		}
		return acc.concat({
			file: (entry as PerformanceResourceTiming).name,
			size: (entry as PerformanceResourceTiming).encodedBodySize,
		});
	}, []);

	console.log(files);
	console.log(files.reduce((acc, file) => acc + file.size, 0));

	await context.close();
	const video = await page.video()?.path();
	await browser.close();
	console.log({ video });
};
