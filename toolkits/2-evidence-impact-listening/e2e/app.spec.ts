import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test as base, type Page } from '@playwright/test';

/** Every test also checks the promise on the front page: nothing is sent anywhere. */
const test = base.extend<{ quiet: void }>({
	quiet: [
		async ({ page, baseURL }, use) => {
			const sent: string[] = [];
			const errors: string[] = [];
			page.on('request', (request) => {
				const url = request.url();
				if (url.startsWith('blob:') || url.startsWith('data:')) return;
				const own = url.startsWith(`${baseURL}/`) && !new URL(url).search;
				if (!own || request.method() !== 'GET') sent.push(`${request.method()} ${url}`);
			});
			page.on('console', (message) => {
				if (message.type() === 'error') errors.push(message.text());
			});
			page.on('pageerror', (error) => errors.push(error.message));
			await use();
			const stored = await page.evaluate(
				// The look that somebody chose in the Display menu is all that may stay.
				() =>
					Object.keys(localStorage).filter((key) => key !== 'toolkit-display').length +
					sessionStorage.length +
					document.cookie.length
			);
			const unexpected = errors.filter((text) => !text.includes('https://example.com/'));
			expect({ sent, errors: unexpected, stored }).toEqual({ sent: [], errors: [], stored: 0 });
		},
		{ auto: true }
	]
});

const step = (page: Page, name: string) =>
	page.getByRole('navigation', { name: 'Steps' }).getByRole('button', { name });

const csv = (name: string, text: string) => ({
	name,
	mimeType: 'text/csv',
	buffer: Buffer.from(text)
});

async function addFile(page: Page, name: string, text: string) {
	await page.getByLabel('Choose CSV files').setInputFiles(csv(name, text));
}

async function openExample(page: Page) {
	await page.goto('/');
	await page.getByRole('button', { name: 'See an example report with invented data' }).click();
}

const lottery = (page: Page) => page.getByRole('region', { name: /National Lottery/ });

async function approve(page: Page, report = lottery(page)) {
	for (const box of await report.getByRole('checkbox').all()) await box.check();
	await report.getByLabel('Your role').fill('Programme manager');
	await report.getByRole('button', { name: 'Mark as checked' }).click();
	return report;
}

async function downloaded(page: Page, press: () => Promise<void>) {
	const [file] = await Promise.all([page.waitForEvent('download'), press()]);
	return { name: file.suggestedFilename(), path: await file.path() };
}

test('makes a report from a new file', async ({ page }) => {
	await page.goto('/');
	await addFile(
		page,
		'ages.csv',
		'Age,People\nUnder 18,40\n18 and over,57\nOver 65,3\nTotal,100\n'
	);
	await expect(page.getByRole('region', { name: 'ages.csv', exact: true })).toBeVisible();

	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	await page.getByRole('gridcell', { name: '100', exact: true }).click();
	await panel.getByLabel('What does it count?').selectOption('people');
	await panel.getByLabel('Name', { exact: true }).fill('People helped');
	await panel.getByRole('button', { name: 'Add figure' }).click();
	await expect(page.getByText('Added “People helped”.')).toBeVisible();

	await step(page, 'Write answers').click();
	await page.getByRole('checkbox', { name: /National Lottery/ }).check();
	const question = page
		.getByRole('region', { name: /./ })
		.filter({ has: page.locator('textarea') });
	const first = question.first();
	await first.getByRole('textbox').fill('We helped ');
	await first.getByLabel('Put a figure in the text').selectOption('People helped');
	await expect(first.getByText('We helped 100').first()).toBeVisible();
});

