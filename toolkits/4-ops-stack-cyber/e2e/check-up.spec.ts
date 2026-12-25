import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { State } from '../src/lib/state';
import { exampleState } from '../tests/example';
import { test } from './print';

async function withData(page: Page, state: State) {
	const saved = JSON.stringify(state);
	await page.addInitScript((value) => {
		if (!localStorage.getItem('it-check-up')) localStorage.setItem('it-check-up', value);
	}, saved);
}

const withExampleData = (page: Page) => withData(page, exampleState());

test('checks a supplier from first visit to trustee summary', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'Check your IT supplier' }).click();
	await page.getByRole('button', { name: 'Add supplier' }).click();
	await expect(page.getByText('Enter the supplier’s name.')).toBeVisible();

	await page.getByLabel('Supplier’s name').fill('Larkspur IT');
	await page.getByRole('button', { name: 'Add supplier' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Larkspur IT');
	await expect(page.getByLabel('Email to Larkspur IT')).toHaveValue(/6\. If we leave you/);

	const warning = page.getByText('Waiting for a reply? Some browsers delete saved work');
	await expect(warning.getByRole('link', { name: 'Download a backup' })).toHaveAttribute(
		'href',
		/your-data/,
	);
	const desktop = page.viewportSize()!;
	await page.setViewportSize({ width: 390, height: 664 });
	await expect(warning).toBeInViewport({ ratio: 1 });
	await page.setViewportSize(desktop);

	const backups = page.getByRole('region', { name: /test restoring our data/ });
	await backups.getByLabel('What did they say?').fill('We back up every night.');
	await backups.getByLabel('Concern').check();
	await backups.getByLabel('What have they agreed to do?').fill('Run a restore test');
	await expect(page.getByText('1 of 6 first questions answered.')).toBeVisible();

	// The answers must survive a reload, because nothing else holds them.
	await page.reload();
	await expect(backups.getByLabel('What did they say?')).toHaveValue('We back up every night.');
	await expect(backups.getByLabel('Concern')).toBeChecked();

	await page.getByRole('link', { name: 'See the trustee summary' }).click();
	await expect(page.getByText('Agreed, with no date yet: Run a restore test')).toBeVisible();
	await expect(page.getByText('Larkspur IT still has 5 of the 6 first questions')).toBeVisible();
});

test('lists software by hand and from a spreadsheet', async ({ page }) => {
	await page.goto('/software/');
	await page.getByLabel('Tool', { exact: true }).fill('Zoom');
	await page.getByLabel('Cost per year (£)').fill('a lot');
	await page.getByRole('button', { name: 'Add tool' }).click();
	await expect(page.getByText('Enter an amount in pounds')).toBeVisible();
	await expect(page.getByLabel('Cost per year (£)')).toBeFocused();
	await page.getByLabel('Cost per year (£)').fill('£130');
	await page.getByRole('button', { name: 'Add tool' }).click();
	await expect(page.getByText('1 tool, £130 a year.')).toBeVisible();

	await page.getByLabel('Software list (CSV)').setInputFiles({
		name: 'software.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from('Software,Annual cost\nMicrosoft 365,"£1,000"\nMystery app,unsure\n'),
	});
	await expect(
		page.getByText('Row 3 (Mystery app): we could not read the cost “unsure”.'),
	).toBeVisible();
	await page.getByRole('button', { name: 'Add 2 tools' }).click();
	await expect(page.getByText('3 tools, £1,130 a year.')).toBeVisible();
	await expect(page.getByText('Do you still need Zoom as well?')).toBeVisible();

	await page.getByRole('button', { name: 'Change Zoom' }).click();
	await page.getByLabel('Cost per year (£)').first().fill('99.50');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect(page.getByText('3 tools, £1,099.50 a year.')).toBeVisible();

	page.on('dialog', (dialog) => dialog.accept());
	await page.getByRole('button', { name: 'Delete Zoom' }).click();
	await expect(page.getByText('2 tools, £1,000 a year.')).toBeVisible();
});

