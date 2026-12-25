/** What the award history and the charity register add to a funder. Prompts to check, never verdicts. */
import type { FunderFacts } from '../place/real/funders.js';
import { day, money } from '../format.ts';

/** Why a past funder may be a dead end, in a sentence. Null when the register gives no reason. */
export function funderCaution(facts: FunderFacts | undefined): string | null {
	const register = facts?.register;
	if (!register) return null;
	if (register.status === 'removed') {
		const when = register.removed_on ? ` on ${day(register.removed_on)}` : '';
		return register.same_name_now_registered
			? `This charity left the register${when}. One with the same name is registered now, so look for that one.`
			: `This charity left the register${when}.`;
	}
	const trouble = [
		register.insolvent && 'insolvent',
		register.in_administration && 'in administration'
	].filter(Boolean);
	if (trouble.length) return `The register says that this charity is ${trouble.join(' and ')}.`;
	return register.says_no_unsolicited_requests
		? `The register entry says: “${register.says_no_unsolicited_requests}”`
		: null;
}

/**
 * A prompt when a request is far from what the funder usually gives: over twice the top of its middle
 * half of awards, or under half the bottom. Null when it is not far, or when nothing is known.
 */
export function unusualRequest(
	amount: number | null,
	usual: FunderFacts['typical_award'] | undefined
): string | null {
	if (amount === null || !usual) return null;
	const side = amount > usual.high * 2 ? 'more' : amount < usual.low / 2 ? 'less' : null;
	return (
		side &&
		`${money(amount)} is much ${side} than this funder usually gives. Half of its awards to charities in the last five years, across all its programmes, were between ${money(usual.low)} and ${money(usual.high)}. Ask what it would consider.`
	);
}
