import { readCharityNumber, type CharityRegister } from 'identifiers';
import type { Project } from './project';

/** The words for a charity number. packages/identifiers reads it and knows the rules. */

export const REGISTERS: { id: CharityRegister; name: string; form: string }[] = [
	{
		id: 'GB-CHC',
		name: 'Charity Commission for England and Wales',
		form: 'Charity Commission numbers have seven digits starting with 1, or six digits starting with 2 or more.'
	},
	{
		id: 'GB-SC',
		name: 'Scottish Charity Regulator (OSCR)',
		form: 'Scottish charity numbers have SC and six digits.'
	},
	{
		id: 'GB-NIC',
		name: 'Charity Commission for Northern Ireland',
		form: 'Northern Ireland charity numbers have six digits starting with 1.'
	}
];

export interface CharityNumber {
	/** In the shared form, such as GB-CHC-1234567, or null when there is none that can be right. */
	id: string | null;
	/** The number does not say which register it is from, so the person has to. */
	asksRegister: boolean;
	problem: string | null;
}

export function charityNumberOf(
	project: Pick<Project, 'charityNumber' | 'register'>
): CharityNumber {
	const found = readCharityNumber(project.charityNumber, project.register);
	const form = REGISTERS.find(({ id }) => id === found.register)?.form;
	const words = {
		choose_register: 'Choose the register this number is from.',
		not_a_charity_number: 'Enter only the number, as the charity register gives it.',
		company_number:
			'This looks like a company number. Charity numbers in England and Wales do not start with 0.',
		wrong_for_register: `This cannot be right. ${form}`
	};
	return {
		id: found.id,
		asksRegister: found.ask_register,
		problem: found.problem && words[found.problem]
	};
}
