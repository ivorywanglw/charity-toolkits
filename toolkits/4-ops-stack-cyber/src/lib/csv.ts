/** Reads a charity's own software spreadsheet. The file is read in the browser and not sent anywhere. */
import Papa from 'papaparse';
import { parseUkDate } from './dates';
import { LIMITS, type Tool } from './state';
import { findTool, library, type FunctionId } from './tech-library';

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
	seatsPaid: ['seatspaidfor', 'seatspaid', 'licences', 'licenses', 'seats', 'users'],
	seatsUsed: ['seatsused', 'activeusers', 'licencesused', 'licensesused', 'used'],
	renews: ['renewaldate', 'renews', 'renewal', 'expires', 'expirydate', 'nextrenewal'],
	cancelBy: ['lastdatetocancel', 'cancelby', 'noticeby', 'noticedate'],
};

/** Wording about VAT, which says nothing about what a column holds. */
const VAT = /\(?\b(ex|exc|excl|excluding|inc|incl|including|plus|\+)\.?\s*vat\b\)?/i;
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
const WHOLE = String.raw`(\d+|\d{1,3}(,\d{3})+)`;
const POUNDS = new RegExp(String.raw`^£?\s*${WHOLE}(\.\d{1,2})?$`);
const COUNT = new RegExp(`^${WHOLE}$`);

function parseNumber(value: string, pattern: RegExp): number | null {
	const trimmed = value.trim();
	return pattern.test(trimmed) ? Number(trimmed.replace(/[£,\s]/g, '')) : null;
}

/** "£1,200.50" to 1200.5. Null for anything that is not clearly one amount. */
export function parsePounds(value: string): number | null {
	return parseNumber(value, POUNDS);
}

function parseCount(value: string): number | null {
	return parseNumber(value, COUNT);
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
	const { annualCost, monthlyCost, unclearCost } = columns;
	const hasPeriod = annualCost !== undefined || monthlyCost !== undefined;
	if (monthlyCost !== undefined) {
		notes.push('We multiplied monthly costs by 12 to get a cost per year.');
	}
	if (!hasPeriod && unclearCost !== undefined) {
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
			.filter(([field]) => !(hasPeriod && field === 'unclearCost'))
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
 * not valid UTF-8, so fall back to that when the strict UTF-8 reading fails.
 */
export function decodeCsv(bytes: ArrayBuffer): string {
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

export function readSoftwareCsv(content: string): CsvResult {
	const { data } = Papa.parse<string[]>(content.replace(/^\uFEFF/, ''), { skipEmptyLines: false });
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
			return hasPeriod ? null : readCost('unclearCost');
		}

		tools.push({
			id: crypto.randomUUID(),
			name,
			job: read('job', findJob, 'we do not have a job called') ?? findTool(name)?.job ?? null,
			annualCost: yearlyCost(),
			seatsPaid: read('seatsPaid', parseCount, 'we could not read the seats paid for'),
			seatsUsed: read('seatsUsed', parseCount, 'we could not read the seats used'),
			renews: read('renews', parseUkDate, 'we could not read the renewal date') ?? '',
			cancelBy: read('cancelBy', parseUkDate, 'we could not read the last date to cancel') ?? '',
		});
	});

	if (tools.length > LIMITS.tools) {
		throw new CsvError(`That file has more than ${LIMITS.tools} rows. Split it and try again.`);
	}
	const names = tools.map((tool) => tool.name);
	for (const name of new Set(names.filter((name, index) => names.indexOf(name) !== index))) {
		warnings.push(`${name} is listed more than once. If it is one subscription, delete the extra.`);
	}
	return { tools, warnings };
}

export function templateCsv(): string {
	return Papa.unparse([
		[...TEMPLATE_HEADINGS],
		['Mailchimp', 'Email newsletters', '240', '3', '2', '31/03/2027', '28/02/2027'],
	]);
}