test('walks through a suspicious message with the keyboard and saves nothing', async ({ page }) => {
	await page.goto('/scam/', { waitUntil: 'networkidle' });
	const answers = [
		/^Pay money/,
		/^No, it came/,
		/^No, something is different/,
		/^Yes$/,
		/^Yes, something/,
		/^Not yet/,
	];
	for (const name of answers) {
		await page.getByRole('button', { name }).focus();
		await page.keyboard.press('Enter');
	}
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Stop. Treat this as a scam.');
	await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
	await expect(page.getByLabel('Note for your manager')).toHaveValue(/sent a scam message/);

	await page.getByRole('button', { name: /^Change: Have you asked/ }).press('Enter');
	await page.getByRole('button', { name: /they confirmed it$/ }).press('Enter');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('The sender confirmed it');
	await expect(page.getByText('You were not expecting it.')).toBeVisible();
	expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
	await expect(page.getByLabel('Note for your manager')).toHaveValue(/needs a second person/);
	expect(await page.evaluate(() => localStorage.getItem('it-check-up') ?? '')).not.toContain(
		'money',
	);
});

test('the message check waits for scripts that arrive late', async ({ page }) => {
	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route('**/*.js', async (route) => {
		await held;
		await route.continue();
	});
	await page.setViewportSize({ width: 390, height: 664 });
	await page.goto('/scam/', { waitUntil: 'commit' });
	const answer = page.getByRole('button', { name: /^Pay money/ });
	const loading = page.getByText('This page is still loading.');
	await expect(answer).toBeDisabled();
	await expect(loading).toBeVisible();
	await expect(loading).toBeInViewport({ ratio: 1 });
	await expect(page.getByText('call your bank straight away')).toBeVisible();

	// People press as soon as the notice goes, so the answers must not move under their finger.
	const before = await answer.boundingBox();
	release();
	await expect(answer).toBeEnabled();
	await expect(loading).toHaveCount(0);
	expect(await answer.boundingBox()).toEqual(before);
	await answer.click();
	await expect(page.getByText('Question 2 of 6')).toBeVisible();
});

test('a double-click does not answer the next question', async ({ page }) => {
	await page.goto('/scam/', { waitUntil: 'networkidle' });
	const option = page.getByRole('button', { name: 'Open a link, attachment or QR code' });
	await option.dblclick({ delay: 20 });
	await expect(page.getByText('Question 2 of 6')).toBeVisible();
	await page.waitForTimeout(800);
	await page.getByRole('button', { name: 'Yes', exact: true }).click();
	await expect(page.getByText('Question 3 of 6')).toBeVisible();
});

test('backs up, deletes and restores', async ({ page }) => {
	await withExampleData(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/your-data/');
	const downloading = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download a backup' }).click();
	const backup = await readFile(await (await downloading).path());

	await page.getByRole('button', { name: 'Delete my data' }).click();
	await expect(page.getByText('You have 0 suppliers and 0 tools saved here.')).toBeVisible();
	await page.getByLabel('Backup file').setInputFiles({
		name: 'wrong.json',
		mimeType: 'application/json',
		buffer: Buffer.from('{"version":9}'),
	});
	await expect(page.getByText(/does not look like a backup/)).toBeVisible();
	await page.getByLabel('Backup file').setInputFiles({
		name: 'backup.json',
		mimeType: 'application/json',
		buffer: backup,
	});
	await expect(page.getByText('Restored. You now have 1 supplier and 2 tools.')).toBeVisible();
});

test('never overwrites saved data it cannot read', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('it-check-up', '{broken'));
	await page.goto('/check/');
	await expect(page.getByRole('alert')).toContainText('could not read');
	await page.getByLabel('Supplier’s name').fill('New supplier');
	await page.getByRole('button', { name: 'Add supplier' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('New supplier');
	expect(await page.evaluate(() => localStorage.getItem('it-check-up'))).toBe('{broken');
});

test('asks before a backup replaces saved data it cannot read', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('it-check-up', '{broken'));
	await page.goto('/your-data/');
	const questions: string[] = [];
	page.on('dialog', (dialog) => {
		questions.push(dialog.message());
		return dialog.dismiss();
	});
	await page.getByLabel('Backup file').setInputFiles({
		name: 'backup.json',
		mimeType: 'application/json',
		buffer: Buffer.from(JSON.stringify(exampleState())),
	});
	await expect.poll(() => questions).toEqual([expect.stringContaining('could not read')]);
	expect(await page.evaluate(() => localStorage.getItem('it-check-up'))).toBe('{broken');
});

