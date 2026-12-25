/** Reads a charity's own software spreadsheet. The file is read in the browser and not sent anywhere. */
import Papa from 'papaparse';
import { newId } from 'record-helpers';
import { parseUkDate } from './dates';
import { listOf } from './format';
import { findOddities } from './software';
import { LIMITS, type Tool } from './state';
import { library, sameName, type FunctionId } from './tech-library';

export const TEMPLATE_HEADINGS = [
	'Name',
	'Used for',
	'Cost per year',
	'Seats paid for',
	'Seats used',
	'Renewal date',
	'Last date to cancel',
] as const;

type Field =
	| 'name'
	| 'job'
	| 'annualCost'
	| 'monthlyCost'
	| 'unclearCost'
	| 'period'
	| 'seatsPaid'
	| 'seatsUsed'
	| 'renews'
	| 'cancelBy';

/**
 * Headings we recognise, in lower case with only letters kept, best first. "Name" comes late
 * because beside a "Software" column it usually holds a person's name.
 */
const HEADINGS: Record<Field, string[]> = {
	name: [
		'software',
		'softwarename',
		'tool',
		'toolname',
		'app',
		'appname',
		'product',
		'productname',
		'subscription',
		'service',
		'name',
		'supplier',
	],
	job: ['usedfor', 'purpose', 'category', 'function', 'type', 'job'],
	annualCost: [
		'costperyear',
		'annualcost',
		'yearlycost',
		'annualspend',
		'annualprice',
		'priceperyear',
		'costpa',
		'costannual',
		'costyearly',
	],
	monthlyCost: [
		'costpermonth',
		'monthlycost',
		'monthlyspend',
		'monthlyprice',
		'pricepermonth',
		'costpm',
		'costmonthly',
	],
	// Says how much but not how often. Read as yearly, with a warning.
	unclearCost: ['cost', 'price', 'spend', 'amount'],
	period: [
		'billingperiod',
		'billingfrequency',
		'billing',
		'frequency',
		'paymentfrequency',
		'period',
	],
	seatsPaid: ['seatspaidfor', 'seatspaid', 'licences', 'licenses', 'seats', 'users'],
	seatsUsed: ['seatsused', 'activeusers', 'licencesused', 'licensesused', 'used'],
	renews: ['renewaldate', 'renews', 'renewal', 'expires', 'expirydate', 'nextrenewal'],
	cancelBy: ['lastdatetocancel', 'cancelby', 'noticeby', 'noticedate'],
};

/** Wording about VAT, which says nothing about what a column holds. */
const VAT = /\(?(\b(ex|exc|excl|excluding|inc|incl|including|plus)\.?|\+)\s*vat\b\)?/i;
const WITHOUT_VAT = /\b(ex|exc|excl|excluding|plus)\.?\s*vat\b|\+\s*vat\b/i;
/** "Total", "Grand total:" or "Total cost", but not a product such as Total AV. */
const TOTAL_ROW =
	/^(grand |sub[- ]?|overall )?totals?\b(?! (?!cost|spend|price|amount|per|for|annual|yearly|monthly|software|ex|inc)\w)/i;

export interface CsvResult {
	tools: Tool[];
	/** Things the person should check, in plain English, with spreadsheet row numbers. */
	warnings: string[];
}

export class CsvError extends Error {}

function lettersOnly(value: string): string {
	return value.toLowerCase().replace(/[^a-z]/g, '');
}

function findColumns(headings: string[]): Partial<Record<Field, number>> {
	const cleaned = headings.map((heading) => lettersOnly(heading.replace(VAT, '')));
	const columns: Partial<Record<Field, number>> = {};
	for (const field of Object.keys(HEADINGS) as Field[]) {
		for (const name of HEADINGS[field]) {
			const index = cleaned.indexOf(name);
			if (index !== -1) {
				columns[field] = index;
				break;
			}
		}
	}
	return columns;
}

function findJob(value: string): FunctionId | null {
	const wanted = lettersOnly(value);
	if (!wanted) return null;
	return (
		library.functions.find((f) => lettersOnly(f.label) === wanted || f.id === wanted)?.id ?? null
	);
}

/** Commas only where they separate thousands, so "12,50" is not read as 1250. */
const WHOLE = String.raw`(\d{1,9}|\d{1,3}(,\d{3}){1,2})`;
const POUNDS = new RegExp(String.raw`^£?\s*${WHOLE}(\.\d{1,2})?$`);
const COUNT = new RegExp(`^${WHOLE}$`);

