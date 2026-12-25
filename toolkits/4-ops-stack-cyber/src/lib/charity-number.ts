/** Reads the number that a charity typed. The rules for each register are in packages/identifiers. */
import { parseOrgId } from 'identifiers';

/** `says` matches a number that names its own register. */
export const registers = [
	{
		id: 'GB-CHC',
		says: /^GB-CHC-/i,
		name: 'Charity Commission for England and Wales',
		format:
			'This can’t be a Charity Commission number. They have seven digits starting with 1, or six digits starting with 2 or more.',
	},
	{
		id: 'GB-SC',
		says: /^(GB-SC-|SC)/i,
		name: 'Scottish Charity Regulator (OSCR)',
		format: 'This can’t be a Scottish charity number. They have SC and six digits.',
	},
	{
		id: 'GB-NIC',
		// Not NI alone, which starts a company number.
		says: /^(GB-NIC-|NIC)/i,
		name: 'Charity Commission for Northern Ireland',
		format:
			'This can’t be a Northern Ireland charity number. They have six digits starting with 1.',
	},
] as const;

export type Register = (typeof registers)[number]['id'];

export interface CharityNumber {
	/** In the shared form, such as GB-CHC-1234567. Null when there is none, or it can't be right. */
	id: string | null;
	/** The number is only digits, so the person has to say which register it comes from. */
	askRegister: boolean;
	problem: { field: 'number' | 'register'; text: string } | null;
}

export function readCharityNumber(typed: string, chosen: Register | ''): CharityNumber {
	// People add commas and dashes, and text from a web page can hold characters that nobody sees.
	const number = typed
		.replace(/[\p{Cf},]/gu, '')
		.replace(/\p{Pd}/gu, '-')
		.trim()
		.replace(/^(SC|NIC)\s*-/i, '$1');
	if (!number) return { id: null, askRegister: false, problem: null };

	const askRegister = /^\d/.test(number);
	const refuse = (field: 'number' | 'register', text: string) => ({
		id: null,
		askRegister,
		problem: { field, text },
	});
	if (askRegister && !chosen) return refuse('register', 'Choose the register this number is from.');

	const register = registers.find(({ id, says }) =>
		askRegister ? id === chosen : says.test(number),
	);
	if (!register) {
		return refuse('number', 'Enter only your charity’s number, as its register gives it.');
	}
	// The package drops the zeros, which would turn a company number into another charity's number.
	if (register.id === 'GB-CHC' && /^(GB-CHC-\s*)?0/i.test(number)) {
		return refuse(
			'number',
			'This looks like a company number. Charity numbers in England and Wales don’t start with 0.',
		);
	}
	const { id, status } = parseOrgId(/^GB-/i.test(number) ? number : `${register.id}-${number}`);
	return status === 'ok' ? { id, askRegister, problem: null } : refuse('number', register.format);
}