test('says so when the browser blocks storage', async ({ page }) => {
	await page.addInitScript(() => {
		Object.defineProperty(window, 'localStorage', {
			get: () => {
				throw new DOMException('Blocked', 'SecurityError');
			},
		});
	});
	await page.goto('/check/');
	await expect(page.getByRole('alert')).toContainText('not letting us save');
	await page.getByLabel('Supplier’s name').fill('New supplier');
	await page.getByRole('button', { name: 'Add supplier' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('New supplier');
});

test('deleting a supplier removes their words and withdraws what was exported', async ({
	page,
}) => {
	await withExampleData(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/your-data/');
	async function exportRecords(): Promise<string> {
		const downloading = page.waitForEvent('download');
		await page.getByRole('button', { name: 'Export records' }).click();
		return String(await readFile(await (await downloading).path()));
	}
	expect(await exportRecords()).toContain('We back up every night.');

	await page.goto('/check/supplier/?id=11111111-1111-4111-8111-111111111111');
	await page.getByRole('button', { name: 'Delete this supplier' }).click();
	await expect(page).toHaveURL(/\/check\/?$/);
	const saved = () => page.evaluate(() => localStorage.getItem('it-check-up'));
	await expect.poll(saved).not.toContain('Larkspur');
	expect(await saved()).not.toContain('every night');

	await page.goto('/your-data/');
	const next = await exportRecords();
	expect(next).toContain('"withdrawn"');
	expect(next).not.toMatch(/larkspur|every night/i);
});

test('an export names the charity and nobody else', async ({ page }) => {
	const state = exampleState();
	state.charity = '';
	state.suppliers[0]!.answers.mfa!.reply = 'Yes. Ask Mrs Example.';
	await withData(page, state);
	await page.goto('/your-data/');
	await expect(page.getByText('Access: reply. It may have a person’s name.')).toBeVisible();

	let downloads = 0;
	page.on('download', () => (downloads += 1));
	const charity = page.getByLabel('Your charity’s name');
	const role = page.getByLabel(/Your role/);
	const button = page.getByRole('button', { name: 'Export records' });
	await role.fill('Dr Jane Example');
	await button.click();
	await expect(charity).toBeFocused();
	await expect(charity).toHaveAccessibleDescription(/Enter your charity’s name/);
	await charity.fill('Riverside Food Bank');
	await button.click();
	await expect(role).toBeFocused();
	await expect(role).toHaveAccessibleDescription(/looks like a person’s name/);
	expect(downloads).toBe(0);

	await role.fill('Treasurer');
	const downloading = page.waitForEvent('download');
	await button.click();
	const file = JSON.parse(String(await readFile(await (await downloading).path())));
	expect(file.owner.name).toBe('Riverside Food Bank');
	expect(file.records[0].confirmed_by).toBe('Treasurer');
});

test('an export gives the charity’s number, and asks which register it is from', async ({
	page,
}) => {
	await withExampleData(page);
	await page.goto('/your-data/');
	let downloads = 0;
	page.on('download', () => (downloads += 1));
	const button = page.getByRole('button', { name: 'Export records' });
	async function read() {
		const downloading = page.waitForEvent('download');
		await button.click();
		return JSON.parse(String(await readFile(await (await downloading).path())));
	}
	const promise = (file: { records: { kind: string }[] }) =>
		file.records.find(({ kind }) => kind === 'commitment');
	const first = await read();
	expect(first.owner.org_id).toBeNull();

	const number = page.getByLabel('Your charity’s number (optional)');
	const register = page.getByLabel('Which register is it from?');
	await expect(register).toBeHidden();
	await number.fill('1234567');
	await button.click();
	await expect(register).toBeFocused();
	await expect(register).toHaveAccessibleDescription(/Choose the register/);
	await register.selectOption('Scottish Charity Regulator (OSCR)');
	await button.click();
	await expect(number).toBeFocused();
	await expect(number).toHaveAccessibleDescription(/can’t be a Scottish charity number/);
	expect(downloads).toBe(1);

	await register.selectOption('Charity Commission for England and Wales');
	await page.reload();
	const second = await read();
	expect(second.owner.org_id).toBe('GB-CHC-1234567');
	expect(promise(second)).toMatchObject({
		creditor: second.owner,
		supersedes: (promise(first) as unknown as { id: string }).id,
	});

	await number.fill('SC012345');
	await expect(register).toBeHidden();
	expect((await read()).owner.org_id).toBe('GB-SC-SC012345');
});

test('an unchanged fact keeps its id after a reload and after a restore', async ({ page }) => {
	await withExampleData(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/your-data/');
	async function read(button: string): Promise<string> {
		const downloading = page.waitForEvent('download');
		await page.getByRole('button', { name: button }).click();
		return String(await readFile(await (await downloading).path()));
	}
	const { records } = JSON.parse(await read('Export records'));
	expect(records.length).toBeGreaterThan(0);

	await page.reload();
	expect(JSON.parse(await read('Export records')).records).toEqual(records);

	const backup = Buffer.from(await read('Download a backup'));
	await page.getByRole('button', { name: 'Delete my data from this browser' }).click();
	await expect(page.getByText('Everything has been deleted')).toBeVisible();
	await page
		.getByLabel('Backup file')
		.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
	await expect(page.getByText('Restored.')).toBeVisible();
	expect(JSON.parse(await read('Export records')).records).toEqual(records);
});

test('an export after restoring an older backup follows on from the last one', async ({ page }) => {
	await withExampleData(page);
	page.on('dialog', (dialog) => dialog.accept());
	await page.goto('/your-data/');
	async function read(button: string): Promise<string> {
		const downloading = page.waitForEvent('download');
		await page.getByRole('button', { name: button }).click();
		return String(await readFile(await (await downloading).path()));
	}
	const cost = async () =>
		JSON.parse(await read('Export records')).records.find(
			(r: { attribute?: string }) => r.attribute === 'tool.annual_cost',
		);
	const first = await cost();
	const backup = Buffer.from(await read('Download a backup'));

	await page.goto('/software/');
	await page.getByRole('button', { name: 'Change Mailchimp' }).click();
	await page.getByLabel('Cost per year (£)').first().fill('300');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await page.goto('/your-data/');
	const second = await cost();
	expect(second).toMatchObject({ value: 300, supersedes: first.id });

	await page
		.getByLabel('Backup file')
		.setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: backup });
	await expect(page.getByText('Restored.')).toBeVisible();
	expect(await cost()).toMatchObject({ value: 240, supersedes: second.id });
});

for (const where of ['the same browser', 'another browser']) {
	test(`a backup edited by hand does not reuse an exported id in ${where}`, async ({ page }) => {
		await withExampleData(page);
		page.on('dialog', (dialog) => dialog.accept());
		await page.goto('/your-data/');
		async function read(button: string): Promise<string> {
			const downloading = page.waitForEvent('download');
			await page.getByRole('button', { name: button }).click();
			return String(await readFile(await (await downloading).path()));
		}
		const cost = async () =>
			JSON.parse(await read('Export records')).records.find(
				(r: { attribute?: string }) => r.attribute === 'tool.annual_cost',
			);
		await page.getByLabel(/^Your role/).fill('Treasurer');
		const first = await cost();
		expect(first).toMatchObject({ value: 240, state: 'confirmed' });
		const backup = (await read('Download a backup')).replace(
			'"annualCost": 240',
			'"annualCost": 999',
		);
		if (where === 'another browser')
			await page.getByRole('button', { name: 'Delete my data from this browser' }).click();

		await page.getByLabel(/^Your role/).fill('');
		await page
			.getByLabel('Backup file')
			.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) });
		await expect(page.getByText('Restored.')).toBeVisible();
		const second = await cost();
		expect(second).toMatchObject({ value: 999, supersedes: first.id, state: 'proposed' });
		expect(second.id).not.toBe(first.id);
	});
}

