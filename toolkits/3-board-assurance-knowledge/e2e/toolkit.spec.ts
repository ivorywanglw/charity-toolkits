import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { loadExample } from './helpers.js';

test('finds the rules on paying a trustee, with the regulator’s words', async ({ page }) => {
	await page.goto('/');
	await page.getByLabel('What are you dealing with?').fill('pay a trustee');
	await expect(page.getByRole('link', { name: '6.6 Payments and other benefits' })).toBeVisible();
	await page.getByRole('link', { name: 'Paying trustees and expenses' }).click();
	const must = page.getByRole('region', { name: 'You must' });
	await expect(must).toContainText('you must follow the legal rules');
	await must.getByRole('link', { name: /^6\.6/ }).click();
	await expect(
		page.getByRole('link', { name: 'Check the current version on GOV.UK' })
	).toBeVisible();
});

test('works when the scripts arrive late', async ({ page }) => {
	await page.route('**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 700));
		await route.continue();
	});
	await page.goto('/', { waitUntil: 'commit' });
	await page.getByLabel('What are you dealing with?').fill('pay a trustee');
	await expect(page.getByRole('link', { name: '6.6 Payments and other benefits' })).toBeVisible();
	await page.goto('/charity/', { waitUntil: 'commit' });
	await page.getByLabel('Name').fill('Early typist');
	await page.getByLabel('Name').blur();
	await page.reload();
	await expect(page.getByLabel('Name')).toHaveValue('Early typist');
});

test('hides a filing rule that does not reach the charity', async ({ page }) => {
	await page.goto('/charity/');
	await page.getByLabel('Registered with the Charity Commission?').selectOption('Yes');
	await page.getByLabel('Structure').selectOption('Trust');
	await page.getByLabel('Income in the last financial year').selectOption('Up to £10,000');
	await page.goto('/');
	await expect(
		page.getByText('Send the annual update, the shorter parts of the annual return, every year.')
	).toBeVisible();
	await expect(page.getByText('File an annual return every year.')).toHaveCount(0);
	await page.goto('/rules/reporting/');
	await expect(page.getByText('this is not your charity').first()).toBeVisible();
});