test('does not add up people who could be counted twice', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'clubs.csv', 'Activity,People\nLunch club,40\nChoir,22\nTotal,51\n');
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
	await panel.getByLabel('What does it count?').selectOption('people');
	await panel.getByRole('radio', { name: /not sure/ }).check();
	await expect(panel.getByText('at least 40 and at most 62')).toBeVisible();
	await expect(panel.getByRole('button', { name: 'Add figure' })).toBeDisabled();
	await panel.getByRole('button', { name: 'Show them as a breakdown instead' }).click();
	await expect(panel.getByRole('button', { name: 'Add figure' })).toBeEnabled();

	// The file's own total cannot be added to the rows it covers either.
	await page.getByRole('gridcell', { name: '40', exact: true }).click();
	await page.getByRole('gridcell', { name: '51', exact: true }).click({ modifiers: ['Shift'] });
	await panel.getByRole('radio', { name: 'One total' }).check();
	await expect(panel.getByText('would count them twice')).toBeVisible();
	await expect(panel.getByRole('button', { name: 'Add figure' })).toBeDisabled();
});

test('fills two funders’ age groups without giving a small one away @phone', async ({ page }) => {
	await page.goto('/');
	await addFile(
		page,
		'ages.csv',
		'Age,People\nUnder 11,50\n11 to 15,64\n16 to 17,3\n18 to 25,41\nOver 25,19\nTotal,177\n'
	);
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	const group = async (name: string, groups: string) => {
		await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
		await panel.getByRole('radio', { name: /A breakdown/ }).check();
		await panel.getByRole('radio', { name: 'The ones a funder asks for' }).check();
		await panel.getByLabel('The funder’s groups').fill(groups);
		await panel.getByLabel('What does it count?').selectOption('people');
		await panel.getByLabel('Name', { exact: true }).fill(name);
	};
	await group('Council ages', 'Under 18\n18 to 24\n25 and over');
	await expect(panel.getByRole('listitem').filter({ hasText: 'Under 18' })).toContainText('117');
	await expect(panel.getByText('“18 to 25” as one group, and it cannot be split')).toHaveCount(2);
	await expect(panel.getByRole('listitem').last()).toContainText('In none of these groups');
	await expect(panel.getByText('count people in these ages: 0-17, 18-24, 25+')).toBeVisible();
	await panel.getByRole('button', { name: 'Add figure' }).click();
	await group('Lottery ages', 'Under 16\n16 to 25\nOver 25');
	await panel.getByRole('button', { name: 'Add figure' }).click();

	await step(page, 'Write answers').click();
	await page.getByRole('checkbox', { name: /National Lottery/ }).check();
	const first = page.getByLabel('Show a figure below the text').first();
	await first.selectOption('Council ages');
	await expect(page.getByRole('row', { name: /^Under 18/ })).toContainText('115');
	await first.selectOption('Lottery ages');
	// 117 people under 18 and 114 under 16 would leave the three aged 16 and 17.
	await expect(page.getByRole('row', { name: /^Under 16/ })).toContainText('115');
	await expect(page.getByRole('row', { name: /^Under 18/ })).toContainText('[c]');
	expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('asks where a group belongs before it is added to a funder’s', async ({ page }) => {
	await page.goto('/');
	await addFile(
		page,
		'ethnicity.csv',
		'Ethnicity,People\nIndian,20\nChinese,7\nWhite British,80\nLatin American,11\n'
	);
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
	await panel.getByRole('radio', { name: /A breakdown/ }).check();
	await panel.getByLabel('What does it count?').selectOption('people');
	await panel.getByRole('radio', { name: 'The ones a funder asks for' }).check();
	const addFigure = panel.getByRole('button', { name: 'Add figure' });
	await expect(addFigure).toBeDisabled();
	await panel.getByRole('button', { name: 'Use the five headings from the Census' }).click();
	await expect(panel.getByRole('listitem').first()).toContainText('27');
	await expect(addFigure).toBeDisabled();
	const place = panel.getByLabel('Where does “Latin American” belong?');
	await place.selectOption('Other ethnic group');
	await expect(panel.getByRole('listitem').last()).toContainText('11');
	await addFigure.click();
	await expect(page.getByText('“Other ethnic group” is Latin American')).toBeVisible();
});

test('puts a value on volunteer hours, at a funder’s rate or the legal minimum @phone', async ({
	page
}) => {
	await page.goto('/');
	await addFile(
		page,
		'hours.csv',
		'Month,Volunteer hours\nFebruary 2026,100\nMarch 2026,80\nApril 2026,120\n'
	);
	await step(page, 'Choose figures').click();
	const newFigure = page.getByRole('region', { name: 'New figure' });
	await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
	await newFigure.getByLabel('What does it count?').selectOption('hours');
	await newFigure.getByRole('button', { name: 'Add figure' }).click();

	await page.getByText('Show what volunteer time was worth').click();
	const panel = page.getByRole('group').filter({ hasText: 'Only if a funder asks' });
	const addValue = panel.getByRole('button', { name: 'Add this value' });
	await expect(panel.getByRole('radio', { name: 'One the funder gives' })).toBeChecked();
	await panel.getByLabel('Pounds an hour').fill('15');
	await expect(addValue).toBeDisabled();
	await panel.getByLabel('Where the rate comes from').fill('Sir Halley Stewart Trust, 2026');
	await expect(panel.getByText('£4,500')).toBeVisible();
	await addValue.click();
	await expect(panel.getByText('Added “Value of volunteer time”.')).toBeVisible();

	// The rate went up on 1 April, and the file says which hours came after that.
	await panel.getByRole('radio', { name: /National Living Wage/ }).check();
	await expect(panel.getByRole('combobox')).toHaveCount(0);
	await expect(panel.getByText('£3,723')).toBeVisible();
	await addValue.click();

	await step(page, 'Write answers').click();
	await page.getByRole('checkbox', { name: /^Council revenue/ }).check();
	const question = page.getByRole('region', { name: 'What was the volunteers’ time worth?' });
	const show = question.getByLabel('Show a figure below the text');
	await show.selectOption('Value of volunteer time 2');
	await expect(question.getByRole('button', { name: /^an estimated £3,723/ })).toBeVisible();
	await expect(question).toContainText('is an estimate: 180 hours at £12.21 an hour');
	// Yellow means that a number is in the spreadsheet.
	await expect(question.locator('mark')).toHaveCount(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});

test('asks when volunteer hours were given if the file does not say', async ({ page }) => {
	await openExample(page);
	await step(page, 'Choose figures').click();
	await page.getByText('Show what volunteer time was worth').click();
	const panel = page.getByRole('group').filter({ hasText: 'Only if a funder asks' });
	await panel.getByRole('radio', { name: /National Living Wage/ }).check();
	const addValue = panel.getByRole('button', { name: 'Add this value' });
	await expect(addValue).toBeDisabled();
	await panel
		.getByLabel('When were the hours in “Hours volunteers gave” given?')
		.selectOption({ label: 'April 2024 to March 2025, £11.44 an hour' });
	await expect(panel.getByText('£12,813')).toBeVisible();
	await expect(addValue).toBeEnabled();
});

test('stays quick with a large file', async ({ page, browserName }) => {
	// Firefox and WebKit take up to twice as long, and two tests share the computer.
	const limit = browserName === 'chromium' ? 4000 : 10_000;
	const rows = Array.from({ length: 480 }, (_, r) =>
		[`Activity number ${r}`, ...Array.from({ length: 30 }, (_, c) => ((r * c) % 50) + 5)].join(',')
	);
	const headings = ['Activity', ...Array.from({ length: 30 }, (_, c) => `People ${c}`)].join(',');
	await page.goto('/');
	const start = Date.now();
	await addFile(page, 'large.csv', [headings, ...rows].join('\n'));
	const table = page.getByRole('region', { name: 'large.csv', exact: true });
	await expect(table).toBeVisible({ timeout: limit });
	expect(Date.now() - start).toBeLessThan(limit);
});

test('refuses a file with details about people @phone', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'list.csv', 'Client,Email\nA,sam@example.org\nB,jo@example.org\n');
	await expect(page.getByText('it was not added')).toBeVisible();
	await expect(page.getByText('sam@example.org')).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'list.csv', exact: true })).toHaveCount(0);
});

