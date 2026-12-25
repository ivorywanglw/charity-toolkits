import { personalDataIn } from 'record-helpers';
import { cellName, read, type CellRef } from './table';
import type { Cell } from './csv';

/**
 * Looks for details that identify a person. It catches fixed patterns only. It cannot recognise a
 * name in a sentence, so the interface must never say that text is anonymous.
 */

export interface Finding {
	what: string;
	/** “stop” means the file or report cannot go on. “check” means a person has to look. */
	level: 'stop' | 'check';
}

const PATTERNS: {
	what: string;
	level: Finding['level'];
	pattern: RegExp;
	test?: (m: string) => boolean;
}[] = [
	{
		what: 'an NHS number',
		level: 'stop',
		pattern: /(?<!\d)\d{3}[ -]?\d{3}[ -]?\d{4}(?!\d)/g,
		test: isNhsNumber
	},
	{
		what: 'a National Insurance number',
		level: 'stop',
		pattern:
			/\b(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b/gi
	},
	{ what: 'an email address', level: 'stop', pattern: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
	{
		what: 'a phone number',
		level: 'stop',
		pattern:
			/(?<![\w,.])(?:\+44[ .-]?(?:\(0\)[ .-]?)?|\(?0)(?:[ ().-]{0,2}\d){9,10}(?![\d,]|\.\d)/g,
		// Dates, times and decimals can have as many digits.
		test: (m) => !/^\d{1,2}[-./ ]\d{1,2}[-./ ]\d{4}|^0\.\d+$/.test(m)
	},
	{ what: 'a full postcode', level: 'check', pattern: /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/gi }
];

/** Headings that also suit a column of counts, such as “Phone” in a table of ways to get in touch. */
const HEADINGS: { what: string; pattern: RegExp; canCount?: boolean }[] = [
	{ what: 'dates of birth', pattern: /\b(dob|d\.o\.b\.?|date of birth|birth ?date)\b/i },
	{
		what: 'people’s names',
		canCount: true,
		pattern:
			/\b(first|last|full|fore|sur|given|family|client|participant|beneficiary|service user|member|child|parent|carer|volunteer)[ _-]?names?\b|\bsurname\b/i
	},
	{
		what: 'contact details',
		canCount: true,
		pattern:
			/\b(e-?mail|phone|telephone|mobile)( address| number| no\.?)?$|\b(home |postal )?address$/i
	},
	{
		what: 'personal reference numbers',
		pattern: /\bnhs (no|number|id)\b|\bnational insurance\b|\bni (no|number)\b/i
	}
];

/** NHS numbers end in a check digit (Modulus 11), which rules out most other ten-digit numbers. */
export function isNhsNumber(text: string): boolean {
	const digits = text.replace(/\D/g, '');
	if (digits.length !== 10 || /^(\d)\1{9}$/.test(digits)) return false;
	let sum = 0;
	for (let i = 0; i < 9; i += 1) sum += Number(digits[i]) * (10 - i);
	const check = (11 - (sum % 11)) % 11;
	return check !== 10 && check === Number(digits[9]);
}

export function findInText(text: string): Finding[] {
	return PATTERNS.filter(({ pattern, test }) =>
		[...text.matchAll(pattern)].some((match) => !test || test(match[0]))
	).map(({ what, level }) => ({ what, level }));
}

/** For a box that asks for a role or an organisation, where “Dr Jane Smith” is wrong as well. */
export const personalDetailIn = (text: string): string | null =>
	findInText(text)[0]?.what ?? personalDataIn(text);

export interface FileFinding extends Finding {
	/** Where it is. The value itself is never repeated. */
	where: string;
	count: number;
}

export function findInRows(rows: Cell[][], headingRow: number): FileFinding[] {
	const found = new Map<string, FileFinding & { first: CellRef }>();
	const note = (finding: Finding, ref: CellRef) => {
		const existing = found.get(finding.what);
		if (existing) existing.count += 1;
		else found.set(finding.what, { ...finding, first: ref, where: cellName(ref), count: 1 });
	};
	const below = (row: number, col: number) =>
		rows
			.slice(row + 1)
			.map((cells) => cells[col]?.value.trim() ?? '')
			.filter(Boolean);
	const isCount = (text: string) => /^\d{1,3}(,?\d{3})?$/.test(text);
	rows.forEach((cells, row) => {
		const filled = cells.filter(({ value }) => value.trim() !== '');
		// A second table, or a title above the first, means that other rows can hold headings too.
		const couldBeHeadings =
			row === headingRow ||
			(filled.length > 1 && filled.every(({ value }) => read(value).kind === 'text'));
		cells.forEach((cell, col) => {
			for (const finding of findInText(cell.value)) note(finding, { row, col });
			if (!couldBeHeadings) return;
			const text = cell.value.trim();
			const values = below(row, col);
			for (const { what, pattern, canCount } of HEADINGS) {
				if (!pattern.test(text)) continue;
				if (canCount && values.length > 0 && values.every(isCount)) continue;
				note({ what, level: 'stop' }, { row, col });
			}
			// “Name” can head a list of clubs as well as a list of people, so a person has to say.
			const names = values.filter((name) => !/^(grand |sub-?)?totals?$/i.test(name));
			if (
				/^names?$/i.test(text) &&
				names.length > 0 &&
				new Set(names).size === names.length &&
				names.every((name) => !/\d/.test(name))
			) {
				note({ what: 'a list of names', level: 'check' }, { row, col });
			}
		});
	});
	return [...found.values()].map(({ what, level, where, count }) => ({
		what,
		level,
		where,
		count
	}));
}
