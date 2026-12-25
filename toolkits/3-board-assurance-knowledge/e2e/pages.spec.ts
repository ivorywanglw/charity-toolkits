import AxeBuilder from '@axe-core/playwright';
import { expect } from '@playwright/test';
import { loadExample } from './helpers.js';
import { test } from './print.js';

// A button that fades from grey to its own colour has too little contrast on the way.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const PAGES = [
	'/',
	'/rules/trustee-payments/',
	'/rules/reporting/',
	'/reviews/',
	'/induction/',
	'/charity/',
	'/about/',
	'/guidance/cc3/s6-6/'
];

for (const path of PAGES) {
	test(`${path} is accessible and fits the screen`, async ({ page }) => {
		const check = async () => {
			await page.goto(path, { waitUntil: 'networkidle' });
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(overflow).toBe(0);
		};
		await check();
		await loadExample(page);
		await check();
	});
}

test('a very long word in a title does not widen any page', async ({ page }) => {
	await loadExample(page);
	await page.evaluate(() => {
		const key = 'board-toolkit/1';
		const data = JSON.parse(localStorage.getItem(key)!);
		for (const item of data.items) item.title = 'long'.repeat(20);
		localStorage.setItem(key, JSON.stringify(data));
	});
	for (const path of ['/', '/rules/conflicts/', '/reviews/', '/induction/']) {
		await page.goto(path, { waitUntil: 'networkidle' });
		await expect(page.getByText('long'.repeat(20)).first()).toBeAttached();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow, path).toBe(0);
	}
});

for (const [colours, reading] of [
	['Dark', false],
	['Light', true],
	['Dark', true]
] as const) {
	const look = `${colours.toLowerCase()}${reading ? ' and easier to read' : ''}`;
	test(`every page is accessible and fits in the ${look} look`, async ({ page }) => {
		await loadExample(page);
		await page.getByText('Display', { exact: true }).click();
		await page.getByRole('radio', { name: colours, exact: true }).check();
		await page.getByRole('checkbox', { name: 'Easier to read' }).setChecked(reading);
		for (const path of PAGES) {
			await page.goto(path, { waitUntil: 'networkidle' });
			await expect(page.locator('html')).toHaveAttribute('data-theme', colours.toLowerCase());
			await expect(page.locator('html')).toHaveAttribute(
				'data-read',
				reading ? 'easy' : 'standard'
			);
			const { violations } = await new AxeBuilder({ page })
				.options({ rules: { 'color-contrast-enhanced': { enabled: reading } } })
				.analyze();
			expect(violations.map(({ id, nodes }) => [path, id, nodes[0]?.html])).toEqual([]);
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(overflow, path).toBe(0);
		}
	});
}

test('the chosen look follows the device until somebody chooses, and never reaches paper', async ({
	page
}) => {
	const look = () =>
		page.evaluate(() => {
			const { backgroundColor, color, fontFamily, fontSize } = getComputedStyle(
				document.documentElement
			);
			return { backgroundColor, color, fontFamily, fontSize };
		});
	await page.goto('/induction/');
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	await page.emulateMedia({ media: 'print' });
	const printed = await look();
	await page.emulateMedia({ media: 'screen', colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	expect(await page.evaluate(() => localStorage.getItem('toolkit-display'))).toBeNull();

	// By keyboard alone. Escape closes the menu and returns to its button.
	const menu = page.locator('toolkit-display summary');
	await menu.focus();
	await page.keyboard.press('Enter');
	await page.getByRole('checkbox', { name: 'Easier to read' }).focus();
	await page.keyboard.press('Space');
	await expect(page.locator('html')).toHaveAttribute('data-read', 'easy');
	await page.keyboard.press('Escape');
	await expect(menu).toBeFocused();
	await expect(page.getByRole('checkbox', { name: 'Easier to read' })).toBeHidden();

	await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
	expect(await look()).toEqual(printed);
});

test('the dialogs are accessible', async ({ page }) => {
	await loadExample(page);
	for (const name of ['Add a document', 'Record a review of Risk register']) {
		await page.getByRole('button', { name }).click();
		const { violations } = await new AxeBuilder({ page }).include('dialog[open]').analyze();
		expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([]);
		await page.keyboard.press('Escape');
	}
});

// Half full is the most text that still gets the larger print.
for (const { filled, share } of [
	{ filled: 'as full as it gets', share: 1 },
	{ filled: 'half full', share: 0.6 }
]) {
	for (const font of ['its own font', 'a substitute font']) {
		test(`the induction page prints on one side of A4 when it is ${filled}, in ${font}`, async ({
			page,
			print,
			browserName
		}) => {
			if (font === 'a substitute font') await page.route('**/*.woff2', (route) => route.abort());
			await loadExample(page);
			// The longest text that the forms accept, in every place that reaches the page.
			await page.evaluate((share) => {
				const key = 'board-toolkit/1';
				const data = JSON.parse(localStorage.getItem(key)!);
				const words = (length: number) =>
					'governance matters to us '.repeat(20).slice(0, length * share - 1);
				data.profile.name = words(120);
				data.profile.purposes = words(240);
				data.items = data.items.slice(0, 8).map((item: object, index: number) => ({
					...item,
					kind: index === 0 ? 'governing-document' : 'decision',
					title: `${index} ${words(78)}`,
					says: words(120),
					ownerRole: `${index} ${words(38)}`,
					onInductionPage: true
				}));
				localStorage.setItem(key, JSON.stringify(data));
			}, share);
			await page.goto('/induction/');
			await page.getByLabel('Who is it for?').selectOption('Treasurer');
			await expect(page.getByText('check that financial controls work')).toBeVisible();
			await expect(
				page
					.getByRole('article')
					.getByText(/^7 governance/)
					.first()
			).toBeVisible();
			await page.evaluate(() => document.fonts.ready);
			const sheets = await print(page, page.getByRole('button', { name: 'Print the page' }));
			expect(sheets).toBe(browserName === 'webkit' ? undefined : 1);

			// Fonts differ a little between computers, so the fullest page must leave some room.
			await page.emulateMedia({ media: 'print' });
			const millimetre = 96 / 25.4;
			await page.setViewportSize({ width: Math.round((210 - 24) * millimetre), height: 900 });
			const height = await page.getByRole('article').evaluate((sheet) => sheet.scrollHeight);
			expect(height / ((297 - 20) * millimetre)).toBeLessThan(0.95);
		});
	}
}

test('a search that matches nothing still leaves every topic to choose from', async ({ page }) => {
	await page.goto('/');
	const topics = page.getByRole('rowheader');
	const all = await topics.count();
	const search = page.getByLabel('What are you dealing with?');
	await search.fill('xylophone');
	await expect(page.getByText('No topic matches “xylophone”')).toBeVisible();
	await expect(topics).toHaveCount(all);
	await search.fill('theft');
	await expect(topics.first()).toContainText('When something goes wrong');
	expect(await topics.count()).toBeLessThan(all);

	// Only the guidance knows about loans, so it comes before the seventeen topics.
	await search.fill('loan');
	const guidance = page.getByRole('region', { name: 'In the Charity Commission’s guidance' });
	await expect(guidance.getByRole('link').first()).toBeVisible();
	const top = async (part: typeof guidance) => (await part.boundingBox())!.y;
	expect(await top(guidance)).toBeLessThan(await top(topics.first()));
});