test('adds a document, records its review and keeps both after a reload', async ({ page }) => {
	await page.goto('/rules/safeguarding/');
	await page.getByRole('button', { name: 'Add yours' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Add it' }).click();
	await expect(dialog.getByText('Give the document a title.')).toBeVisible();
	await expect(dialog.getByLabel('Title')).toBeFocused();

	await dialog.getByLabel('Title').fill('Safeguarding policy');
	await dialog.getByLabel('Who keeps it up to date').fill('mrs Example');
	await dialog.getByRole('button', { name: 'Add it' }).click();
	await expect(dialog.getByText('Use a role, such as Treasurer.')).toBeVisible();
	await dialog.getByLabel('Who keeps it up to date').fill('Safeguarding lead');
	await expect(dialog.getByLabel('Review every (months)')).toHaveValue('12');
	await dialog.getByRole('button', { name: 'Add it' }).click();
	await expect(page.getByText('No review date recorded')).toBeVisible();

	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Record a review of Safeguarding policy' }).click();
	await page.getByRole('button', { name: 'Record the review' }).click();
	await page.reload();
	await expect(page.getByRole('row', { name: /Safeguarding policy/ })).toContainText('In date');
});

test('asks twice before it removes a document', async ({ page }) => {
	await loadExample(page);
	await page.getByRole('button', { name: 'Change Risk register' }).click();
	await page.getByRole('button', { name: 'Remove from the list' }).click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.getByRole('button', { name: 'Yes, remove it and its history' }).click();
	await expect(page.getByRole('row', { name: /Risk register/ })).toHaveCount(0);
});

test('spreads the reviews over the year and puts them in a calendar', async ({ page }) => {
	await loadExample(page);
	await page.getByRole('button', { name: 'Use this plan' }).click();
	await expect(page.getByText('You are using this plan.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Use this plan' })).toHaveCount(0);
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download calendar reminders' }).click();
	const calendar = await readFile(await (await download).path(), 'utf8');
	expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(9);
	await page.getByRole('button', { name: 'Clear the planned months' }).click();
	await expect(page.getByRole('button', { name: 'Use this plan' })).toBeVisible();
});

test('says, as soon as a document is added, that the browser may delete it', async ({
	page,
	isMobile
}) => {
	const warning = page.getByText('Some browsers delete saved work after about a week');
	// The part of an iPhone 13 screen that Safari leaves for the page.
	if (isMobile) await page.setViewportSize({ width: 390, height: 664 });
	await page.goto('/reviews/');
	await expect(page.getByText('If you had a list here before')).toBeVisible();
	await expect(warning).toHaveCount(0);
	await page.getByRole('button', { name: 'Add a document' }).click();
	await page.getByLabel('Title').fill('Reserves policy');
	await page.getByRole('button', { name: 'Add it' }).click();
	await expect(warning).toBeInViewport({ ratio: 1 });

	await page.getByRole('link', { name: 'save a copy' }).click();
	await expect(page.getByRole('button', { name: 'Save a copy' })).toBeInViewport();
	await expect(warning).toHaveCount(1);
});

test('says the same where the About page describes what happens to entries', async ({ page }) => {
	await page.goto('/about/');
	await expect(page.getByText('Some browsers delete saved work after about a week')).toBeVisible();
	await page.getByRole('link', { name: 'save a copy' }).click();
	await expect(page.getByRole('button', { name: 'Save a copy' })).toBeInViewport();
});

test('imports a spreadsheet and says what it changed', async ({ page }) => {
	await page.goto('/reviews/');
	const input = page.getByLabel('Import a spreadsheet (CSV)');
	await expect(input).toBeEnabled();
	await input.setInputFiles({
		name: 'list.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from('Title,Last reviewed\nReserves policy,01/04/2025\nRisk register,unknown\n')
	});
	await expect(page.getByText('2 documents were added.')).toBeVisible();
	await expect(page.getByText('Row 3: the date “unknown” was not read.')).toBeVisible();
	await expect(page.getByRole('row', { name: /Reserves policy/ })).toBeVisible();
});

test('saves a copy, deletes everything and restores the copy', async ({ page }) => {
	await loadExample(page);
	await page.goto('/charity/');
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Save a copy' }).click();
	const path = await (await download).path();
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await page.getByRole('button', { name: 'Delete it' }).click();
	await expect(page.getByLabel('Name')).toHaveValue('');
	await page.getByLabel('Restore a copy').setInputFiles(path);
	await expect(page.getByLabel('Name')).toHaveValue('Riverbank Community Kitchen (example)');
});

test('keeps a review that another tab recorded while the form was open', async ({
	page,
	context
}) => {
	await loadExample(page);
	await page.getByRole('button', { name: 'Change Risk register' }).click();
	const other = await context.newPage();
	await other.goto('/reviews/');
	await other.getByRole('button', { name: 'Record a review of Risk register' }).click();
	await other.getByRole('dialog').getByRole('button', { name: 'Record the review' }).click();
	const history = () =>
		page.evaluate(
			() =>
				JSON.parse(localStorage.getItem('board-toolkit/1')!).items.find(
					(item: { title: string }) => item.title === 'Risk register'
				).history.length
		);
	await expect.poll(history).toBe(1);
	await page.getByLabel('What it says').fill('Read at every other meeting.');
	await page.getByRole('button', { name: 'Save' }).click();
	expect(await history()).toBe(1);
	await expect(page.getByRole('row', { name: /Risk register/ })).toContainText('In date');
});

test('asks before the example replaces what somebody typed', async ({ page }) => {
	await page.goto('/charity/');
	await page.getByLabel('Name').fill('Our own charity');
	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Show me an example charity' }).click();
	await page.getByRole('button', { name: 'Cancel' }).click();
	await page.goto('/charity/');
	await expect(page.getByLabel('Name')).toHaveValue('Our own charity');
});

test('keeps no words of a removed document, and can still withdraw its records', async ({
	page
}) => {
	const stored = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
	await page.goto('/charity/');
	await page.getByLabel('Name').fill('Our own charity');
	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Add a document' }).click();
	await page.getByLabel('Title').fill('Grievance outcome');
	await page.getByLabel('Last reviewed').fill('2026-06-01');
	await page.getByRole('button', { name: 'Add it' }).click();
	await page.goto('/charity/');
	const records = page.getByRole('button', { name: 'Download the records' });
	const first = page.waitForEvent('download');
	await records.click();
	await first;

	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Change Grievance outcome' }).click();
	await page.getByRole('button', { name: 'Remove from the list' }).click();
	await page.getByRole('button', { name: 'Yes, remove it and its history' }).click();
	expect(await stored()).not.toContain('Grievance');
	const log = await page.evaluate(
		() => JSON.parse(localStorage.getItem('board-toolkit/1')!).exportLog.entries
	);
	expect(log.map((entry: { changed: boolean }) => entry.changed)).toEqual([true, true]);
	expect(JSON.stringify(log)).not.toMatch(/hash|2026-06-01/);

	await page.goto('/charity/');
	const second = page.waitForEvent('download');
	await records.click();
	const file = JSON.parse(await readFile(await (await second).path(), 'utf8'));
	expect(file.records.map((record: { state: string }) => record.state)).toEqual([
		'withdrawn',
		'withdrawn'
	]);
	expect(JSON.stringify(file)).not.toContain('Grievance');
	expect(file.records.every((record: { evidence: [] }) => record.evidence.length === 0)).toBe(true);
	await expect(page.getByText('the next file withdraws its records')).toBeVisible();
});

test('removes the hashes that an earlier version stored, as soon as it opens', async ({ page }) => {
	await loadExample(page);
	await page.goto('/charity/');
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download the records' }).click();
	await download;
	const old = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('board-toolkit/1')!);
		for (const entry of data.exportLog.entries) entry.hash = '0123456789abcdef';
		return JSON.stringify(data);
	});
	await saveCopy(page, old);
	await page.goto('/about/');
	const stored = () => page.evaluate(() => localStorage.getItem('board-toolkit/1'));
	await expect.poll(stored).not.toContain('0123456789abcdef');
	expect(JSON.parse((await stored())!).exportLog.entries).toHaveLength(
		JSON.parse(old).exportLog.entries.length
	);
});

