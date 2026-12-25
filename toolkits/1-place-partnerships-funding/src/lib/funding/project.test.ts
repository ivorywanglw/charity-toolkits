import { describe, expect, it } from 'vitest';
import catalogue from '#lib/data/opportunities.json';
import { matchProgrammes } from './matching.ts';
import { validateOpportunities } from './opportunities.ts';
import { parseProject, usableProject } from './project.ts';

const now = new Date('2026-12-25T10:00:00Z');
const programmes = validateOpportunities(catalogue);
const match = (saved: object) =>
	matchProgrammes(
		programmes,
		{
			...usableProject({ ...parseProject(null), ...saved }, now),
			description: '',
			country: 'England'
		},
		now
	);

describe('usableProject', () => {
	it('treats a start date that has passed as not known, so the list stays', () => {
		expect(
			usableProject({ ...parseProject(null), startDate: '2026-12-24' }, now).startDate
		).toBeNull();
		expect(usableProject({ ...parseProject(null), startDate: '2026-12-25' }, now).startDate).toBe(
			'2026-12-25'
		);
		expect(match({ startDate: '2026-12-24' })).toHaveLength(programmes.length);
	});
	it('ignores an amount or income that cannot be right', () => {
		expect(match({ amount: -5, annualIncome: -1 })).toHaveLength(programmes.length);
		expect(match({ amount: 0 })).toHaveLength(programmes.length);
	});
});
