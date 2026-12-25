import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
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

test('works when the scripts arrive late', async ({ page }) => {
	await page.route('**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1200));
		await route.continue();
	});
	await page.goto('/', { waitUntil: 'commit' });
	const loading = page.getByText('This page is still loading');
	await expect(loading).toBeVisible();
	await page.getByLabel('Issue or purpose').fill('youth football');
	await expect(loading).toHaveCount(0);
	await page.getByLabel('Your charity number').fill('1000001');
	await page.getByLabel('Size of charity').selectOption('Under £100k');
	await page.waitForLoadState('networkidle');
	await page.getByRole('button', { name: 'Search', exact: true }).click();
	await expect(page).toHaveURL(/q=youth\+football&number=1000001.*&size=/);

	await page.goto(`/?${SEARCH}`, { waitUntil: 'commit' });
	await page.getByLabel('Amount (£)').fill('5000');
	await page.reload();
	await expect(page.getByLabel('Amount (£)')).toHaveValue('5000');

	await page.goto(`/area?${SEARCH}`, { waitUntil: 'commit' });
	const services = page.getByRole('checkbox', { name: /Services in public directories/ });
	await services.check();
	await expect(page.getByRole('combobox', { name: /^Directory/ })).toBeVisible();
	await expect(services).toBeChecked();
});

test('a page whose scripts never arrive says so and offers to load again', async ({ page }) => {
	await page.route('**/*.js', (route) => route.abort());
	await page.goto(`/?${SEARCH}`);
	await expect(page.getByText('This page is still loading')).toBeVisible();
	await page.unroute('**/*.js');
	await page.getByRole('link', { name: 'load it again' }).click();
	await expect(page.getByLabel('Issue or purpose')).toBeEnabled();
	await expect(page.getByLabel('Issue or purpose')).toHaveValue('youth football');
});

test('a browser without JavaScript is told that the page needs it', async ({ browser }) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto('/');
	// Playwright's own text checks skip this element.
	const note = page.locator('main noscript');
	await expect(note).toBeVisible();
	expect(await note.innerText()).toBe('It needs JavaScript, which is off in this browser.');
	await context.close();
});

test('a programme can be put on the verification board and is still there after a reload', async ({
	page
}) => {
	await page.goto(`/?${SEARCH}`);
	await page
		.getByRole('button', { name: /^Add to board/ })
		.first()
		.click();
	await page.getByRole('link', { name: /^Your board/ }).click();
	const board = page.getByRole('region', { name: 'Your verification board' });
	await expect(board.getByRole('article')).toHaveCount(1);
	await page.clock.setFixedTime(new Date('2030-01-01T12:00:00Z'));
	await page.reload();
	await expect(board.getByRole('article')).toHaveCount(1);
	await expect(board.getByText('Needs a fresh check')).toBeVisible();
});

test('confirmed facts can be saved, corrected and withdrawn', async ({ page }) => {
	const save = async () => {
		const file = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download file' }).click();
		return JSON.parse(await readFile(await (await file).path(), 'utf8'));
	};
	await page.goto(`/?${SEARCH}`);
	await page
		.getByRole('button', { name: /^Add to board/ })
		.first()
		.click();
	await page.getByRole('link', { name: /^Your board/ }).click();
	const open = page
		.getByRole('listitem')
		.filter({ hasText: 'Applications are open to new applicants' });
	await open.getByRole('button').click();
	await open.getByRole('radio', { name: 'Yes' }).check();
	await open.getByLabel(/What the funder says/).fill('We are open all year.');
	await open.getByRole('button', { name: 'Save' }).click();
	await page.getByText('Save confirmed facts as a file').click();
	await page.getByLabel('Your organisation').fill('Elm Trust');
	await page.getByLabel('Role of whoever checked them').selectOption('Fundraiser');
	const first = await save();
	expect(first.owner).toMatchObject({ name: 'Elm Trust', org_id: null });
	expect(first.records).toMatchObject([{ state: 'confirmed', value: true, supersedes: null }]);

	await page.getByLabel('Role of whoever checked them').selectOption('Trustee');
	const again = await save();
	expect(again.records).toEqual(first.records);
	expect(again.sources).toEqual(first.sources);

	const title = first.sources[0].title;
	await page.getByRole('button', { name: /^Remove/ }).click();
	const stored = await page.evaluate(() => localStorage.getItem('toolkit1_withdrawn_programmes'));
	expect(stored).toContain(first.records[0].id);
	expect(stored).not.toContain(title);
	expect(stored).not.toContain('http');
	await expect(page.getByText(/It also withdraws 1 answer/)).toBeVisible();
	const second = await save();
	expect(second.records).toMatchObject([
		{ state: 'withdrawn', value: null, supersedes: first.records[0].id }
	]);
});

