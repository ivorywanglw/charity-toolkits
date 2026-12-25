import { describe, expect, it } from 'vitest';
import { CsvError, decodeCsv, parsePounds, readSoftwareCsv, templateCsv } from '../src/lib/csv';

describe('readSoftwareCsv', () => {
	it('reads its own template', () => {
		const { tools, warnings } = readSoftwareCsv(templateCsv());
		expect(warnings).toEqual([]);
		expect(tools).toHaveLength(1);
		expect(tools[0]).toMatchObject({
			name: 'Mailchimp',
			job: 'newsletter',
			annualCost: 240,
			seatsPaid: 3,
			seatsUsed: 2,
			renews: '2027-03-31',
			cancelBy: '2027-02-28',
		});
	});

	it('copes with other headings, a title row, quoted amounts and a byte-order mark', () => {
		const { tools, warnings } = readSoftwareCsv(
			'\uFEFFOur subscriptions,,\r\nSoftware,Annual Cost,Renewal\r\nXero,"£1,200.50",1/4/27\r\n',
		);
		expect(warnings).toEqual([]);
		expect(tools[0]).toMatchObject({
			name: 'Xero',
			// The library knows Xero's job, but the file does not say it.
			job: null,
			annualCost: 1200.5,
			renews: '2027-04-01',
		});
	});

	it('reports what it could not read, with the spreadsheet row, and never guesses', () => {
		const { tools, warnings } = readSoftwareCsv(
			'Name,Annual cost,Seats,Renews\nZoom,about £10,lots,31/02/2027\n,50,,\n\nSlack,20 a month,,\n',
		);
		expect(tools.map((t) => [t.name, t.annualCost, t.seatsPaid, t.renews])).toEqual([
			['Zoom', null, null, ''],
			['Slack', null, null, ''],
		]);
		expect(warnings).toHaveLength(5);
		expect(warnings[0]).toBe('Row 2 (Zoom): we could not read the cost “about £10”.');
		expect(warnings[3]).toBe('Row 3 has no name, so we left it out.');
		expect(warnings[4]).toContain('Row 5 (Slack)');
	});

	it('prefers a yearly cost column over a plain cost column', () => {
		const { tools } = readSoftwareCsv('Name,Cost,Annual cost\nZoom,10,120\n');
		expect(tools[0]!.annualCost).toBe(120);
	});

	const read = (content: string) => {
		const { tools, warnings } = readSoftwareCsv(content);
		return { rows: tools.map((tool) => [tool.name, tool.annualCost]), warnings };
	};

	it('turns monthly costs into yearly ones and says so', () => {
		expect(read('Software,Monthly cost\nZoom,10.99\n')).toEqual({
			rows: [['Zoom', 131.88]],
			warnings: ['We multiplied monthly costs by 12 to get a cost per year.'],
		});
		expect(read('Software,Cost (monthly),Annual cost\nZoom,10,\nXero,10,100\n').rows).toEqual([
			['Zoom', 120],
			['Xero', 100],
		]);
	});

	it('says when a heading does not give the period, or leaves out VAT', () => {
		expect(read('Software,Price\nZoom,10\n').warnings).toEqual([
			'We read “Price” as the cost per year. If it is per month or per person, correct the costs.',
		]);
		for (const heading of ['Annual cost (ex VAT)', 'Annual cost + VAT', 'Annual cost plus VAT']) {
			expect(read(`Software,${heading}\nZoom,10\n`), heading).toEqual({
				rows: [['Zoom', 10]],
				warnings: ['These costs leave out VAT, so what you pay may be higher.'],
			});
		}
	});

	it('names the columns it did not use', () => {
		expect(read('Name,Software,Cost per user\nSam,Zoom,10\n')).toEqual({
			rows: [['Zoom', null]],
			warnings: ['We did not use these columns: Name, Cost per user.'],
		});
	});

	it('leaves out totals but keeps tools whose names start with Total', () => {
		const { rows, warnings } = read(
			'Tool,Annual cost\nZoom,10\nTotal AV,20\nTotal,30\nGrand total:,30\nTotal cost,30\n',
		);
		expect(rows).toEqual([
			['Zoom', 10],
			['Total AV', 20],
		]);
		expect(warnings).toHaveLength(3);
	});

	it('passes over a title row that looks like a heading', () => {
		expect(read('Software,\nName,Annual cost\nZoom,10\n').rows).toEqual([['Zoom', 10]]);
	});

	it('points out a tool listed twice', () => {
		expect(read('Tool\nZoom\nZoom\n').warnings).toEqual([
			'Zoom is listed 2 times. If it is one subscription, delete the extras.',
		]);
		expect(read('Tool\nMailchimp\nMail Chimp\n').warnings).toEqual([
			'Mailchimp and Mail Chimp look like one tool listed 2 times. If it is one subscription, delete the extras.',
		]);
	});

	it('tells apart names with no Latin letters', () => {
		expect(read('Tool\n工具\n软件\n').warnings).toEqual([]);
	});

	it('points out a tool that is already on the list', () => {
		const { warnings } = readSoftwareCsv('Tool\nZoom\nXero\n', ['ZOOM', 'Slack']);
		expect(warnings).toEqual([
			'Already on your list: Zoom. Adding them again counts their cost twice.',
		]);
	});

	it('never multiplies a period that has a number in it', () => {
		const periods = ['12 month', '3-month', '3 year', '1'];
		const { rows, warnings } = read(
			`Tool,Cost,Billing\n${periods.map((period, i) => `Tool ${i},240,${period}`).join('\n')}\n`,
		);
		expect(rows.map(([, cost]) => cost)).toEqual([null, null, null, null]);
		expect(warnings).toHaveLength(4);
	});

	it('refuses a file with a quotation mark out of place', () => {
		const file = 'Tool,Annual cost\nZoom,100\n"Xero,300\nSlack,200\n';
		expect(() => readSoftwareCsv(file)).toThrow(/quotation mark near row 3/);
		expect(() => readSoftwareCsv('Tool,Annual cost\n"Xero,300\nSlack,"£1,000"\n')).toThrow(
			CsvError,
		);
		expect(read('Tool,Annual cost\n"Zoom, the ""old"" one",100\n').rows).toEqual([
			['Zoom, the "old" one', 100],
		]);
	});

	it('leaves out a cost when it does not know how often it is paid', () => {
		const { rows, warnings } = read('Tool,Cost,Billing\nZoom,10,every 3 years\nXero,10,\n');
		expect(rows).toEqual([
			['Zoom', null],
			['Xero', null],
		]);
		expect(warnings).toHaveLength(2);
	});

	it('explains when there is no name column', () => {
		expect(() => readSoftwareCsv('Date,Amount\n1/1/2027,5\n')).toThrow(CsvError);
		expect(() => readSoftwareCsv(' \n')).toThrow('That file is empty.');
	});
});