function parseNumber(value: string, pattern: RegExp): number | null {
	const trimmed = value.trim();
	return pattern.test(trimmed) ? Number(trimmed.replace(/[£,\s]/g, '')) : null;
}

/** "£1,200.50" to 1200.5, and "Free" to 0. Null for anything that is not clearly one amount. */
export function parsePounds(value: string): number | null {
	if (/^free$/i.test(value.trim())) return 0;
	return parseNumber(value, POUNDS);
}

function parseCount(value: string): number | null {
	return parseNumber(value, COUNT);
}

/** How many payments make a year. Null for wording we do not know, such as "every 3 years". */
function paymentsPerYear(period: string): number | null {
	// "12 month" is one payment a year and "3 year" is a third of one. Leave numbers to the person.
	if (/\d/.test(period)) return null;
	const word = lettersOnly(period);
	if (/^(per|every|each)?(year|yr|annum)$|^(year|annual)ly$|^annual$|^pa$/.test(word)) return 1;
	if (/^(per|every|each)?(month|mth)$|^monthly$|^pm$/.test(word)) return 12;
	if (/^(per|every|each)?quarter$|^quarterly$/.test(word)) return 4;
	return null;
}

/** The row that names the most columns we know, so a title such as "Software" is passed over. */
function findHeadingRow(rows: string[][]): number {
	let best = -1;
	let most = 0;
	rows.slice(0, 20).forEach((row, index) => {
		const columns = findColumns(row);
		const count = Object.keys(columns).length;
		if (columns.name !== undefined && count > most) {
			best = index;
			most = count;
		}
	});
	return best;
}

/** What the person should know about how we read the columns. */
function describeColumns(headings: string[], columns: Partial<Record<Field, number>>): string[] {
	const notes: string[] = [];
	const { annualCost, monthlyCost, unclearCost, period } = columns;
	const hasPeriod = annualCost !== undefined || monthlyCost !== undefined;
	if (monthlyCost !== undefined) {
		notes.push('We multiplied monthly costs by 12 to get a cost per year.');
	}
	if (!hasPeriod && unclearCost !== undefined && period === undefined) {
		notes.push(
			`We read “${headings[unclearCost]!.trim()}” as the cost per year. If it is per month or per person, correct the costs.`,
		);
	}
	const costColumns = hasPeriod ? [annualCost, monthlyCost] : [unclearCost];
	if (costColumns.some((index) => index !== undefined && WITHOUT_VAT.test(headings[index]!))) {
		notes.push('These costs leave out VAT, so what you pay may be higher.');
	}
	const used = new Set(
		Object.entries(columns)
			.filter(([field]) => !(hasPeriod && (field === 'unclearCost' || field === 'period')))
			.map(([, index]) => index),
	);
	const unused = headings.filter((heading, index) => heading.trim() && !used.has(index));
	if (unused.length) {
		notes.push(`We did not use these columns: ${unused.map((h) => h.trim()).join(', ')}.`);
	}
	return notes;
}

/**
 * Turns the file's bytes into text. Excel in the UK often saves CSV as Windows-1252, where £ is
 * not valid UTF-8, and its "Unicode Text" is UTF-16, which starts with one of two known pairs.
 */
export function decodeCsv(bytes: ArrayBuffer): string {
	const [first, second] = new Uint8Array(bytes);
	// Excel workbooks are zip files ("PK"), and the older .xls format starts D0 CF.
	if ((first === 0x50 && second === 0x4b) || (first === 0xd0 && second === 0xcf)) {
		throw new CsvError(
			'That is a spreadsheet and not a CSV file. Open it, choose Save As or Download, pick CSV, and try again.',
		);
	}
	if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes);
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		text = new TextDecoder('windows-1252').decode(bytes);
	}
	if (text.includes('\0')) {
		throw new CsvError('We could not read that file. Save it again as CSV and try again.');
	}
	return text;
}