test('shows where a number came from', async ({ page }) => {
	await openExample(page);
	await page.getByRole('button', { name: /^165/ }).first().click();
	const panel = page.getByRole('dialog');
	await expect(panel).toContainText('activity-summary.csv');
	await expect(panel).toContainText('B9');
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();

	// Reports round numbers of people. The person who has the file still sees the exact one.
	await page
		.getByRole('button', { name: /^80\. / })
		.first()
		.click();
	await expect(panel).toContainText('82');
	await expect(panel).toContainText('Reports show 80');
	await page.keyboard.press('Escape');
	await expect(panel).toBeHidden();
});

test('withholds small numbers on the page and in every download', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	// This report has the age groups, one of which is three people.
	const report = await approve(page, page.getByRole('region', { name: /^Council revenue/ }));
	await expect(report.getByText('Checked by Programme manager')).toBeVisible();
	const rounded = 'Numbers of people are rounded to the nearest 5';
	await expect(report.getByText(rounded)).toBeVisible();

	const word = await downloaded(page, () =>
		report.getByRole('button', { name: 'Download Word' }).click()
	);
	expect(word.name).toMatch(/^after-school-programme-council-revenue.*\.docx$/);
	const inWord = execFileSync('unzip', ['-p', word.path, 'word/document.xml'], {
		encoding: 'utf8'
	});
	const lines = inWord.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '');
	expect(lines).toMatch(/Over 25\n\[c\]/);
	expect(lines).toMatch(/19 to 25\n\[c\]/);
	expect(lines).toMatch(/Under 11\n40/);
	expect(lines).toContain(rounded);

	const pdf = await downloaded(page, () =>
		report.getByRole('button', { name: 'Download PDF' }).click()
	);
	expect(readFileSync(pdf.path).subarray(0, 5).toString()).toBe('%PDF-');
	// Word and PDF are made from the same content. Reading a PDF needs a tool that may be missing.
	const read = spawnSync('pdftotext', ['-layout', pdf.path, '-'], { encoding: 'utf8' });
	if (!read.error) {
		expect(read.stdout).toMatch(/Over 25\s+\[c\]/);
		expect(read.stdout).toContain(rounded);
	}

	const data = await downloaded(page, () =>
		report.getByRole('button', { name: 'Download the figures as data' }).click()
	);
	const records = JSON.parse(readFileSync(data.path, 'utf8')).records;
	expect(records.map((r: { attribute: string }) => r.attribute)).not.toContain(
		'metric.people_by_age_group_over_25'
	);
	if (process.env.KEEP) {
		const { copyFileSync } = await import('node:fs');
		for (const f of [word, pdf, data]) copyFileSync(f.path, `${process.env.KEEP}/${f.name}`);
	}
});

