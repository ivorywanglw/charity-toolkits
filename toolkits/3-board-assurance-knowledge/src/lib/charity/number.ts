/** The charity's register number, as somebody typed it. packages/identifiers knows the rules. */
import { readCharityNumber } from 'identifiers';

/** The number in the shared form, such as GB-CHC-1234567, or why it cannot be right. */
export function readNumber(typed: string): { id: string | null; error: string | null } {
	const { id, register, problem } = readCharityNumber(typed, 'GB-CHC');
	if (register && register !== 'GB-CHC')
		return { id: null, error: 'This toolkit covers only charities in England and Wales.' };
	if (problem === 'company_number')
		return {
			id,
			error:
				'This looks like a company number. Charity numbers in England and Wales don’t start with 0.'
		};
	if (problem === 'not_a_charity_number')
		return { id, error: 'Enter only the number, as the Charity Commission gives it.' };
	return {
		id,
		error: problem && 'This is not a Charity Commission number. They have six or seven digits.'
	};
}