test('clearing a cost leaves no trace of it, even before the next export', async ({ page }) => {
	await withExampleData(page);
	await page.goto('/your-data/');
	const downloading = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export records' }).click();
	await downloading;
	const history = () =>
		page.evaluate(() => {
			const { exported } = JSON.parse(localStorage.getItem('it-check-up')!);
			return exported['22222222-2222-4222-8222-222222222222/tool.annual_cost'];
		});
	await expect.poll(history).toMatchObject({ status: 'current' });
	const { id } = await history();

	// A new visit, so that nothing depends on what the page remembers from the export.
	await page.goto('/software/');
	await page.getByRole('button', { name: 'Change Mailchimp' }).click();
	await page.getByLabel('Cost per year (£)').first().fill('');
	await page.getByRole('button', { name: 'Save changes' }).click();
	await expect.poll(history).toEqual({
		id,
		status: 'changed',
		supersedes: null,
		confirmedBy: null,
		confirmedAt: null,
	});
});

test('refuses a mistyped year and says so', async ({ page }) => {
	await withExampleData(page);
	await page.goto('/check/supplier/?id=11111111-1111-4111-8111-111111111111');
	const backups = page.getByRole('region', { name: /test restoring our data/ });
	const due = backups.getByLabel('By when?');
	await due.fill('0027-03-31');
	await due.blur();
	await expect(backups.getByText('with a year from 2000 to 2099')).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('it-check-up'))).toContain('2027-01-31');
	await due.fill('2027-03-31');
	await expect(backups.getByText('with a year from 2000 to 2099')).toBeHidden();

	await page.goto('/software/');
	await page.getByLabel('Tool', { exact: true }).fill('Zoom');
	await page.getByLabel('Renews on').fill('0027-03-31');
	await page.getByRole('button', { name: 'Add tool' }).click();
	await expect(page.getByText('with a year from 2000 to 2099')).toBeVisible();
	await expect(page.getByLabel('Renews on')).toBeFocused();
});

