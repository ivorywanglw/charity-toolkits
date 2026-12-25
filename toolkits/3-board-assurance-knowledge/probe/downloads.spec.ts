import { expect, test, type Page } from '@playwright/test';
import { loadExample } from '../e2e/helpers.js';

const ROUNDS = Number(process.env.ROUNDS ?? 40);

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

async function rounds(page: Page, label: string, name: string, between: () => Promise<unknown>) {
	const lost: string[] = [];
	for (let round = 1; round <= ROUNDS; round++) {
		await between();
		const result = await save(page, name);
		if (!result.ok) {
			const again = await save(page, name);
			lost.push(JSON.stringify({ round, ...result, secondPress: again.ok }));
		}
	}
	console.log(`PROBE ${test.info().project.name} | ${label} | lost ${lost.length}/${ROUNDS} ${lost.join(' ')}`);
}

for (const pause of [0, 1500]) {
	test(`same page, ${pause} ms apart`, async ({ page }) => {
		await watch(page);
		await loadExample(page);
		await page.goto('/charity/');
		let turn = 0;
		await rounds(page, `same page, ${pause} ms`, 'Download the records', async () => {
			await page.getByLabel('Charity number').fill(turn++ % 2 ? '01234567' : 'SC212345');
			await page.waitForTimeout(pause);
		});
	});
}

test('page loaded again each time', async ({ page }) => {
	await watch(page);
	await loadExample(page);
	await page.goto('/charity/');
	await rounds(page, 'reloaded', 'Download the records', () => page.reload());
});

test('a bare page with none of our code', async ({ page }) => {
	await watch(page);
	await page.route('**/bare.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><button>Save</button><script>
				document.querySelector('button').onclick = () => {
					const url = URL.createObjectURL(new Blob(['{}'], { type: 'application/json' }));
					const link = document.createElement('a');
					link.href = url;
					link.download = 'bare.json';
					link.click();
					setTimeout(() => URL.revokeObjectURL(url), 10000);
				};
			</script>`
		})
	);
	await page.goto('/bare.html');
	await rounds(page, 'bare page', 'Save', async () => {});
	expect(true).toBe(true);
});