test('gives the charity’s number in the data file, and says why a wrong one is left out @phone', async ({
	page
}) => {
	await openExample(page);
	await step(page, 'Write answers').click();
	const number = page.getByLabel('Charity number (optional)');
	await number.fill('06874729');
	await expect(page.getByText('Choose the register')).toBeVisible();
	await page.getByLabel('Which register is it from?').selectOption('GB-CHC');
	await expect(page.getByText('This looks like a company number')).toBeVisible();
	await number.fill('1069833');
	await expect(page.getByText('This looks like a company number')).toBeHidden();
	await expect(number).not.toHaveAttribute('aria-invalid');

	await step(page, 'Check and download').click();
	const report = await approve(page);
	const data = await downloaded(page, () =>
		report.getByRole('button', { name: 'Download the figures as data' }).click()
	);
	expect(JSON.parse(readFileSync(data.path, 'utf8')).owner.org_id).toBe('GB-CHC-1069833');
});

test('asks for a new check when a checked report changes', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	await approve(page);
	await step(page, 'Write answers').click();
	await page.getByRole('textbox', { name: /learn/i }).fill('We learned a lot.');
	await step(page, 'Check and download').click();
	const report = lottery(page);
	await expect(report.getByText('This report has changed since')).toBeVisible();
	await expect(report.getByRole('button', { name: 'Download Word' })).toHaveCount(0);
});

test('saves work and opens it again', async ({ page }) => {
	await openExample(page);
	const saved = await downloaded(page, () =>
		page.getByRole('button', { name: 'Save work' }).click()
	);
	await page.reload();
	await page.getByLabel('Open saved work').setInputFiles(saved.path);
	await expect(page.getByLabel('Organisation')).toHaveValue('Riverside Youth Project (invented)');
});