test('shows two tools with the same mistake', async ({ page }) => {
	const state = exampleState();
	const zoom = { ...state.tools[0]!, name: 'Zoom', seatsPaid: 3, seatsUsed: 40 };
	state.tools = [zoom, { ...zoom, id: '44444444-4444-4444-8444-444444444444' }];
	await withData(page, state);
	await page.goto('/software/');
	await expect(page.getByText('Zoom: 40 seats in use but only 3 paid for.')).toHaveCount(2);
});

test('never saves more tools than it can read back', async ({ page }) => {
	const state = exampleState();
	const id = (n: number) => `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`;
	const list = (length: number) =>
		Array.from({ length }, (_, n) => ({ ...state.tools[1]!, id: id(n), name: `Tool ${n}` }));
	await withData(page, { ...state, tools: list(499) });
	await page.goto('/software/');
	await page.getByLabel('Software list (CSV)').setInputFiles({
		name: 'software.csv',
		mimeType: 'text/csv',
		buffer: Buffer.from('Software\nOne more\n'),
	});
	await expect(page.getByRole('button', { name: 'Add 1 tool' })).toBeVisible();
	await page.getByLabel('Tool', { exact: true }).fill('The last one');
	await page.getByRole('button', { name: 'Add tool' }).click();
	await expect(page.getByText('which is the most it can hold')).toBeVisible();
	await page.getByRole('button', { name: 'Add 1 tool' }).click();
	await expect(page.getByText('That would take your list over 500 tools.')).toBeVisible();

	await page.reload();
	await expect(page.getByText('500 tools, £0 a year.')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('can still email the further questions once the first six are answered', async ({ page }) => {
	const state = exampleState();
	const [supplier] = state.suppliers;
	const answer = supplier!.answers.mfa!;
	const first = [
		'backups-restore',
		'mfa',
		'updates',
		'supplier-access',
		'incident-response',
		'exit',
	];
	supplier!.answers = Object.fromEntries(first.map((key) => [key, answer]));
	await withData(page, state);
	await page.goto(`/check/supplier/?id=${supplier!.id}`);
	await page.getByText('Email further questions to them').click();
	await expect(page.getByLabel('Email to Larkspur IT (invented)')).toHaveValue(/14\. /);
});

test('ships the licence notices with the site', async ({ page, request }) => {
	await page.goto('/about/');
	const href = await page.getByRole('link', { name: 'licence notices' }).getAttribute('href');
	const notices = await (await request.get(new URL(href!, page.url()).href)).text();
	for (const words of ['Mark Simpkins', 'SIL OPEN FONT LICENSE', 'Papa Parse', 'SvelteKit']) {
		expect(notices).toContain(words);
	}
});

test('prints the trustee summary without the controls', async ({ page, print, browserName }) => {
	await withExampleData(page);
	await page.goto('/summary/');
	const button = page.getByRole('button', { name: 'Print or save as PDF' });
	expect(await print(page, button)).toBe(browserName === 'webkit' ? undefined : 1);
	await page.emulateMedia({ media: 'print' });
	await expect(button).toBeHidden();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Software' })).toBeVisible();
});

test('shows a change made in another tab', async ({ context }) => {
	const [first, second] = [await context.newPage(), await context.newPage()];
	await first.goto('/check/');
	await second.goto('/check/');
	await first.getByLabel('Supplier’s name').fill('Larkspur IT');
	await first.getByRole('button', { name: 'Add supplier' }).click();
	await expect(second.getByRole('link', { name: 'Larkspur IT' })).toBeVisible();
});

const pages = [
	'/',
	'/check/',
	'/check/supplier/?id=11111111-1111-4111-8111-111111111111',
	'/software/',
	'/summary/',
	'/scam/',
	'/library/',
	'/your-data/',
	'/about/',
];

test.describe('on a phone', () => {
	test.use({ viewport: { width: 360, height: 740 } });
	for (const path of pages) {
		test(`${path} is accessible, fits, and talks to no other site`, async ({ page, baseURL }) => {
			const elsewhere: string[] = [];
			const errors: string[] = [];
			page.on('request', (request) => {
				if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL!)) {
					elsewhere.push(request.url());
				}
			});
			page.on('console', (message) => {
				if (message.type() === 'error') errors.push(message.text());
			});
			page.on('pageerror', (error) => errors.push(error.message));

			await withExampleData(page);
			await page.goto(path, { waitUntil: 'networkidle' });
			await page.evaluate(() => {
				for (const details of document.querySelectorAll('details')) details.open = true;
			});
			const { violations } = await new AxeBuilder({ page }).analyze();
			expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
			).toBeLessThanOrEqual(0);
			expect(elsewhere).toEqual([]);
			expect(errors).toEqual([]);
		});
	}

	for (const [colours, reading] of [
		['Dark', false],
		['Light', true],
		['Dark', true],
	] as const) {
		const look = `${colours.toLowerCase()}${reading ? ' and easier to read' : ''}`;
		test(`every page is accessible and fits in the ${look} look`, async ({ page }) => {
			await withExampleData(page);
			await page.goto('/');
			await page.getByText('Display', { exact: true }).click();
			await page.getByRole('radio', { name: colours, exact: true }).check();
			await page.getByRole('checkbox', { name: 'Easier to read' }).setChecked(reading);
			for (const path of pages) {
				await page.goto(path, { waitUntil: 'networkidle' });
				const html = page.locator('html');
				await expect(html).toHaveAttribute('data-theme', colours.toLowerCase());
				await expect(html).toHaveAttribute('data-read', reading ? 'easy' : 'standard');
				const { violations } = await new AxeBuilder({ page })
					.options({ rules: { 'color-contrast-enhanced': { enabled: reading } } })
					.analyze();
				expect(violations.map((v) => `${path} ${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
					path,
				).toBeLessThanOrEqual(0);
			}
		});
	}

	test('a very long name does not widen any page', async ({ page }) => {
		const word = 'long'.repeat(23);
		const state = exampleState();
		await withData(page, {
			...state,
			suppliers: state.suppliers.map((supplier) => ({ ...supplier, name: word })),
			tools: state.tools.map((tool) => ({ ...tool, name: word })),
		});
		for (const path of ['/check/', '/software/', '/summary/']) {
			await page.goto(path, { waitUntil: 'networkidle' });
			await expect(page.getByText(word).first()).toBeAttached();
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
				path,
			).toBeLessThanOrEqual(0);
		}
	});
});
