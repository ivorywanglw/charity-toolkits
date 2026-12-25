import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

/** Browsers trust localhost as if it had HTTPS, so this gives the same server another name. */
const SITE = 'http://charity.test:4174';

test.use({
	launchOptions: {
		executablePath: process.env.CHROMIUM_PATH,
		args: ['--host-resolver-rules=MAP charity.test localhost'],
	},
});

test('works on a host without HTTPS', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));

	await page.goto(`${SITE}/check/`);
	expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
	await page.getByLabel('Supplier’s name').fill('Larkspur IT');
	await page.getByRole('button', { name: 'Add supplier' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Larkspur IT');

	await page.goto(`${SITE}/software/`);
	await page.getByLabel('Tool', { exact: true }).fill('Zoom');
	await page.getByLabel('Cost per year (£)').fill('130');
	await page.getByRole('button', { name: 'Add tool' }).click();
	await expect(page.getByText('1 tool, £130 a year.')).toBeVisible();
	await page.getByLabel('Software list (CSV)').setInputFiles({
		name: 'software.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from('Software,Annual cost\nMailchimp,240\n'),
	});
	await page.getByRole('button', { name: 'Add 1 tool' }).click();
	await expect(page.getByText('2 tools, £370 a year.')).toBeVisible();

	await page.goto(`${SITE}/your-data/`);
	await page.getByLabel('Your charity’s name').fill('Riverside Food Bank');
	const downloading = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export records' }).click();
	const { records } = JSON.parse(String(await readFile(await (await downloading).path())));
	expect(records.map(({ value }: { value: unknown }) => value)).toEqual([130, 240]);
	expect(errors).toEqual([]);
});
