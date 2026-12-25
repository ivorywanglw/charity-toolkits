import { expect, test, type Page } from '@playwright/test';
import { loadExample } from '../e2e/helpers.js';

/** Counts what the page did, so that a lost click can be told from a lost download. */
async function watch(page: Page) {
	await page.addInitScript(() => {
		const counts = { pressed: 0, links: 0 };
		Object.assign(window, { counts });
		addEventListener(
			'click',
			(event) => {
				if ((event.target as Element).closest?.('button')) counts.pressed++;
			},
			true
		);
		const click = HTMLAnchorElement.prototype.click;
		HTMLAnchorElement.prototype.click = function () {
			counts.links++;
			click.call(this);
		};
	});
}

const counts = (page: Page) =>
	page.evaluate(() => ({ ...(window as unknown as { counts: object }).counts }));

async function save(page: Page, name: string) {
	const before = await counts(page);
	const arrived = page
		.waitForEvent('download', { timeout: 8000 })
		.then(async (file) => Boolean(await file.path()))
		.catch(() => false);
	await page.getByRole('button', { name }).click();
	const ok = await arrived;
	return { ok, before, after: await counts(page) };
}

// The steps of the test that failed, each time in a new browser profile.
test('the failed sequence', async ({ page }) => {
	await watch(page);
	await loadExample(page);
	await page.goto('/charity/');
	const number = page.getByLabel('Charity number');
	const name = 'Download the records';
	const results = [];
	await number.fill('01234567');
	await expect(number).toHaveAccessibleDescription(/looks like a company number/);
	results.push(await save(page, name));
	await page.reload();
	results.push(await save(page, name));
	await number.fill('SC212345');
	await expect(number).toHaveAccessibleDescription(/covers only charities in England and Wales/);
	results.push(await save(page, name));
	if (!results.every(({ ok }) => ok)) {
		const again = await save(page, name);
		console.log(`PROBE lost ${JSON.stringify({ results, secondPress: again.ok })}`);
	}
	expect(results.map(({ ok }) => ok)).toEqual([true, true, true]);
});