/** @param existing Names already on the charity's list, to warn about adding them twice. */
export function readSoftwareCsv(content: string, existing: string[] = []): CsvResult {
	// A line break at the end can make Papa Parse guess the wrong separator in a short file.
	const { data, errors } = Papa.parse<string[]>(content.replace(/^\uFEFF/, '').trimEnd(), {
		skipEmptyLines: false,
	});
	// Papa Parse also reports guessing the separator, which is normal for a file with one column.
	const badQuote = errors.find(({ type }) => type === 'Quotes');
	if (badQuote) {
		throw new CsvError(
			`A quotation mark near row ${(badQuote.row ?? 0) + 1} is missing or out of place, so we cannot tell where the rows end. Fix it and try again.`,
		);
	}
	if (!data.some((row) => row.some((value) => value.trim()))) {
		throw new CsvError('That file is empty.');
	}
	const headingRow = findHeadingRow(data);
	if (headingRow === -1) {
		throw new CsvError(
			'We could not find a column called Name, Tool or Software. Add one to the first row and try again.',
		);
	}
	const columns = findColumns(data[headingRow]!);
	const warnings = describeColumns(data[headingRow]!, columns);
	const tools: Tool[] = [];

	data.slice(headingRow + 1).forEach((row, index) => {
		const rowNumber = headingRow + index + 2;
		const cell = (field: Field) => (row[columns[field] ?? -1] ?? '').trim();
		const name = cell('name').slice(0, LIMITS.name);
		if (!name) {
			if (row.some((value) => value.trim())) {
				warnings.push(`Row ${rowNumber} has no name, so we left it out.`);
			}
			return;
		}
		if (TOTAL_ROW.test(name)) {
			warnings.push(`Row ${rowNumber} (${name}) looks like a total, so we left it out.`);
			return;
		}

		function read<T>(field: Field, parse: (value: string) => T | null, problem: string): T | null {
			const raw = cell(field);
			if (!raw) return null;
			const value = parse(raw);
			if (value === null) warnings.push(`Row ${rowNumber} (${name}): ${problem} “${raw}”.`);
			return value;
		}

		const readCost = (field: Field) => read(field, parsePounds, 'we could not read the cost');
		function yearlyCost(): number | null {
			const yearly = readCost('annualCost');
			if (yearly !== null) return yearly;
			const monthly = readCost('monthlyCost');
			if (monthly !== null) return Math.round(monthly * 1200) / 100;
			const hasPeriod = columns.annualCost !== undefined || columns.monthlyCost !== undefined;
			if (hasPeriod) return null;
			const cost = readCost('unclearCost');
			if (!cost || columns.period === undefined) return cost;
			const period = cell('period');
			const payments = paymentsPerYear(period);
			if (payments === null) {
				warnings.push(
					`Row ${rowNumber} (${name}): we left the cost out, because we do not know how often it is paid${period ? `: “${period}”` : ''}.`,
				);
				return null;
			}
			if (payments > 1) {
				warnings.push(
					`Row ${rowNumber} (${name}): we multiplied the cost by ${payments}, because it is paid “${period}”.`,
				);
			}
			return Math.round(cost * payments * 100) / 100;
		}

		const tool: Tool = {
			id: newId(),
			name,
			job: read('job', findJob, 'we do not have a job called'),
			annualCost: yearlyCost(),
			seatsPaid: read('seatsPaid', parseCount, 'we could not read the seats paid for'),
			seatsUsed: read('seatsUsed', parseCount, 'we could not read the seats used'),
			renews: read('renews', parseUkDate, 'we could not read the renewal date') ?? '',
			cancelBy: read('cancelBy', parseUkDate, 'we could not read the last date to cancel') ?? '',
		};
		tools.push(tool);
		for (const odd of findOddities(tool)) warnings.push(`Row ${rowNumber} (${name}): ${odd}`);
	});

	if (tools.length > LIMITS.tools) {
		throw new CsvError(`That file has more than ${LIMITS.tools} rows. Split it and try again.`);
	}
	tools.forEach(({ name }, index) => {
		const same = tools.filter((other) => sameName(other.name, name));
		if (same.length > 1 && same[0] === tools[index]) {
			const names = [...new Set(same.map((tool) => tool.name))];
			warnings.push(
				`${listOf(names)} ${names.length > 1 ? 'look like one tool' : 'is'} listed ${same.length} times. If it is one subscription, delete the extras.`,
			);
		}
	});
	const already = tools.filter(({ name }) => existing.some((other) => sameName(other, name)));
	if (already.length) {
		warnings.push(
			`Already on your list: ${listOf(already.map((tool) => tool.name))}. Adding them again counts their cost twice.`,
		);
	}
	return { tools, warnings };
}

export function templateCsv(): string {
	return Papa.unparse([
		[...TEMPLATE_HEADINGS],
		['Mailchimp', 'Email newsletters', '240', '3', '2', '31/03/2027', '28/02/2027'],
	]);
}
