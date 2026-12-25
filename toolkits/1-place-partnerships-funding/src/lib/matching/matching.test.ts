import { describe, expect, it } from 'vitest';
import { findTerms, normaliseText } from './terms.ts';
import {
	inferTags,
	purposeScore,
	scorePeer,
	searchWords,
	sharedWords,
	sizeScore,
	sortPeers,
	tellingWords
} from './peer-score.ts';

describe('findTerms', () => {
	it('matches whole words, plurals and marked stems only', () => {
		const words = { arts: ['art'], disability: ['disab*'], preschool: ['pre-school'] };
		expect(findTerms('A partner for starting out', words)).toEqual([]);
		expect(findTerms('Arts for disabled adults', words)).toEqual(['arts', 'disability']);
		expect(findTerms('Runs a pre school.', words)).toEqual(['preschool']);
	});

	it('normalises punctuation and apostrophes', () => {
		expect(normaliseText("Women’s aid,  St. Mary's")).toBe('womens aid st marys');
	});
});

describe('inferTags', () => {
	it('does not read themes inside other words or place names', () => {
		expect(inferTags('Greenwich partners start a department')).toEqual([]);
	});
	it('does not treat every mention of benefit as welfare benefits', () => {
		expect(inferTags('For the public benefit')).not.toContain('benefits');
		expect(inferTags('Welfare benefits and debt casework')).toEqual(['benefits', 'debt']);
	});
});

describe('peer scores', () => {
	it('gives no purpose points for sharing only filler words', () => {
		const score = purposeScore(
			'Food parcels for local families in our community',
			'Theatre for the local community'
		)!;
		expect(score).toBeLessThanOrEqual(7);
	});
	it('scores zero, not a floor, for unrelated text', () => {
		expect(purposeScore('Debt advice', 'Steam railway preservation')).toBe(0);
	});
	it('falls back to shared words when no theme is known', () => {
		expect(purposeScore('lifeboat rescue', 'Lifeboat crews and sea rescue')).toBe(40);
	});
	it('gives nothing for a word that only says what kind of body it is', () => {
		expect(purposeScore('boxing club', 'A chess club')).toBe(0);
		expect(purposeScore('lifeboat group', 'A chess group')).toBe(0);
		expect(sharedWords('boxing club', 'A chess club')).toEqual([]);
	});
	it('scores shared search words, so the score never contradicts them', () => {
		// The register's own words for Solace Women's Aid, and a differently worded charity.
		const solace =
			"SOLACE WOMEN'S AID THE PROMOTION OF THE PHYSICAL, EMOTIONAL AND PSYCHOLOGICAL WELL-BEING AND SAFETY OF VICTIMS OF DOMESTIC, SEXUAL AND ASSOCIATED ABUSE, IN PARTICULAR WOMEN, YOUNG PEOPLE AND CHILDREN.";
		expect(sharedWords('domestic abuse', solace)).toEqual(['domestic', 'abuse']);
		expect(purposeScore('domestic abuse', solace)).toBe(40);
		expect(purposeScore('domestic abuse', 'Ending gender-based violence')).toBe(40);
		expect(purposeScore('domestic abuse', 'A gospel choir')).toBe(0);
	});
	it('counts other forms of a word, as the search of the register does', () => {
		expect(sharedWords('bereavement', 'We listen to bereaved families')).toEqual(['bereavement']);
		expect(purposeScore('bereavement', 'We listen to bereaved families')).toBe(40);
		expect(purposeScore('café', 'A community cafe')).toBe(40);
		expect(tellingWords('bereaved and bereavement')).toEqual(['bereaved']);
		expect(searchWords('Rowing for rowers. Sailing. We row.')).toEqual([
			'rowing',
			'rowers',
			'sailing'
		]);
	});
	it('counts words that any charity uses neither as shared nor as a match', () => {
		const other = 'Theatre for the local community and the public benefit';
		expect(sharedWords('community food bank', other)).toEqual([]);
		expect(purposeScore('community food bank', other)).toBeLessThanOrEqual(7);
	});
	it('keeps unknown parts unknown and leaves them out of the total', () => {
		expect(sizeScore(null, 1000)).toBeNull();
		const score = scorePeer({
			focusText: 'Debt advice',
			peerText: 'Debt advice',
			focusIncome: 50_000,
			peerIncome: null,
			distanceMiles: null
		});
		expect(score).toEqual({ purpose: 40, size: null, location: null, total: 100 });
	});
	it('does not call unrelated neighbours of the same size a match', () => {
		const near = { focusIncome: 50_000, peerIncome: 50_000, distanceMiles: 0.5 };
		const total = (peerText: string) =>
			scorePeer({ focusText: 'Food parcels for local families', peerText, ...near }).total!;
		expect(total('Steam railway preservation')).toBe(0);
		expect(total('A theatre for the local community')).toBeLessThan(20);
		expect(total('Food parcels for local families')).toBe(100);
	});
	it('gives no total when purpose cannot be compared', () => {
		const score = scorePeer({
			focusText: 'Debt advice',
			peerText: ' ',
			focusIncome: 1,
			peerIncome: 1,
			distanceMiles: 1
		});
		expect(score.total).toBeNull();
	});
	it('sorts unknown values last', () => {
		const peer = (
			id: string,
			total: number | null,
			distanceMiles: number | null,
			income: number | null
		) => ({
			id,
			distanceMiles,
			income,
			score: { purpose: total, size: null, location: null, total }
		});
		const list = [peer('a', null, null, null), peer('b', 10, 5, 900), peer('c', 90, 9, 10)];
		const ids = (sort: 'match' | 'distance' | 'income') =>
			sortPeers(list, sort)
				.map((p) => p.id)
				.join('');
		expect([ids('match'), ids('distance'), ids('income')]).toEqual(['cba', 'bca', 'bca']);
	});
});