test('leaves the spaces that somebody types alone while another tab is open', async ({
	page,
	context
}) => {
	const other = await context.newPage();
	await other.goto('/charity/');
	await expect(other.getByLabel('Name')).toBeEnabled();
	await page.goto('/charity/');
	// Typing key by key does not wait for the field to open.
	await expect(page.getByLabel('Name')).toBeEnabled();
	await page.getByLabel('Name').pressSequentially('Friends of the Park', { delay: 30 });
	await expect(other.getByLabel('Name')).toHaveValue('Friends of the Park');
	await expect(page.getByLabel('Name')).toHaveValue('Friends of the Park');
});

/** Exports, saves a copy and restores it without a reload. Returns how a second export starts. */
async function exportAndRestore(page: Page, change = (text: string) => text) {
	const records = () => downloaded(page, 'Download the records');
	const first = JSON.parse(await records()).records;
	await restoreOver(page, change(await downloaded(page, 'Save a copy')));
	await expect(page.getByText('The file has been restored.')).toBeVisible();
	const earlier = new Set(first.map(({ id }: { id: string }) => id));
	const second: { id: string; supersedes: string | null }[] = JSON.parse(await records()).records;
	return { first, second, replaced: second.filter(({ id }) => !earlier.has(id)) };
}

test('replaces no record of the example after a restore without a reload', async ({ page }) => {
	await page.goto('/charity/');
	await page.getByRole('button', { name: 'Load an example charity' }).click();
	const { first, second } = await exportAndRestore(page);
	expect(first).toHaveLength(17);
	expect(second).toEqual(first);
});