test('chooses cells with the keyboard alone', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'ages.csv', 'Age,People\nUnder 18,40\n18 and over,57\n');
	await step(page, 'Choose figures').press('Enter');
	const cell = page.getByRole('gridcell', { name: '40', exact: true });
	await cell.focus();
	await page.keyboard.press('Space');
	await page.keyboard.press('Shift+ArrowDown');
	await expect(page.getByRole('heading', { name: /B2.*B3/ })).toBeVisible();
});

test('names each cell it cannot read when a whole column is chosen', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'areas.csv', 'Area,Visits\nEast,40\nWest,1 022\nNorth,57\nSouth,12*\n');
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
	await panel.getByLabel('What does it count?').selectOption('activity');
	await expect(panel).toContainText('B3 (“1 022”) and B5 (“12*”) have no number');

	await step(page, 'Add your data').click();
	await addFile(page, 'mostly.csv', 'Area,Visits\nEast,40\nWest,1 022\nNorth,~30\nSouth,12*\n');
	await step(page, 'Choose figures').click();
	await page.locator('label.file select').selectOption('mostly.csv');
	await page.getByRole('button', { name: /Choose the numbers in column B/ }).click();
	await panel.getByLabel('What does it count?').selectOption('activity');
	await expect(panel).toContainText('B3 (“1 022”), B4 (“~30”) and B5 (“12*”) have no number');
});

test('chooses separate cells with taps @phone', async ({ page }, { project }) => {
	await page.goto('/');
	test.skip(!project.use.hasTouch, 'needs a touch screen');
	await addFile(page, 'areas.csv', 'Area,Visits\nEast,40\nWest,22\nNorth,57\n');
	await step(page, 'Choose figures').click();
	const cell = (text: string) => page.getByRole('gridcell', { name: text, exact: true });
	await cell('40').tap();
	await cell('57').tap();
	await expect(page.locator('[aria-selected="true"]')).toHaveText(['40', '57']);
	await cell('40').tap();
	await expect(page.locator('[aria-selected="true"]')).toHaveText(['57']);
});

test('swaps in a corrected file and keeps the figures', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'areas.csv', 'Area,Visits\nEast,40\nWest,22\n');
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	for (const [value, name] of [
		['40', 'East visits'],
		['22', 'West visits']
	] as const) {
		await page.getByRole('gridcell', { name: value, exact: true }).click();
		await panel.getByLabel('What does it count?').selectOption('activity');
		await panel.getByLabel('Name', { exact: true }).fill(name);
		await panel.getByRole('button', { name: 'Add figure' }).click();
	}
	await step(page, 'Add your data').click();
	await addFile(page, 'areas.csv', 'Area,Visits\nNorth,9\nEast,44\n');
	await expect(page.getByText(/would be removed/)).toContainText('West visits');
	await page.getByRole('button', { name: 'Replace the older file' }).click();
	await expect(page.getByText(/^Replaced areas\.csv/)).toContainText('“North”');
	await step(page, 'Choose figures').click();
	await expect(page.getByLabel('Name of East visits')).toBeVisible();
	await expect(page.getByLabel('Name of West visits')).toHaveCount(0);
	await expect(page.getByRole('gridcell', { name: '44', exact: true })).toBeVisible();
});

