import { expect, test } from '@playwright/test';

/** Browsers trust localhost as if it had HTTPS, so this gives the same server another name. */
const SITE = 'http://board.test';

test('works on a host without HTTPS, and lets nothing out', async ({ page, baseURL }) => {
	await page.route(`${SITE}/**`, async (route) => {
		const url = route.request().url().replace(SITE, baseURL!);
		await route.fulfill({ response: await route.fetch({ url }) });
	});
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	for (const path of [
		'/',
		'/rules/reporting/',
		'/reviews/',
		'/induction/',
		'/charity/',
		'/about/'
	]) {
		// Leaving before the scripts arrive makes a browser report the cancelled ones as errors.
		await page.goto(SITE + path, { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	}
	expect(await page.evaluate(() => window.isSecureContext)).toBe(false);

	await page.goto(`${SITE}/reviews/`);
	await page.getByRole('button', { name: 'Add a document' }).click();
	await page.getByLabel('Title').fill('Reserves policy');
	await page.getByRole('button', { name: 'Add it' }).click();
	await expect(page.getByRole('row', { name: /Reserves policy/ })).toBeVisible();
	expect(errors).toEqual([]);

	const blocked = await page.evaluate(async () => {
		const violation = new Promise<string>((resolve) =>
			document.addEventListener('securitypolicyviolation', (event) =>
				resolve(event.effectiveDirective)
			)
		);
		await fetch('https://example.org/').catch(() => undefined);
		return violation;
	});
	expect(blocked).toBe('connect-src');
});