test('replaces no record of a charity’s own entries after a restore without a reload', async ({
	page
}) => {
	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Add a document' }).click();
	await page.getByLabel('Title').fill('Reserves policy ');
	await page.getByLabel('Last reviewed').fill('2026-06-01');
	await page.getByRole('button', { name: 'Add it' }).click();
	await page.getByLabel('Import a spreadsheet (CSV)').setInputFiles({
		name: 'list.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from('Title,Last reviewed\nRisk register,01/04/2026\n')
	});
	await expect(page.getByText('1 document was added.')).toBeVisible();
	await page.getByRole('link', { name: 'Your charity' }).click();
	// The space stays in the browser until the page is opened again.
	await page.getByLabel('Name').fill('Friends of the Park ');
	const { first, second } = await exportAndRestore(page);
	expect(first).toHaveLength(4);
	expect(second).toEqual(first);
});

test('follows on from the last export after a restore of an older copy', async ({ page }) => {
	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Add a document' }).click();
	await page.getByLabel('Title').fill('Reserves policy');
	await page.getByRole('button', { name: 'Add it' }).click();
	await page.goto('/charity/');
	await page.getByLabel('Name').fill('Friends of the Park');
	const exportRecords = async () =>
		JSON.parse(await downloaded(page, 'Download the records')).records;
	const [first] = await exportRecords();
	const copy = await downloaded(page, 'Save a copy');

	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Change Reserves policy' }).click();
	await page.getByLabel('Title').fill('Savings policy');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await page.goto('/charity/');
	const [second] = await exportRecords();
	expect(second.supersedes).toBe(first.id);

	await restoreOver(page, copy);
	await expect(page.getByText('The file has been restored.')).toBeVisible();
	const [third] = await exportRecords();
	expect(third).toMatchObject({ supersedes: second.id, evidence: [{ quote: 'Reserves policy' }] });
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('Savings');
});

test('replaces every record after a restore of a copy that somebody edited', async ({ page }) => {
	await loadExample(page);
	await page.goto('/charity/');
	const { first, second, replaced } = await exportAndRestore(page, (text) =>
		text.replace(/"number": .*/, '')
	);
	expect(second).toHaveLength(first.length);
	expect(replaced.map(({ supersedes }) => supersedes)).toEqual(
		first.map(({ id }: { id: string }) => id)
	);
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('checksum');
});

test('keeps a damaged copy when the browser is full, until somebody discards it', async ({
	page,
	context
}) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	const damaged = `{"hash":"0123456789abcdef","${'our words '.repeat(2000)}`;
	await saveCopy(page, damaged);
	await fillBrowser(page);

	const other = await context.newPage();
	await other.goto('/about/');
	await page.goto('/charity/');
	const alert = page.getByRole('alert');
	await expect(alert).toContainText('Nothing is saved until you download that copy');
	const events = page.evaluate(
		() =>
			new Promise((resolve) => {
				let count = 0;
				addEventListener('storage', () => (count += 1));
				setTimeout(() => resolve(count), 500);
			})
	);
	await page.getByLabel('Name').fill('New name');
	expect(await events).toBe(0);
	await expect(alert).toContainText('Nothing is saved until you download that copy');
	await other.close();

	await page.reload();
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download the unreadable copy' }).click();
	expect(await readFile(await (await download).path(), 'utf8')).toBe(damaged);
	await page.getByLabel('Name').fill('New name');
	await page.getByRole('button', { name: 'Discard it' }).click();
	await expect(alert).toHaveCount(0);
	await page.reload();
	await expect(page.getByLabel('Name')).toHaveValue('New name');
	expect(errors).toEqual([]);
});

test('deletes a short damaged copy when the browser is full, and tells the other tab', async ({
	page,
	context
}) => {
	await saveCopy(page, '{"our words');
	await fillBrowser(page);
	const other = await context.newPage();
	await other.goto('/about/');
	await expect(other.getByRole('alert')).toContainText('Nothing is saved until');
	await page.goto('/charity/');
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await page.getByRole('button', { name: 'Delete it' }).click();
	await expect(page.getByRole('button', { name: 'Discard it' })).toHaveCount(0);
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('our words');
	await expect(other.getByRole('alert')).toHaveCount(0);
});

async function downloaded(page: Page, button: string) {
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: button }).click();
	return readFile(await (await download).path(), 'utf8');
}

/** Waits for the app first: Playwright hands over a file even while the control is disabled. */
async function restoreOver(page: Page, text: string) {
	const input = page.getByLabel('Restore a copy');
	await expect(input).toBeEnabled();
	await input.setInputFiles({
		name: 'copy.json',
		mimeType: 'application/json',
		buffer: Buffer.from(text)
	});
	await page.getByRole('button', { name: 'Replace it' }).click();
}

