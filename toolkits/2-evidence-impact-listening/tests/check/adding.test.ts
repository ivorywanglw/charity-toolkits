import { describe, expect, it } from 'vitest';
import { checkAdding, guessMeasure } from '../../src/data/check';
import { at, open } from './source';

const ACTIVITIES =
	'Activity,Sessions,People,Rating\nLunch club,12,40,4.5\nChoir,8,22,4.1\nTotal,20,51,4.3';

describe('checkAdding', () => {
	it('adds sessions', () => {
		const check = checkAdding(open(ACTIVITIES), at('B2', 'B3'), 'activity');
		expect(check).toMatchObject({ verdict: 'yes', atLeast: 20, atMost: 20, problems: [] });
	});

	it('refuses a total together with the rows it covers', () => {
		const check = checkAdding(open(ACTIVITIES), at('C2', 'C3', 'C4'), 'people');
		expect(check.verdict).toBe('no');
		expect(check.problems[0]).toMatchObject({ code: 'total_and_parts', cells: at('C4') });
	});

	it('asks before adding people across activities, and gives the limits', () => {
		const check = checkAdding(open(ACTIVITIES), at('C2', 'C3'), 'people');
		expect(check).toMatchObject({ verdict: 'ask', atLeast: 40, atMost: 62 });
		expect(check.question).toBe('Could the same person be counted in more than one of these rows?');
	});

	it('adds people across age groups, because each person has one age', () => {
		const file = open('Age group,People\n0-15,10\n16-24,12\n25+,9');
		expect(checkAdding(file, at('B2', 'B3', 'B4'), 'people').verdict).toBe('yes');
	});

	it('refuses ratings, percentages and mixed measures', () => {
		const file = open(ACTIVITIES);
		expect(checkAdding(file, at('D2', 'D3'), 'other').problems[0]!.code).toBe('rate_added');
		expect(checkAdding(file, at('B2', 'C2'), 'activity').problems[0]!.code).toBe(
			'different_things'
		);
	});

	it('refuses a quarter together with its months', () => {
		const file = open('Month,Visits\nApril,10\nMay,12\nJune,9\nQ1,31\nJuly,8');
		const check = checkAdding(file, at('B2', 'B3', 'B4', 'B5', 'B6'), 'attendances');
		expect(check.problems[0]).toMatchObject({ code: 'total_and_parts', cells: at('B5') });
	});

	it('refuses to add a waiting list month by month', () => {
		const file = open('Month,Waiting list\nApril,10\nMay,12\nJune,9');
		expect(checkAdding(file, at('B2', 'B3', 'B4'), 'people').problems[0]!.code).toBe(
			'snapshot_added'
		);
	});

	it('asks before adding a list of measures', () => {
		const file = open('Output,Target,Actual\nPeople supported,150,142\nSessions delivered,96,88');
		const check = checkAdding(file, at('C2', 'C3'), 'other');
		expect(check).toMatchObject({ verdict: 'ask', atMost: null });
		expect(check.problems[0]!.code).toBe('maybe_different_things');
	});

	it('gives a range when a small number is hidden, and does not call it missing', () => {
		const file = open('Activity,Visits\nLunch club,12\nChoir,<5\nArt,25');
		const check = checkAdding(file, at('B2', 'B3', 'B4'), 'attendances');
		expect(check).toMatchObject({ verdict: 'yes', atLeast: 37, atMost: 41 });
		expect(check.problems.map(({ code }) => code)).toEqual(['hidden_in_total']);
	});

	it('says how much of the data a total covers', () => {
		const file = open('Activity,Visits\nLunch club,12\nChoir,\nArt,25');
		const check = checkAdding(file, at('B2', 'B3', 'B4'), 'attendances');
		expect(check).toMatchObject({ verdict: 'yes', atLeast: 37, atMost: null });
		expect(check.problems[0]!.message).toContain('covers 2 of 3 cells');
	});
});

describe('guessMeasure', () => {
	it.each([
		['Sessions', 'activity', 'yes'],
		['People', 'people', 'people'],
		['Unique participants', 'people', 'people'],
		['Attendances', 'attendances', 'yes'],
		['Volunteer hours', 'hours', 'yes'],
		['Volunteers', 'volunteers', 'people'],
		['Cost per person', 'other', 'rate'],
		['Average rating', 'other', 'rate'],
		['Budget (£)', 'money', 'yes'],
		['Members at month end', 'people', 'snapshot'],
		['Total', null, 'unknown']
	])('%s', (heading, measure, adding) => {
		expect(guessMeasure(heading)).toEqual({ measure, adding });
	});
});
