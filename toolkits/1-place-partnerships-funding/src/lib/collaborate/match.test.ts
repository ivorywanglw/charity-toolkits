import { describe, expect, it } from 'vitest';
import { assess, detectServices, score } from './match.ts';

const value = (criteria: ReturnType<typeof assess>, key: string) =>
	criteria.find((c) => c.key === key)!.value;

describe('detectServices', () => {
	it('does not read the town of Reading as a library', () => {
		expect(detectServices('A youth club in Reading for teenagers')).toEqual(['youth']);
	});
	it('still finds reading groups and libraries', () => {
		expect(detectServices('Runs a reading group')).toEqual(['library']);
		expect(detectServices('Volunteer-run libraries')).toEqual(['library']);
	});
});

describe('assess and score', () => {
	it('scores two unrelated charities at zero, with no points for need by default', () => {
		const criteria = assess(
			{ text: 'Debt advice for older people' },
			{ text: 'Football for young people', distanceMiles: 80, purposeFitPct: 0 }
		);
		expect(value(criteria, 'need')).toBeNull();
		expect(score(criteria)).toBe(0);
	});

	it('uses the community need level when there is one', () => {
		const criteria = assess(
			{ text: 'Food bank for families' },
			{
				text: 'Debt advice for families',
				distanceMiles: 1,
				purposeFitPct: 70,
				need: { level: 1, evidence: ['Both declare Hackney.'] }
			}
		);
		expect(value(criteria, 'need')).toBe(1);
		expect(score(criteria)).toBe(90);
	});

	it('marks what it cannot judge and withholds a total built on too little', () => {
		const criteria = assess({ text: 'Runs events' }, { text: 'Runs events' });
		expect(criteria.map((c) => c.value)).toEqual([null, null, null, null, null]);
		expect(score(criteria)).toBeNull();
	});

	it('leaves unassessed criteria out instead of counting them as zero', () => {
		expect(
			score([
				{ weight: 0.6, value: 1 },
				{ weight: 0.4, value: null }
			])
		).toBe(100);
		expect(
			score([
				{ weight: 0.5, value: 1 },
				{ weight: 0.5, value: null }
			])
		).toBeNull();
	});
});