test('an amount that cannot be right is left out, and the page says so', async ({ page }) => {
	await page.goto(`/?${SEARCH}`);
	await page
		.getByRole('button', { name: /^Add to board/ })
		.first()
		.waitFor();
	const amount = page.getByLabel('Amount (£)');
	await expect(async () => {
		await amount.fill('0');
		await expect(page.getByText(/must be more than £0/)).toBeVisible({ timeout: 500 });
	}).toPass();
	await expect(page.getByRole('button', { name: /^Add to board/ }).first()).toBeVisible();
	await amount.fill('8000');
	await expect(page.getByText(/must be more than £0/)).toHaveCount(0);
});

test('a saved start date that has passed does not empty the list', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('toolkit1_project', JSON.stringify({ startDate: '2020-01-01' }))
	);
	await page.goto(`/?${SEARCH}`);
	await expect(page.getByText(/This date has passed/)).toBeVisible();
	await expect(page.getByRole('button', { name: /^Add to board/ }).first()).toBeVisible();
});

test('the map gives up on a background that will not load', async ({ page }) => {
	let asked = 0;
	page.on('request', (request) => {
		if (request.url().includes('arcgisonline')) asked++;
	});
	const fallback = page.waitForRequest(/tile\.openstreetmap/);
	await page.goto(`/area?${SEARCH}`);
	await fallback;
	await page.waitForTimeout(1500);
	expect(asked).toBeLessThan(100);
});

test('your charity stays on top, and the key shows the marks the map uses', async ({ page }) => {
	// In the invented register, Marsh Lane shares its address with another charity.
	await page.goto(
		'/area?layers=peers,services&number=1000001&q=youth+football&postcode=E2+7DG&radius=5&p.feed=shropshire'
	);
	const own = page.getByRole('button', { name: 'Your charity: Marsh Lane Youth Club' });
	await expect(own).toBeVisible();
	await expect(
		page.getByRole('button', { name: /^Charity from your search: Shared Office/ })
	).toBeAttached();
	const onTop = await own.evaluate((mark) => {
		const box = mark.getBoundingClientRect();
		return mark.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
	});
	expect(onTop).toBe(true);
	const look = (selector: string) =>
		page
			.locator(`${selector} svg`)
			.evaluateAll((marks) =>
				marks.map(
					(m) => `${m.getAttribute('data-mark')} ${m.querySelector('g')!.getAttribute('fill')}`
				)
			);
	await expect(page.locator('.place-mark')).toHaveCount(1);
	const key = await look('.map-overlay');
	expect(key).toHaveLength(4);
	expect(new Set(key.map((k) => k.split(' ')[0])).size).toBe(4);
	expect([...new Set(await look('.map-mark'))].sort()).toEqual([...key].sort());

	await own.focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('.peer-map-popup')).toContainText('Marsh Lane Youth Club');
	await expect(own).toBeFocused();

	await page.setViewportSize({ width: 390, height: 800 });
	await page.reload();
	const folded = page.locator('.map-overlay');
	await expect(folded.getByText('Your charity')).toBeHidden();
	await folded.getByText('Key').click();
	await expect(folded.getByText('Your charity')).toBeVisible();
});

