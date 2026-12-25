import type { Profile } from '../charity/types.js';
import type { Condition } from './types.js';

export type Reach = 'applies' | 'does-not-apply' | 'depends';

/** null means that the charity has not said. */
type Known = boolean | null;

const and = (a: Known, b: Known): Known =>
	a === false || b === false ? false : a === null || b === null ? null : true;
const or = (a: Known, b: Known): Known =>
	a === true || b === true ? true : a === null || b === null ? null : false;
const not = (a: Known): Known => (a === null ? null : !a);

/** Whether a rule reaches this charity. Income thresholds are those in CC3 sections 5.2 and 9.1. */
export function reach(condition: Condition | undefined, profile: Profile): Reach {
	if (!condition) return 'applies';
	const { registered, incomeBand, structure } = profile;
	const cio: Known = structure === null ? null : structure === 'cio';
	const over10k: Known = incomeBand === null ? null : incomeBand !== 'up-to-10k';
	const over25k: Known = incomeBand === null ? null : incomeBand === 'over-25k';

	const meets: Record<Condition, Known> = {
		registered,
		'income-over-10k': and(registered, over10k),
		'income-up-to-10k': and(registered, and(not(over10k), not(cio))),
		'income-over-10k-or-cio': and(registered, or(over10k, cio)),
		'income-over-25k-or-cio': and(registered, or(over25k, cio))
	};
	const result = meets[condition];
	return result === null ? 'depends' : result ? 'applies' : 'does-not-apply';
}

export const CONDITION_TEXT: Record<Condition, string> = {
	registered: 'Registered charities',
	'income-over-10k': 'Registered charities with income over £10,000',
	'income-up-to-10k': 'Registered charities with income up to £10,000, except CIOs',
	'income-over-10k-or-cio': 'Registered charities with income above £10,000, and all CIOs',
	'income-over-25k-or-cio': 'Registered charities with income above £25,000, and all CIOs'
};
