import { readCharityNumber } from 'identifiers';
import type { AppSettings } from '../client/settings.ts';

export const SCHEMES = { ew: 'GB-CHC', sc: 'GB-SC', ni: 'GB-NIC' } as const;

/**
 * The app's own register IDs, such as ew/1164883 → identifiers used by 360Giving award records.
 * A number that names its own register, such as ew/NIC100166 from Settings, wins over the one beside it.
 */
export function grantOrganisationId(id: string): string {
	const named = /^(?:ew|sc|ni)\/(SC|NIC)(\d{6})$/i.exec(id);
	if (named) return named[1].toUpperCase() === 'SC' ? `GB-SC-SC${named[2]}` : `GB-NIC-${named[2]}`;
	const ew = /^ew\/(\d{1,10})$/i.exec(id);
	if (ew) return `GB-CHC-${ew[1]}`;
	const sc = /^sc\/(\d{6})$/i.exec(id);
	if (sc) return `GB-SC-SC${sc[1]}`;
	const ni = /^ni\/(\d{6})$/i.exec(id);
	if (ni) return `GB-NIC-${ni[1]}`;
	return id;
}

/**
 * A register number that someone typed into the search, which shows the charity it finds. People also paste the longer form, such as GB-CHC-1164277.
 * A Scottish number starts with SC. A Northern Irish one looks like any other, so it keeps its NIC.
 */
export const typedNumber = (value: string) =>
	value
		.trim()
		.replace(/^GB-(?:CHC|SC|(NIC))-/i, '$1')
		.slice(0, 12);

const FORMS = {
	'GB-CHC':
		'Charity Commission numbers have seven digits starting with 1, or six digits starting with 2 or more.',
	'GB-SC': 'Scottish charity numbers have SC and six digits.',
	'GB-NIC': 'Northern Irish charity numbers have six digits starting with 1.'
};

/** The charity's own number from Settings. Nobody sees a match for it, so a doubtful one has no ID. */
export function ownNumber({
	orgNumber,
	defaultCountry
}: Pick<AppSettings, 'orgNumber' | 'defaultCountry'>): {
	id: string | null;
	problem: string | null;
} {
	const { id, register, problem } = readCharityNumber(orgNumber, SCHEMES[defaultCountry]);
	if (!problem) return { id, problem };
	if (problem === 'company_number')
		return {
			id,
			problem:
				'This looks like a company number. Charity numbers in England and Wales do not start with 0.'
		};
	if (!register) return { id, problem: 'Enter only the number, as the charity register gives it.' };
	return {
		id,
		problem: `This cannot be right. ${FORMS[register]} If yours is from another register, choose that under Search.`
	};
}