test('a charity number shows what the register says and when, or that the charity was removed', async ({
	page
}) => {
	await page.goto('/partners?number=1000001');
	const search = page.getByRole('region', { name: 'Your search' });
	await expect(search).toContainText(
		'Marsh Lane Youth Club (registered, £82,000 in the year to 31 Mar 2026)'
	);
	await expect(search).toContainText('Youth football and evening sessions');
	await expect(search).toContainText('From the register for England and Wales, 25 Dec 2026');
	await expect(
		page.getByText(/on the register for England and Wales, as it stood on 25 Dec 2026/)
	).toBeVisible();

	await page.goto('/partners?number=1000007');
	await expect(page.getByRole('alert')).toContainText(
		'Old Mill Boxing Club was removed from the register for England and Wales on 29 Feb 2024'
	);
	await page.goto('/partners?number=1999999');
	await expect(page.getByRole('alert')).toContainText('has no charity with the number 1999999');
});

test('a register link leads to the regulator’s own page', async ({ request }) => {
	const known = await request.get('/charity/ew/1000001', { maxRedirects: 0 });
	expect(known.status()).toBe(303);
	expect(known.headers().location).toMatch(
		/^https:\/\/register-of-charities\.charitycommission\.gov\.uk\/.*\/1000002$/
	);
	for (const wrong of ['ew/1999999', 'constructor/1', 'ew/SC012345'])
		expect((await request.get(`/charity/${wrong}`, { maxRedirects: 0 })).status(), wrong).toBe(404);
});

test('Partners says which trustees were counted, and never calls an unchecked charity clear', async ({
	page
}) => {
	const profile = (shared: unknown[] = []) => ({
		name: '',
		areas: [],
		ukcat: [],
		shared_trustees: shared
	});
	const copies: Record<string, unknown> = {
		'01': { 1000001: profile([[1000002, 2, 'trustee_id']]) },
		'02': { 1000002: profile() },
		'03': { 1000003: profile() }
	};
	await page.route('**/charities/profiles/*.json', (route) =>
		route.fulfill({ json: copies[route.request().url().slice(-7, -5)] ?? {} })
	);
	await page.goto(`/partners?${SEARCH}&number=1000001`);
	const card = page.getByRole('region', { name: 'Trustees in common' });
	for (const name of ['Riverside', 'Canal Street'])
		await page.getByRole('button', { name: new RegExp(`^Compare.*${name}`) }).click();
	await expect(card).toContainText(
		'Marsh Lane Youth Club and Riverside Football for All: 2 trustees'
	);
	await expect(card).toContainText(
		'We compared 3 charities as they stood on 4 Dec 2026 and found no other trustee in common'
	);
	await expect(card).not.toContainText('Not compared');
	await page.getByRole('button', { name: /^Compare.*Bow Youth/ }).click();
	await expect(card).toContainText('Not compared: Bow Youth Sports Project');
	await expect(card.getByRole('link', { name: 'Bow Youth Sports Project' })).toHaveAttribute(
		'href',
		/\/1000005\/trustees$/
	);
	await expect(card.getByRole('link', { name: 'your own list' })).toHaveAttribute(
		'href',
		/\/1000002\/trustees$/
	);
});

test('Partners asks the register for the order someone chooses, and the other views do not', async ({
	page
}) => {
	await page.goto(`/partners?${SEARCH}`);
	const order = page.getByLabel('Sort by');
	const first = page
		.getByRole('region', { name: 'Charities like yours' })
		.getByRole('heading', { level: 3 })
		.first();
	await order.focus();
	await order.selectOption('Largest income');
	await expect(page).toHaveURL(/sort=income/);
	await expect(first).toHaveText('Bow Youth Sports Project');
	await expect(order).toBeFocused();
	await order.selectOption('Nearest');
	await expect(first).toHaveText('Riverside Football for All');
	await expect(page.getByRole('link', { name: 'Funding', exact: true })).not.toHaveAttribute(
		'href',
		/sort=/
	);
});