test('takes out a figure when a corrected file has no number for it', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'hours.csv', 'Month,Volunteer hours\nMay 2026,52\nJune 2026,5\n');
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	for (const [number, name] of [
		['52', 'Hours in May'],
		['5', 'Hours in June']
	] as const) {
		await page.getByRole('gridcell', { name: number, exact: true }).click();
		await panel.getByLabel('What does it count?').selectOption('hours');
		await panel.getByLabel('Name', { exact: true }).fill(name);
		await panel.getByRole('button', { name: 'Add figure' }).click();
	}
	await page.getByText('Show what volunteer time was worth').click();
	const value = page.getByRole('group').filter({ hasText: 'Only if a funder asks' });
	await value.getByLabel('Which hours').selectOption('Hours in June');
	await value.getByRole('radio', { name: /National Living Wage/ }).check();
	await value.getByRole('button', { name: 'Add this value' }).click();
	await step(page, 'Add your data').click();
	await addFile(page, 'hours.csv', 'Month,Volunteer hours\nMay 2026,TBC\nJune 2026,8\n');
	await expect(page.getByText(/would be removed/)).toContainText('Hours in May');
	await page.getByRole('button', { name: 'Replace the older file' }).click();
	await expect(page.getByText(/^Replaced hours\.csv/)).toContainText(
		'Check that the rate still fits: “Value of volunteer time” is 8 hours at £12.71 an hour'
	);
	await step(page, 'Choose figures').click();
	await expect(page.getByLabel('Name of Hours in June')).toBeVisible();
	await expect(page.getByLabel('Name of Hours in May')).toHaveCount(0);
});

test('asks for a new check when a file behind a report is replaced', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	const report = await approve(page);
	await expect(report.getByRole('button', { name: 'Download Word' })).toBeVisible();
	await step(page, 'Add your data').click();
	// The same content again, so no number in the report changes.
	const saved = await downloaded(page, () =>
		page.getByRole('button', { name: 'Save work' }).click()
	);
	const { sources } = JSON.parse(readFileSync(saved.path, 'utf8'));
	const old = sources.find((s: { name: string }) => s.name === 'activity-summary.csv');
	await addFile(page, old.name, old.text);
	await page.getByRole('button', { name: 'Replace the older file' }).click();
	await step(page, 'Check and download').click();
	await expect(report.getByText('This report has changed since')).toBeVisible();
	await expect(report.getByRole('button', { name: 'Download Word' })).toHaveCount(0);
});

test('remembers which reports were downloaded', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	const report = await approve(page);
	const sent = page.getByRole('region', { name: 'Reports that count as sent' });
	await expect(sent).toHaveCount(0);
	for (const name of ['Download Word', 'Download the figures as data']) {
		await downloaded(page, () => report.getByRole('button', { name }).click());
	}
	await expect(sent.getByRole('listitem')).toHaveCount(1);
	await expect(report.getByText('Checked by Programme manager')).toBeVisible();
	await sent.getByRole('button', { name: /ignore it/ }).click();
	await expect(sent).toHaveCount(0);
});

test('says in the next data file which record a corrected figure replaces', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	const records = async () => {
		const report = await approve(page);
		const { path } = await downloaded(page, () =>
			report.getByRole('button', { name: 'Download the figures as data' }).click()
		);
		await expect(report.getByText('Now press “Save work”')).toBeVisible();
		return JSON.parse(readFileSync(path, 'utf8')).records;
	};
	const find = (all: { id: string; attribute: string }[]) =>
		all.find(({ attribute }) => attribute === 'metric.survey_answers')!;
	const first = find(await records());
	const saved = await downloaded(page, () =>
		page.getByRole('button', { name: 'Save work' }).click()
	);
	await expect(page.getByText('Now press “Save work”')).toHaveCount(0);

	await page.reload();
	await page.getByLabel('Open saved work').setInputFiles(saved.path);
	// Reading the file takes a moment, and the page asks before it replaces anything added in the meantime.
	await expect(page.getByLabel('Organisation')).toHaveValue('Riverside Youth Project (invented)');
	await step(page, 'Add your data').click();
	const { sources } = JSON.parse(readFileSync(saved.path, 'utf8'));
	const { name, text } = sources.find((s: { text: string }) => s.text.includes('survey'));
	await addFile(page, name, text.replace('survey,92', 'survey,150'));
	await page.getByRole('button', { name: 'Replace the older file' }).click();
	await step(page, 'Check and download').click();
	expect(find(await records())).toMatchObject({
		value: 150,
		supersedes: first.id
	});
});

