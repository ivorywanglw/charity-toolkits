/** The words for a charity number. packages/identifiers reads it and knows the rules. */
import { readCharityNumber as read, type CharityRegister } from 'identifiers';

export const registers: { id: CharityRegister; name: string; format: string }[] = [
	{
		id: 'GB-CHC',
		name: 'Charity Commission for England and Wales',
		format:
			'This can’t be a Charity Commission number. They have seven digits starting with 1, or six digits starting with 2 or more.',
	},
	{
		id: 'GB-SC',
		name: 'Scottish Charity Regulator (OSCR)',
		format: 'This can’t be a Scottish charity number. They have SC and six digits.',
	},
	{
		id: 'GB-NIC',
		name: 'Charity Commission for Northern Ireland',
		format:
			'This can’t be a Northern Ireland charity number. They have six digits starting with 1.',
	},
];

export interface CharityNumber {
	/** In the shared form, such as GB-CHC-1234567. Null when there is none, or it can't be right. */
	id: string | null;
	/** The number does not say which register it comes from, so the person has to. */
	askRegister: boolean;
	problem: { field: 'number' | 'register'; text: string } | null;
}

export function readCharityNumber(typed: string, chosen: CharityRegister | ''): CharityNumber {
	const { id, register, ask_register: askRegister, problem } = read(typed, chosen);
	if (!problem) return { id, askRegister, problem };
	if (problem === 'choose_register') {
		const text = 'Choose the register this number is from.';
		return { id, askRegister, problem: { field: 'register', text } };
	}
	const text = {
		not_a_charity_number: 'Enter only your charity’s number, as its register gives it.',
		company_number:
			'This looks like a company number. Charity numbers in England and Wales don’t start with 0.',
		wrong_for_register: registers.find((known) => known.id === register)?.format ?? '',
	}[problem];
	return { id, askRegister, problem: { field: 'number', text } };
}
