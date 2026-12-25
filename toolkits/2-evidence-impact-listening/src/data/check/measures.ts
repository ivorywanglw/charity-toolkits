/**
 * Suggests what a column counts from its heading, and whether its rows can be added together.
 * It is a first guess for a person to confirm. When the heading does not say, it says so.
 */
import type { Measure } from '../../lib/figures';
import { heading, readAt, rowLabel, type CellRef, type Source, type Unit } from '../../lib/table';

export type Adding =
	/** Each thing is counted once, so rows can be added: sessions, meals, pounds, attendances. */
	| 'yes'
	/** The same person can be in several rows. */
	| 'people'
	/** Percentages, averages and scores. */
	| 'rate'
	/** A count on one date, such as a waiting list. Adding months would repeat it. */
	| 'snapshot'
	| 'unknown';

export interface Guess {
	measure: Measure | null;
	adding: Adding;
}

const RATE =
	/%|\bper ?cent(age)?s?\b|\bpercentages?\b|\bproportion\b|\brates?\b|\bratio\b|\b(average|avg|mean|median)\b|\bscores?\b|\bratings?\b|\bper (person|head|session|hour|participant|member|week|month)\b|\bout of (5|10|100)\b/i;
const SNAPSHOT =
	/\bwait(ing)? ?list\b|\bat (the )?(end|start)\b|\b(month|quarter|year|period)[ -]end\b|\bcurrent(ly)?\b|\bactive\b|\bopen cases\b|\bcase ?load\b|\bbalance\b|\breserves\b|\bon roll\b|\bcapacity\b|\bas at\b|\bto date\b|\bytd\b|\bcumulative\b|\brunning total\b/i;
const MONEY =
	/£|\b(costs?|spen[dt]|spending|income|budget|expenditure|expenses?|fees?|donations?|grants?|salar(y|ies)|wages?|funding|raised|price|balance|reserves)\b/i;
const HOURS = /\b(hours?|hrs?|minutes|mins)\b/i;
const VOLUNTEERS = /\b(volunteers?|staff|trustees?|helpers?|employees?)\b/i;
const ATTENDANCES =
	/\battendances?\b|\bvisits?\b|\bfootfall\b|\bcontacts?\b|\bbookings?\b|\bcheck[ -]?ins?\b|\bsign[ -]?ins?\b|\bplaces (filled|taken)\b|\bcalls?\b|\breferrals?\b|\bappointments?\b|\bsessions attended\b/i;
const PEOPLE =
	/\b(people|persons?|participants?|attendees|beneficiar(y|ies)|individuals?|clients?|members?|service users?|residents?|users?|learners?|pupils?|students?|child(ren)?|babies|teenagers?|adults?|wom[ae]n|m[ae]n|girls?|boys?|carers?|parents?|famil(y|ies)|households?|unique|head ?count|reached|starters|joiners|refugees?|patients?|tenants?|veterans?|older|young(er)?)\b/i;
const ACTIVITY =
	/\b(sessions?|events?|workshops?|class(es)?|clubs?|groups?|meals?|parcels?|deliver(y|ies)|trips?|activit(y|ies)|courses?|items?|packs?|leaflets?|meetings?|visits made|plans?|homes|days|weeks)\b/i;

export function guessMeasure(heading: string, unit: Unit = null): Guess {
	if (unit === '%' || RATE.test(heading)) return { measure: 'other', adding: 'rate' };
	const snapshot = SNAPSHOT.test(heading);
	const adds = (measure: Measure, adding: Adding): Guess => ({
		measure,
		adding: snapshot ? 'snapshot' : adding
	});
	if (HOURS.test(heading)) return adds('hours', 'yes');
	if (unit === '£' || MONEY.test(heading)) return adds('money', 'yes');
	if (ATTENDANCES.test(heading)) return adds('attendances', 'yes');
	if (VOLUNTEERS.test(heading)) return adds('volunteers', 'people');
	if (PEOPLE.test(heading)) return adds('people', 'people');
	if (ACTIVITY.test(heading)) return adds('activity', 'yes');
	return { measure: null, adding: snapshot ? 'snapshot' : 'unknown' };
}

/**
 * True when a column or row is named after people, but the person says it counts something else.
 * Small numbers are protected only for people, so this is worth asking about.
 */
export function namesPeople(source: Source, cells: CellRef[], measure: Measure): boolean {
	if (measure === 'people' || measure === 'attendances' || measure === 'volunteers') return false;
	return cells.some((ref) => {
		const reading = readAt(source, ref);
		if (reading.kind === 'number' && reading.unit !== null) return false;
		const column = guessMeasure(heading(source, ref.col)).measure;
		const guess = column ?? guessMeasure(rowLabel(source, ref.row)).measure;
		return guess === 'people' || guess === 'attendances';
	});
}