test('asks before saved work replaces a file that was added while it opened', async ({ page }) => {
	await page.addInitScript(() => {
		const read = File.prototype.text;
		File.prototype.text = async function () {
			await new Promise((resolve) => window.addEventListener('read-on', resolve, { once: true }));
			return read.call(this);
		};
	});
	await openExample(page);
	const saved = await downloaded(page, () =>
		page.getByRole('button', { name: 'Save work' }).click()
	);
	await page.reload();
	await page.getByLabel('Open saved work').setInputFiles(saved.path);
	await addFile(page, 'areas.csv', 'Area,People\nEast,40\nWest,30');
	await expect(page.getByText('areas.csv').first()).toBeVisible();
	const asked = page.waitForEvent('dialog').then(async (dialog) => {
		await dialog.dismiss();
		return dialog.message();
	});
	await page.evaluate(() => window.dispatchEvent(new Event('read-on')));
	expect(await asked).toContain('replaces what is on the page');
	await expect(page.getByText('areas.csv').first()).toBeVisible();
});

test('refuses a name where a role belongs', async ({ page }) => {
	await openExample(page);
	await step(page, 'Check and download').click();
	const report = lottery(page);
	for (const box of await report.getByRole('checkbox').all()) await box.check();
	const role = report.getByLabel('Your role');
	const check = report.getByRole('button', { name: 'Mark as checked' });
	await role.fill('Dr Jane Smith');
	await expect(report.getByText('This looks like a person’s name')).toBeVisible();
	await expect(check).toBeDisabled();
	await role.fill('Programme manager');
	await expect(check).toBeEnabled();
});

test('shows a sheet with two tables that have the same gap', async ({ page }) => {
	await page.goto('/');
	const table = 'Age,People\n5 to 10,40\n11 to 16,40\n20 to 25,30\n';
	await addFile(page, 'two.csv', `${table}\n\nAge,People\n5 to 10,41\n11 to 16,41\n20 to 25,32\n`);
	await expect(page.getByRole('region', { name: 'two.csv', exact: true })).toBeVisible();
});

test('asks again what a new figure counts', async ({ page }) => {
	await page.goto('/');
	await addFile(page, 'areas.csv', 'Area,Sessions,People\nEast,12,30\nWest,9,3\n');
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	const measure = panel.getByLabel('What does it count?');
	const add = panel.getByRole('button', { name: 'Add figure' });
	await page.getByRole('gridcell', { name: '12', exact: true }).click();
	await measure.selectOption('activity');
	await add.click();
	await page.getByRole('gridcell', { name: '3', exact: true }).click();
	await expect(measure).toHaveValue('');
	await expect(add).toBeDisabled();
	await measure.selectOption('activity');
	await expect(panel).toContainText('looks like a count of people');
});

test('keeps ordinary words in a sheet whole @phone', async ({ page }) => {
	await page.goto('/');
	await addFile(
		page,
		'places.csv',
		'Neighbourhood,Attendances,Volunteers,Refurbishments\nA,5,6,7\n'
	);
	for (const word of ['Neighbourhood', 'Attendances', 'Volunteers', 'Refurbishments']) {
		const lines = await page.getByRole('cell', { name: word }).evaluate((cell) => {
			const text = document.createRange();
			text.selectNodeContents(cell);
			return new Set([...text.getClientRects()].map(({ top }) => top)).size;
		});
		expect(lines, word).toBe(1);
	}
});

test('fits a phone screen at every step @phone', async ({ page }) => {
	await openExample(page);
	for (const name of ['Add your data', 'Choose figures', 'Write answers', 'Check and download']) {
		await step(page, name).click();
		const spill = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(spill, name).toBeLessThanOrEqual(0);
	}
});