/** Leaves no room for even one more character. */
async function fillBrowser(page: Page) {
	const left = await page.evaluate(() => {
		let filler = '';
		for (let size = 8 * 1024 * 1024; size >= 1; size /= 2) {
			try {
				localStorage.setItem('filler', filler + 'x'.repeat(size));
				filler += 'x'.repeat(size);
			} catch {
				// No room for this much more, so try half.
			}
		}
		try {
			localStorage.setItem('y', '');
			return 'room for more';
		} catch {
			return 'nothing';
		}
	});
	expect(left).toBe('nothing');
}

/** Writes from a page without the app, which would otherwise read the copy as soon as it starts. */
async function saveCopy(page: Page, text: string) {
	await page.goto('/licences.txt');
	await page.evaluate((copy) => localStorage.setItem('board-toolkit/1', copy), text);
}

test('deletes everything, a copy that it could not read included', async ({ page }) => {
	await saveCopy(page, '{"half a file');
	await page.goto('/charity/');
	await page.getByRole('button', { name: 'Delete everything' }).click();
	await page.getByRole('button', { name: 'Delete it' }).click();
	await expect(page.getByText('have been deleted from this browser')).toBeVisible();
	expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain(
		'half a file'
	);
});

test('keeps a saved copy that it cannot read', async ({ page }) => {
	await saveCopy(page, '{"half a file');
	await page.goto('/charity/');
	await expect(page.getByRole('alert')).toContainText('cannot be read');
	await page.getByLabel('Name').fill('New name');
	await page.getByLabel('Name').blur();
	await page.reload();
	await expect(page.getByLabel('Name')).toHaveValue('New name');
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download the unreadable copy' }).click();
	expect(await readFile(await (await download).path(), 'utf8')).toBe('{"half a file');
});

test('keeps both when a second copy cannot be read', async ({ page }) => {
	for (const broken of ['{"first', '{"second']) {
		await saveCopy(page, broken);
		await page.goto('/about/');
		await expect(page.getByRole('alert')).toContainText('cannot be read');
	}
	await page.goto('/charity/');
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download the unreadable copy' }).click();
	const kept = await readFile(await (await download).path(), 'utf8');
	expect(kept).toBe('{"first\n\n{"second');
});

test('restores a copy without what the forms would refuse, and says so', async ({ page }) => {
	await loadExample(page);
	const saved = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('board-toolkit/1')!);
		Object.assign(data.items[0], { ownerRole: 'jo@example.org', lastReviewedOn: '2062-01-01' });
		return JSON.stringify(data);
	});
	await page.goto('/charity/');
	await restoreOver(page, saved);
	const status = page.getByRole('status').filter({ hasText: 'The file has been restored.' });
	await expect(status).toContainText('the owner looks like an email address');
	await expect(status).toContainText('the last review is in the future');
	const stored = await page.evaluate(() => localStorage.getItem('board-toolkit/1'));
	expect(stored).not.toContain('jo@example.org');
	expect(stored).not.toContain('2062-01-01');
});

test('restores two documents with the same title and the same problem', async ({ page }) => {
	await loadExample(page);
	const saved = await page.evaluate(() => {
		const data = JSON.parse(localStorage.getItem('board-toolkit/1')!);
		for (const item of data.items.slice(0, 2))
			Object.assign(item, { title: 'Risk register', lastReviewedOn: '2062-01-01', history: [] });
		return JSON.stringify(data);
	});
	await page.goto('/charity/');
	await restoreOver(page, saved);
	const notes = page.getByRole('status').getByText('“Risk register”: the last review');
	await expect(notes).toHaveCount(2);
	await expect(page.getByRole('heading', { name: 'Your copy' })).toBeVisible();
});

