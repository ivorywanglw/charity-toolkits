import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { expect, test as base, type Locator, type Page } from '@playwright/test';

const PRINTER = 'print.printer_Mozilla_Save_to_PDF';

/** Firefox compresses the list of pages, so this also looks inside the compressed parts. */
function countPages(pdf: Buffer) {
	const text = pdf.toString('latin1');
	const parts = [...text.matchAll(/\/ObjStm[^]*?stream\r?\n([^]*?)\r?\nendstream/g)].map(
		([, part]) => inflateSync(Buffer.from(part!, 'latin1')).toString('latin1'),
	);
	return [text, ...parts].join('\n').match(/\/Type\s*\/Page\b/g)?.length ?? 0;
}

type Print = (page: Page, button: Locator) => Promise<number | undefined>;

/**
 * `print` presses a page's print button and counts the sheets of paper. Chromium makes a PDF for
 * tests, and Firefox can print to a file without asking. WebKit offers neither, so there the count
 * is undefined and only the button is tested.
 */
export const test = base.extend<{ print: Print }, { printedFile: string }>({
	printedFile: [
		async ({}, use) => {
			const folder = await mkdtemp(join(tmpdir(), 'printed-'));
			await use(join(folder, 'page.pdf'));
			await rm(folder, { recursive: true });
		},
		{ scope: 'worker' },
	],
	launchOptions: [
		async ({ launchOptions, browserName, printedFile }, use) => {
			if (browserName !== 'firefox') return use(launchOptions);
			await use({
				...launchOptions,
				firefoxUserPrefs: {
					'print.always_print_silent': true,
					print_printer: 'Mozilla Save to PDF',
					[`${PRINTER}.print_to_file`]: true,
					[`${PRINTER}.print_to_filename`]: printedFile,
				},
			});
		},
		{ scope: 'worker' },
	],
	print: async ({ browserName, printedFile }, use) => {
		await use(async (page, button) => {
			if (browserName === 'firefox') {
				await rm(printedFile, { force: true });
				await button.click();
				const read = () => readFile(printedFile, 'latin1').catch(() => '');
				await expect.poll(read, { timeout: 15_000 }).toMatch(/%%EOF\s*$/);
				return countPages(await readFile(printedFile));
			}
			await page.evaluate(() => {
				window.print = () => sessionStorage.setItem('printed', 'yes');
			});
			await button.click();
			expect(await page.evaluate(() => sessionStorage.getItem('printed'))).toBe('yes');
			if (browserName === 'chromium')
				return countPages(await page.pdf({ preferCSSPageSize: true }));
		});
	},
});
