import { expect, test, type Page } from '@playwright/test';

const SEARCH = 'q=youth+football&postcode=E2+7DG&radius=5';
const areas = (page: Page) => page.locator('.leaflet-placePolygons-pane path');

// Map backgrounds are pictures from other sites. The tests need none of them.
test.beforeEach(({ context }) =>
	context.route(/arcgisonline|openstreetmap|googleapis|gstatic/, (route) => route.abort())
);

test('Funding opens first and carries the search to the other screens', async ({ page }) => {
	await page.goto('/');
	const tabs = page.getByRole('navigation', { name: 'Views' });
	await expect(tabs.getByRole('link', { name: 'Funding' })).toHaveAttribute('aria-current', 'page');
	await page.getByLabel('Issue or purpose').fill('youth football');
	await page.getByLabel('Postcode').fill('E2 7DG');
	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page).toHaveURL(/q=youth\+football/);
	await tabs.getByRole('link', { name: 'Partners' }).click();
	await expect(page.getByRole('link', { name: 'Marsh Lane Youth Club' })).toBeVisible();
	await expect(page).toHaveURL(/\/partners\?.*postcode=E2/);
});

test('a programme can be put on the verification board and is still there after a reload', async ({ page }) => {
	await page.goto(`/?${SEARCH}`);
	await page.getByRole('button', { name: /^Add to board/ }).first().click();
	await page.getByRole('link', { name: /^Your board/ }).click();
	const board = page.getByRole('region', { name: 'Your verification board' });
	await expect(board.getByRole('article')).toHaveCount(1);
	await page.clock.setFixedTime(new Date('2030-01-01T12:00:00Z'));
	await page.reload();
	await expect(board.getByRole('article')).toHaveCount(1);
	await expect(board.getByText('Needs a fresh check')).toBeVisible();
});

test('Partners compares any number of charities and counts shared trustees without naming them', async ({ page }) => {
	await page.goto(`/partners?${SEARCH}`);
	await page.getByRole('button', { name: 'Add the top 3 to compare' }).click();
	await page.getByRole('button', { name: /^Compare/ }).click();
	await expect(page.getByRole('table').first().getByRole('columnheader')).toHaveCount(5);
	await expect(page.getByText(/2 possible shared trustees/)).toBeVisible();
	await expect(page.locator('body')).not.toContainText('Alex Example');
	await page.getByRole('button', { name: 'Write a draft' }).click();
	await expect(page.getByRole('region', { name: 'Draft summary' })).toContainText('Marsh Lane Youth Club: yearly income £82,000');
});

test('Area picture opens a dossier for the borough or ward someone clicks', async ({ page }) => {
	await page.goto(`/area?${SEARCH}`);
	await expect(areas(page).first()).toBeAttached();
	await page.getByRole('button', { name: 'Bromley' }).first().click();
	const dossier = page.getByTestId('area-dossier');
	await expect(dossier.getByRole('heading', { name: 'Bromley' })).toBeVisible();
	await expect(dossier).toContainText('OGL-UK-3.0');

	await page.getByRole('radio', { name: 'Wards' }).check();
	await expect(page.locator('path[class*="london-wards"]').first()).toBeAttached();
	const map = (await page.locator('.peer-map').boundingBox())!;
	await page.mouse.click(map.x + map.width * 0.6, map.y + map.height * 0.65);
	await expect(dossier).toContainText(/Ward · E05/);
	await dossier.getByRole('button', { name: 'Close' }).click();
	await expect(dossier).toHaveCount(0);
});

test('Services come from a public directory, say how old they are and leave out ones nobody can contact', async ({ page }) => {
	await page.goto(`/area?${SEARCH}`);
	await page.getByRole('checkbox', { name: /Services in public directories/ }).check();
	await page.getByRole('combobox', { name: /^Directory/ }).selectOption('shropshire');
	await expect(page.getByRole('heading', { name: 'Tuesday lunch club' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Call 01234 567890' })).toBeVisible();
	await expect(page.getByText(/1 with no phone, email or website/)).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Tuesday lunch club' })).toBeVisible();
});

for (const [from, to] of [
	['/?place=1&pmode=needs&q=youth', /\/area\?.*layers=needs/],
	['/funders?purpose=youth', /\/\?q=youth/],
	['/grants?tab=awards&q=arts', /\/\?tab=awards&award=arts/],
	['/peers', /\/partners/]
] as const) {
	test(`the old address ${from} still leads somewhere useful`, async ({ page }) => {
		await page.goto(from);
		await expect(page).toHaveURL(to);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});
}

test('nothing overflows on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	for (const path of ['/', '/partners', '/area', '/sources', '/settings']) {
		await page.goto(`${path}?${SEARCH}`);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
		expect(extra, path).toBeLessThanOrEqual(0);
	}
});
