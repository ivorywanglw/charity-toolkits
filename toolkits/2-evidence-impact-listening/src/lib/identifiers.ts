import { cellName, type CellRef } from './table';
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
		pattern: /(?<![\d,.])(?:\+44 ?|0)(?:\d[ -]?){8,9}\d(?![\d,.])/g
	},
	{ what: 'a full postcode', level: 'check', pattern: /\b[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}\b/gi }
];

const HEADINGS: { what: string; pattern: RegExp }[] = [
	{ what: 'dates of birth', pattern: /\b(dob|d\.o\.b\.?|date of birth|birth ?date)\b/i },
	{
		what: 'people’s names',
		pattern:
			/\b(first|last|full|fore|sur|given|family|client|participant|beneficiary|service user|member|child|parent|carer|volunteer)[ _-]?names?\b|\bsurname\b/i
	},
	{
		what: 'contact details',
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
	rows.forEach((cells, row) =>
		cells.forEach((cell, col) => {
			for (const finding of findInText(cell.value)) note(finding, { row, col });
			if (row !== headingRow) return;
			for (const { what, pattern } of HEADINGS) {
				if (pattern.test(cell.value.trim())) note({ what, level: 'stop' }, { row, col });
			}
		})
	);
	return [...found.values()].map(({ what, level, where, count }) => ({
		what,
		level,
		where,
		count
	}));
}