it('reads only clear amounts of money', () => {
	expect(['£1,234', '12.5', ' 0 '].map(parsePounds)).toEqual([1234, 12.5, 0]);
	for (const unclear of [
		'',
		'-5',
		'10-20',
		'$12',
		'1.234',
		'1e3',
		'12,50',
		'1,2345',
		'10 20',
		'9'.repeat(400),
	]) {
		expect(parsePounds(unclear)).toBeNull();
	}
});

it('reads £ from both UTF-8 and older Excel files', () => {
	const text = 'Name,Cost\nZoom,£130\n';
	const utf8 = new TextEncoder().encode(text);
	const excel = Uint8Array.from(text, (character) => character.charCodeAt(0));
	for (const bytes of [utf8, excel]) {
		expect(readSoftwareCsv(decodeCsv(bytes.buffer)).tools[0]!.annualCost).toBe(130);
	}
});

it('refuses Excel workbooks and other files that are not text, and says what to do', () => {
	const bytes = (...values: number[]) => Uint8Array.from(values).buffer;
	expect(() => decodeCsv(bytes(0x50, 0x4b, 3, 4))).toThrow(/pick CSV/);
	expect(() => decodeCsv(bytes(0xd0, 0xcf, 0x11, 0xe0))).toThrow(/pick CSV/);
	expect(() => decodeCsv(bytes(78, 0, 97, 0))).toThrow(CsvError);
});