test('says whether the accounts need an examination or an audit', async ({ page }) => {
	await page.goto('/');
	await page.getByLabel('What are you dealing with?').fill('audit');
	await page.getByRole('link', { name: 'Accounts and the register' }).click();
	const check = page.getByRole('region', { name: /need an examination or an audit/ });
	const end = check.getByLabel('Last day of the financial year');
	const income = check.getByLabel('Total income in that year');
	const answer = check.getByRole('status');

	await end.fill('2026-09-29');
	expect((await end.boundingBox())!.width).toBeGreaterThan(150);
	await income.selectOption('Over £25,000, up to £250,000');
	await expect(answer).toContainText('You must have the accounts independently examined.');
	await expect(answer).toContainText('Check your governing document');
	await expect(check.getByText('Were total assets')).toHaveCount(0);

	// One day later the limits are higher, so the old answer goes and the question comes back.
	await end.fill('2026-09-30');
	await end.blur();
	await expect(answer).toBeEmpty();
	await income.selectOption('£40,000 or less');
	await expect(answer).toContainText('does not ask for an examination or an audit');
	await expect(answer).toContainText('income over £25,000, and every CIO');
	await expect(answer).toContainText('The guide still shows the old limits. Not for exempt');

	await income.selectOption('Over £500,000, up to £1,500,000');
	await expect(answer).toBeEmpty();
	await check.getByLabel(/Were total assets, before debts, over £5,000,000/).selectOption('No');
	await expect(answer).toContainText('Fellow of the Association of Charity Independent Examiners');
	await check.getByLabel(/Were total assets/).selectOption('Yes');
	await expect(answer).toContainText('You must have the accounts audited.');

	await end.fill('2014-12-31');
	await expect(check.getByText('Earlier ones had other limits.')).toBeVisible();
});

test('refuses a number that is not from the charity register of England and Wales', async ({
	page
}) => {
	await loadExample(page);
	await page.goto('/charity/');
	const number = page.getByLabel('Charity number');
	const read = async () => {
		const download = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Download the records' }).click();
		return JSON.parse(await readFile(await (await download).path(), 'utf8'));
	};
	const orgId = async () => (await read()).owner.org_id;
	await number.fill('01234567');
	await expect(number).toHaveAccessibleDescription(/looks like a company number/);
	const { owner, records } = await read();
	expect(owner.org_id).toBeNull();
	await page.reload();
	expect((await read()).records).toEqual(records);
	await number.fill('SC212345');
	await expect(number).toHaveAccessibleDescription(/covers only charities in England and Wales/);
	expect(await orgId()).toBeNull();
	await number.fill('1,234,567');
	await expect(number).toHaveAccessibleDescription('');
	await page.reload();
	await expect(number).toHaveValue('1,234,567');
	expect(await orgId()).toBe('GB-CHC-1234567');
});

test('will not save or export an entry that holds a phone number', async ({ page }) => {
	await loadExample(page);
	await page.goto('/charity/');
	const button = page.getByRole('button', { name: 'Download the records' });
	const download = page.waitForEvent('download');
	await button.click();
	const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
	expect(file.format).toBe('pilos.exchange/0.1');

	await page.goto('/reviews/');
	await page.getByRole('button', { name: 'Change Risk register' }).click();
	await page.getByLabel('What it says').fill('Call 020 7946 0018 first.');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Take out what looks like a phone number')).toBeVisible();

	// A record from elsewhere can still hold one.
	await page.evaluate(() => {
		const key = 'board-toolkit/1';
		const data = JSON.parse(localStorage.getItem(key)!);
		const entry = data.items.find((item: { title: string }) => item.title === 'Risk register');
		entry.says = 'Call 020 7946 0018 first.';
		localStorage.setItem(key, JSON.stringify(data));
	});
	await page.goto('/charity/');
	await expect(page.getByText('Risk register (a phone number)')).toBeVisible();
	await expect(button).toBeDisabled();
});

test('sends nothing to any other site', async ({ page, baseURL }) => {
	const elsewhere: string[] = [];
	page.on('request', (request) => {
		if (!request.url().startsWith(baseURL!) && !request.url().startsWith('blob:'))
			elsewhere.push(request.url());
	});
	await loadExample(page);
	for (const path of ['/', '/rules/conflicts/', '/induction/', '/charity/', '/about/'])
		await page.goto(path, { waitUntil: 'networkidle' });
	expect(elsewhere).toEqual([]);
});