test('offers dark and an easier-to-read version, and fits a phone in each @phone', async ({
	page
}) => {
	await openExample(page);
	const html = page.locator('html');
	const background = () => html.evaluate((element) => getComputedStyle(element).backgroundColor);
	const light = await background();
	for (const [colours, reading] of [
		['Dark', false],
		['Dark', true],
		['Light', true]
	] as const) {
		await page.getByText('Display', { exact: true }).click();
		await page.getByRole('radio', { name: colours, exact: true }).check();
		await page.getByRole('checkbox', { name: 'Easier to read' }).setChecked(reading);
		await page.keyboard.press('Escape');
		await expect(html).toHaveAttribute('data-theme', colours.toLowerCase());
		await expect(html).toHaveAttribute('data-read', reading ? 'easy' : 'standard');
		expect((await background()) === light).toBe(colours === 'Light');
		for (const name of ['Add your data', 'Choose figures', 'Write answers', 'Check and download']) {
			await step(page, name).click();
			const spill = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(spill, `${name}, ${colours}, ${reading}`).toBeLessThanOrEqual(0);
		}
		// The accessibility scan does not look at the example inside an empty field.
		const example = await page
			.getByLabel('Your role')
			.first()
			.evaluate((field) => {
				const luminance = (colour: string) => {
					const [r, g, b] = colour
						.match(/[\d.]+/g)!
						.slice(0, 3)
						.map((part) => Number(part) / 255)
						.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [
						number,
						number,
						number
					];
					return 0.2126 * r + 0.7152 * g + 0.0722 * b;
				};
				const shades = [
					getComputedStyle(field, '::placeholder').color,
					getComputedStyle(field).backgroundColor
				].map(luminance);
				return (Math.max(...shades) + 0.05) / (Math.min(...shades) + 0.05);
			});
		expect(example, `example in a field, ${colours}, ${reading}`).toBeGreaterThan(
			reading ? 7 : 4.5
		);
	}
	await page.emulateMedia({ media: 'print' });
	await expect(page.locator('toolkit-display')).toBeHidden();
	await page.emulateMedia({ media: 'screen' });
	page.on('dialog', (dialog) => dialog.accept());
	await page.reload();
	await expect(html).toHaveAttribute('data-read', 'easy');
});

test('blocks requests to other websites', async ({ page }) => {
	// The policy, not good behaviour, is what keeps data here, so try to break it on purpose.
	await page.goto('/');
	const blocked = await page.evaluate(
		() =>
			new Promise<string>((resolve) => {
				document.addEventListener('securitypolicyviolation', (event) =>
					resolve(event.effectiveDirective)
				);
				fetch('https://example.com/?data=1').catch(() => {});
			})
	);
	expect(blocked).toBe('connect-src');
});

test('says when figures hold too many numbers of people', async ({ page }) => {
	await page.goto('/');
	const rows = Array.from({ length: 250 }, (_, i) => `Ward ${i + 1},${i + 20},${i + 30},${i + 40}`);
	await addFile(page, 'wards.csv', `Ward,Women,Men,Children\n${rows.join('\n')}\n`);
	await step(page, 'Choose figures').click();
	const panel = page.getByRole('region', { name: 'New figure' });
	const choose = async (column: string) => {
		const name = new RegExp(`Choose the numbers in column ${column}`);
		await page.getByRole('button', { name }).click();
		await panel.getByLabel(/A breakdown/).check();
		await panel.getByLabel('What does it count?').selectOption('people');
	};
	for (const column of ['B', 'C']) {
		await choose(column);
		await panel.getByRole('button', { name: 'Add figure' }).click();
	}
	await choose('D');
	await expect(panel).toContainText('up to 500 numbers of people, and they have 500 now');
	await expect(panel.getByRole('button', { name: 'Add figure' })).toBeDisabled();
});

test.describe('on a web host without HTTPS', () => {
	test.use({ baseURL: 'http://charity.test' });

	test('says that it needs HTTPS and takes no files @phone', async ({ page, baseURL }) => {
		await page.route(`${baseURL}/**`, async (route) => {
			const url = route.request().url().replace(baseURL!, 'http://localhost:4174');
			// Firefox passes the made-up name on, and the preview server refuses names it does not know.
			const headers = { ...route.request().headers(), host: 'localhost:4174' };
			await route.fulfill({ response: await route.fetch({ url, headers }) });
		});
		await page.goto('/');
		await expect(page.getByRole('alert')).toContainText('needs an address that starts with https');
		await expect(page.getByRole('link')).toHaveAttribute('href', 'https://charity.test/');
		await expect(page.locator('input, button')).toHaveCount(0);
		expect(await page.evaluate(() => isSecureContext)).toBe(false);
	});
});