test('Partners compares any number of charities', async ({ page }) => {
	await page.goto(`/partners?${SEARCH}`);
	await page.getByRole('button', { name: 'Add the top 3 to compare' }).click();
	await page.getByRole('button', { name: /^Compare.*Bow Youth/ }).click();
	await expect(page.getByRole('table').first().getByRole('columnheader')).toHaveCount(5);
	await page.getByRole('button', { name: 'Write a draft' }).click();
	await expect(page.getByRole('region', { name: 'Draft summary' })).toContainText(
		'Marsh Lane Youth Club: yearly income £82,000'
	);
});

test('Area picture opens a dossier for the borough or ward someone clicks', async ({ page }) => {
	await page.goto(`/area?${SEARCH}`);
	await expect(areas(page).first()).toBeAttached();
	await page.getByRole('button', { name: 'Bromley' }).first().click();
	const dossier = page.getByTestId('area-dossier');
	await expect(dossier.getByRole('heading', { name: 'Bromley' })).toBeVisible();
	await expect(dossier).toContainText('OGL-UK-3.0');
	await expect(dossier).toContainText(/charities are registered at an address here/);
	await expect(
		dossier.getByRole('heading', { name: 'Activity sessions listed here' })
	).toBeVisible();

	await page.getByRole('radio', { name: 'Wards' }).check();
	await expect(page.locator('path[class*="london-wards"]').first()).toBeAttached();
	const map = (await page.locator('.peer-map').boundingBox())!;
	await page.mouse.click(map.x + map.width * 0.6, map.y + map.height * 0.65);
	await expect(dossier).toContainText(/Ward · E05/);
	await dossier.getByRole('button', { name: 'Close' }).click();
	await expect(dossier).toHaveCount(0);
});

test('Area picture offers one measure for each need, and says when a link opens one that has gone', async ({
	page
}) => {
	await page.goto('/area?layers=needs&p.indicator=census21_bad_health');
	await expect(areas(page).first()).toBeAttached();
	const gone = page.getByText(/^This link opened a measure that is no longer shown/);
	await expect(gone).toContainText('The map shows “Residents aged 65 and over” instead');
	await page.getByText('Change the indicator (16 to choose from)').click();
	const duty = page.getByRole('radio', {
		name: 'Households the council must help with homelessness'
	});
	await expect(duty).toHaveAccessibleDescription(
		/prevent homelessness.*in those three months.*1 April 2026 to 30 June 2026 \(provisional\)\. Boroughs only\. Source: Statutory homelessness/
	);
	await duty.check();
	await expect(page).toHaveURL(/p\.indicator=mhclg_hl_owed_duty/);
	await expect(gone).toHaveCount(0);

	await page.goto('/area?layers=expansion&p.expansion.indicator=imd25_education_score');
	await expect(gone).toContainText('Disabled residents whose daily life is limited a lot');
	await expect(page.getByLabel(/^Need indicator/).getByRole('option')).toHaveCount(15);
});

test('Services come from a public directory, say how old they are and leave out ones nobody can contact', async ({
	page
}) => {
	await page.goto(`/area?${SEARCH}`);
	await page.getByRole('checkbox', { name: /Services in public directories/ }).check();
	await page.getByRole('combobox', { name: /^Directory/ }).selectOption('shropshire');
	await expect(page.getByRole('heading', { name: 'Tuesday lunch club' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Call 01234 567890' })).toBeVisible();
	await expect(page.getByText(/1 with no phone, email or website/)).toBeVisible();
	await expect(
		page.getByRole('link', { name: 'Report a problem with Tuesday lunch club' })
	).toHaveAttribute('href', /^mailto:directory@shropshire\.gov\.uk\?/);
	const next = page.getByRole('button', { name: 'Next' });
	await next.click();
	await expect(page.getByText(/^Page 2 could not be read/)).toBeVisible();
	await next.click();
	await expect(page.getByRole('heading', { name: 'Tuesday lunch club' })).toBeVisible();
	const choir = page.getByRole('listitem').filter({ hasText: 'Friday choir' });
	await expect(choir.getByText('Closed', { exact: true })).toBeVisible();
	await expect(choir).toContainText('Listing published by Shropshire Council');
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

test('Settings says why a charity number cannot be right', async ({ page }) => {
	await page.goto('/settings');
	const number = page.getByLabel('Charity number');
	const says = async (typed: string, words: string | RegExp) => {
		await number.fill(typed);
		await number.blur();
		await expect(number).toHaveAccessibleDescription(words);
	};
	await says('01234567', /This looks like a company number/);
	await expect(number).toHaveAttribute('aria-invalid', 'true');
	await says('100166', /This cannot be right.*choose that under Search/);
	await expect(page.getByText('Until you correct it, the file of confirmed facts')).toBeVisible();
	await says('1 069 833', '');
	await page.reload();
	await expect(number).toHaveValue('1 069 833');
});

test('the search reads a number spelled as in Settings', async ({ page }) => {
	for (const number of ['1,164,277', 'GB–CHC–1164277']) {
		await page.goto(`/?q=food&number=${encodeURIComponent(number)}`);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.getByText('is not a charity number')).toHaveCount(0);
	}
	await page.goto('/?q=food&number=abc');
	await expect(page.getByText('is not a charity number').first()).toBeVisible();
});

test('a copy brings everything back after the browser has deleted it', async ({ page }) => {
	await page.goto(`/?${SEARCH}`);
	await page.getByLabel('Amount (£)').fill('8000');
	await page
		.getByRole('button', { name: /^Add to board/ })
		.first()
		.click();
	await page.goto(`/partners?${SEARCH}`);
	await page.getByRole('button', { name: 'Add the top 3 to compare' }).click();
	await page.getByRole('button', { name: 'Save workspace' }).click();

	await page.getByRole('contentinfo').getByRole('link', { name: 'Save a copy' }).click();
	const panel = page.getByRole('region', { name: 'Keep a copy' });
	await expect(panel).toBeInViewport();
	const downloading = page.waitForEvent('download');
	await panel.getByRole('button', { name: 'Save a copy' }).click();
	const copy = await readFile(await (await downloading).path());

	await page.evaluate(() => localStorage.clear());
	await page.reload();
	const open = (name: string, buffer: Buffer) =>
		panel
			.getByLabel('Restore a copy')
			.setInputFiles({ name, mimeType: 'application/json', buffer });
	await open('cut.json', copy.subarray(0, 300));
	await expect(panel).toContainText('Nothing has changed.');
	await open('edited.json', Buffer.from(String(copy).replace('8000', '9000')));
	await expect(panel).toContainText('Somebody changed this file');
	await panel.getByRole('button', { name: 'Keep what is here' }).click();
	await open('copy.json', copy);
	await expect(panel).toContainText('It replaces everything here now');
	await expect(panel).not.toContainText('Somebody changed this file');
	const held = '1 programme on the board, 3 shortlisted charities and 1 saved workspace';
	await expect(panel).toContainText(`has ${held}. It replaces everything here now`);
	await expect(panel).toContainText('0 programmes on the board');
	await panel.getByRole('button', { name: 'Replace with this copy' }).click();
	await expect(panel).toContainText(/The copy from .* is back/);

	// On an iPhone 13, the warning is in the same view as the top of the board.
	await page.setViewportSize({ width: 390, height: 664 });
	await page.goto('/?tab=board');
	const board = page.getByRole('region', { name: 'Your verification board' });
	await expect(board.getByRole('article')).toHaveCount(1);
	await board.evaluate((node) => node.scrollIntoView());
	await expect(board.getByText('Some browsers delete saved work')).toBeInViewport();
	await page.goto('/');
	await expect(page.getByLabel('Amount (£)')).toHaveValue('8000');
	await expect(page.getByText('Saved (1)')).toBeVisible();
});

test('a restored copy stays whole when the toolkit is open in a second tab', async ({ page }) => {
	await page.goto('/settings');
	const name = page.getByLabel('Name', { exact: true });
	const save = async (value: string) => {
		await name.fill(value);
		await name.blur();
	};
	await save('Elm Trust');
	const downloading = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save a copy' }).click();
	const copy = await (await downloading).path();
	const second = await page.context().newPage();
	await second.goto('/settings');
	const nameThere = second.getByLabel('Name', { exact: true });
	await expect(nameThere).toHaveValue('Elm Trust');
	// The second tab used to write its old settings back, but only in some of the restores.
	for (let i = 0; i < 6; i++) {
		await save('Oak Trust');
		await expect(nameThere).toHaveValue('Oak Trust');
		await page.getByLabel('Restore a copy').setInputFiles(copy);
		await page.getByRole('button', { name: 'Replace with this copy' }).click();
		await expect(nameThere).toHaveValue('Elm Trust');
		await expect(name).toHaveValue('Elm Trust');
	}
});

test('work can still be saved as a copy when the browser refuses to store it', async ({ page }) => {
	await page.goto(`/?${SEARCH}`);
	await page.evaluate(() => {
		Storage.prototype.setItem = () => {
			throw new DOMException('Full', 'QuotaExceededError');
		};
	});
	await page
		.getByRole('button', { name: /^Add to board/ })
		.first()
		.click();
	await page.getByRole('alert').getByRole('link', { name: 'Save a copy' }).click();
	const downloading = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save a copy' }).click();
	const copy = JSON.parse(String(await readFile(await (await downloading).path())));
	expect(copy.board).toHaveLength(1);
});

test('a lost connection still warns that the browser may delete work', async ({ page }) => {
	await page.goto(`/?${SEARCH}`);
	// Until its scripts run, a page leaves the click to the browser, which has its own error page.
	await expect(page.getByLabel('Amount (£)')).toBeEnabled();
	await page.context().setOffline(true);
	await page
		.getByRole('banner')
		.getByRole('link', { name: /^Partners/ })
		.click();
	await expect(page.getByRole('heading', { name: 'That did not work' })).toBeVisible();
	await expect(page.getByRole('main')).toContainText('Some browsers delete saved work');
});

test('nothing overflows on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 740 });
	for (const path of ['/', '/partners', '/area', '/sources', '/settings']) {
		await page.goto(`${path}?${SEARCH}`);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
		expect(extra, path).toBeLessThanOrEqual(0);
	}
	// Beside the status, a title had about 90 pixels, and a word such as "Refurbishment" broke.
	await page.goto(`/?${SEARCH}`);
	const title = page.getByRole('article').first().getByRole('heading');
	expect((await title.boundingBox())?.width).toBeGreaterThan(180);
});

const choose = (page: Page, colours: string, easier: boolean) =>
	page.addInitScript((look) => localStorage.setItem('toolkit-display', JSON.stringify(look)), {
		theme: colours,
		easy: easier
	});

for (const [colours, easier] of [
	['light', false],
	['dark', false],
	['light', true],
	['dark', true]
] as const) {
	test(`every page can be read and fits a phone: ${colours}${easier ? ', easier to read' : ''}`, async ({
		page
	}) => {
		test.setTimeout(120_000);
		await choose(page, colours, easier);
		for (const path of [
			`/?${SEARCH}`,
			'/?tab=board',
			`/partners?${SEARCH}&number=1000001`,
			`/area?${SEARCH}&layers=peers,needs,services&p.feed=shropshire`,
			`/area?${SEARCH}&layers=expansion,around`,
			'/',
			'/sources',
			'/settings'
		]) {
			// The phone comes first: WebKit can keep the old page width after a window gets narrower.
			await page.setViewportSize({ width: 375, height: 740 });
			await page.goto(path, { waitUntil: 'networkidle' });
			await expect(page.locator('html')).toHaveAttribute('data-theme', colours);
			await expect(page.getByRole('link', { name: 'Place, Partnerships & Funding' })).toBeVisible();
			// If the page scrolls sideways, this hides one part after another to name the one that causes it.
			const wide = await page.evaluate(() => {
				const scrolls = () => document.documentElement.scrollWidth > innerWidth;
				if (!scrolls()) return null;
				const show = (e: Element, display: string) =>
					(e as HTMLElement).style.setProperty('display', display, 'important');
				let cause: Element = document.body;
				for (let next: Element | undefined = cause; next;) {
					cause = next;
					next = [...cause.children].find((part) => {
						const before = getComputedStyle(part).display;
						show(part, 'none');
						if (scrolls()) return false;
						show(part, before);
						return true;
					});
				}
				return cause.outerHTML.slice(0, 300);
			});
			expect.soft(wide, path).toBeNull();

			await page.setViewportSize({ width: 1440, height: 960 });
			const { violations } = await new AxeBuilder({ page })
				.options({ rules: { 'color-contrast-enhanced': { enabled: easier } } })
				.analyze();
			expect
				.soft(
					violations.map(({ id, nodes }) => [id, ...nodes.slice(0, 3).map((n) => n.html)]),
					path
				)
				.toEqual([]);
		}
	});
}

test('the search radius lies on top of the shading, and a borough inside it can be chosen', async ({
	page
}) => {
	await page.goto('/area?layers=needs,around');
	const radius = page.locator('path.place-poly-around-radius');
	await expect(page.locator('path.place-scale').first()).toBeAttached();
	await expect(radius).toBeAttached();
	// The layers arrive one by one, and the map moves to show them.
	await expect(async () => {
		const [above, spot] = await radius.evaluate((line) => {
			const { x, y, width, height } = line.getBoundingClientRect();
			const above = [...document.querySelectorAll('path.place-scale')].every(
				(area) => area.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING
			);
			// A point near the middle of the circle that no mark covers.
			for (let dy = 0.3; dy < 0.7; dy += 0.02)
				for (let dx = 0.3; dx < 0.7; dx += 0.02) {
					const at = { x: x + width * dx, y: y + height * dy };
					if (document.elementFromPoint(at.x, at.y)?.matches('path.place-scale'))
						return [above, at] as const;
				}
			return [above, null] as const;
		});
		expect(above).toBe(true);
		expect(spot).not.toBeNull();
		await page.mouse.click(spot!.x, spot!.y);
		await expect(page.locator('path.place-scale.is-selected')).toHaveCount(1, { timeout: 1000 });
	}).toPass();
});

test('an area on the map has the colour that the key shows for it', async ({ page }) => {
	// The colour of land on the background map.
	await page.route(/arcgisonline|openstreetmap/, (route) =>
		route.fulfill({
			contentType: 'image/svg+xml',
			body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#f5f3e2"/></svg>'
		})
	);
	for (const colours of ['light', 'dark']) {
		await page.goto('/area?layers=needs');
		await page.evaluate(
			(theme) => localStorage.setItem('toolkit-display', JSON.stringify({ theme })),
			colours
		);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('html')).toHaveAttribute('data-theme', colours);
		await expect(page.locator('path.place-scale')).toHaveCount(33);
		const image = (await page.screenshot({ scale: 'css' })).toString('base64');
		const areas = await page.evaluate(async (source) => {
			const picture = new Image();
			picture.src = `data:image/png;base64,${source}`;
			await picture.decode();
			const canvas = Object.assign(document.createElement('canvas'), {
				width: innerWidth,
				height: innerHeight
			});
			const paint = canvas.getContext('2d')!;
			paint.drawImage(picture, 0, 0, innerWidth, innerHeight);
			const rgb = (colour: string) => colour.match(/\d+/g)!.map(Number);
			const key = [...document.querySelectorAll('.legend .swatch')].map(
				(swatch) => getComputedStyle(swatch).backgroundColor
			);
			return [...document.querySelectorAll('path.place-scale')].flatMap((area) => {
				const { x, y, width, height } = area.getBoundingClientRect();
				const at = [x + width / 2, y + height / 2] as const;
				if (document.elementFromPoint(...at) !== area) return [];
				const seen = paint.getImageData(...at, 1, 1).data;
				const far = (colour: string) => Math.hypot(...rgb(colour).map((part, i) => part - seen[i]));
				return [
					{
						fill: getComputedStyle(area).fill,
						nearest: key.toSorted((a, b) => far(a) - far(b))[0],
						far: Math.round(far(getComputedStyle(area).fill))
					}
				];
			});
		}, image);
		expect(new Set(areas.map((area) => area.fill)).size, colours).toBe(5);
		for (const area of areas) {
			expect.soft(area.nearest, colours).toBe(area.fill);
			expect.soft(area.far, colours).toBeLessThan(30);
		}
	}
});

test('the pop-up of a mark opens whole between the key and the credits', async ({ page }) => {
	test.setTimeout(60_000);
	const key = page.locator('.map-overlay');
	const credits = page.locator('.leaflet-control-attribution');
	const popup = page.locator('.leaflet-popup-content-wrapper');
	const marks = page.locator('.pm-marker');
	for (const [width, height, easier] of [
		[1440, 960, false],
		[375, 667, false],
		[375, 667, true]
	] as const) {
		await page.setViewportSize({ width, height });
		await page.goto(`/area?${SEARCH}&layers=peers`);
		await page.evaluate(
			(easy) => localStorage.setItem('toolkit-display', JSON.stringify({ easy })),
			easier
		);
		await page.reload({ waitUntil: 'networkidle' });
		for (let i = 0; i < (await marks.count()); i++) {
			await marks.nth(i).focus();
			await page.keyboard.press('Enter');
			await expect(async () => {
				await expect(popup).toHaveCount(1);
				const [shown, above, below] = await Promise.all(
					[popup, key, credits].map((part) => part.boundingBox())
				);
				const mark = `mark ${i} at ${width}${easier ? ', easier to read' : ''}`;
				expect(shown!.y, mark).toBeGreaterThanOrEqual(above!.y + above!.height);
				expect(shown!.y + shown!.height, mark).toBeLessThanOrEqual(below!.y);
			}).toPass({ timeout: 4000 });
		}
	}
	const link = popup.getByRole('link', { name: 'Register profile' });
	await link.focus();
	await expect(link).toBeInViewport({ ratio: 1 });
});

test('the network opens as a drawing on a computer and as a table on a phone', async ({ page }) => {
	for (const [width, view] of [
		[1440, 'Graph'],
		[375, 'Table']
	] as const) {
		await page.setViewportSize({ width, height: 960 });
		await page.goto(`/area?${SEARCH}&layers=peers`);
		await page.getByRole('button', { name: /search: Marsh Lane Youth Club/ }).focus();
		await page.keyboard.press('Enter');
		await page.locator('summary', { hasText: 'Network' }).click();
		await expect(
			page.getByRole('group', { name: 'Network view' }).getByRole('button', { name: view })
		).toHaveAttribute('aria-pressed', 'true');
	}
});

test('the map follows the Display menu, and its scale keeps the colours of its key', async ({
	page
}) => {
	await page.goto('/area?layers=needs');
	const outline = page.locator('path[class*="london-boroughs"]').first();
	const shaded = page.locator('path.place-scale');
	await expect(shaded.first()).toBeAttached();
	const look = async () => ({
		outline: await outline.evaluate((path) => getComputedStyle(path).stroke),
		scale: await shaded.evaluateAll((paths) => paths.map((path) => getComputedStyle(path).fill))
	});
	const light = await look();
	await page.getByText('Display', { exact: true }).click();
	await page.getByRole('radio', { name: 'Dark' }).check();
	const dark = await look();
	expect(light.outline).not.toBe('none');
	expect(dark.outline).not.toBe(light.outline);
	expect(dark.scale).toEqual(light.scale);
	await page.emulateMedia({ media: 'print' });
	await expect(page.locator('toolkit-display')).toBeHidden();
	expect(await look()).toEqual(light);

	await page.emulateMedia({ media: 'screen' });
	await page.getByRole('button', { name: 'Bromley' }).first().click();
	// No neighbour covers a part of the outline.
	await expect(page.locator('path.place-scale').last()).toHaveClass(/is-selected/);
	await page.goto('/area?layers=expansion');
	await page.getByRole('button', { name: 'Bromley' }).first().click();
	await expect(page.locator('path.place-poly-expansion-selected')).toHaveCSS(
		'filter',
		/drop-shadow/
	);
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
