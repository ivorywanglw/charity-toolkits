import assert from 'node:assert/strict';
import test from 'node:test';
import catalogue from './fixtures/programmes-2026-12-04.json' with { type: 'json' };
import { validateOpportunities, type Opportunity } from '../src/lib/funding/opportunities.ts';
import {
	assessProgramme,
	matchProgrammes,
	strictestAnswer,
	validateProject,
	type FundingProject
} from '../src/lib/funding/matching.ts';
import { purposeOverlap } from '../src/lib/funding/purpose.ts';

const now = new Date('2026-12-04T12:00:00Z');
const programmes = validateOpportunities(catalogue);
const p = (id: string) => programmes.find((p) => p.id === id)!;
const project: FundingProject = {
	amount: 8000,
	startDate: '2027-04-03',
	description: 'Youth sport sessions',
	focus: 'sport',
	expense: 'activities',
	country: 'England',
	annualIncome: 59178
};
const assess = (id: string, changes: Partial<FundingProject> = {}) =>
	assessProgramme(p(id), { ...project, ...changes }, now);
const check = (id: string, key: string, changes: Partial<FundingProject> = {}) =>
	assess(id, changes).checks.find((c) => c.key === key)!;

test('an £8k sports project is shortlisted; a £30k request cannot be rescued by many peer grants', () => {
	assert.equal(assess('sport-england-movement').category, 'shortlist');
	assert.equal(assess('sport-england-movement', { amount: 30000 }).category, 'not-fit');
	const results = matchProgrammes(programmes, { ...project, amount: 30000 }, now, [
		{ funderId: 'GB-COH-RC000766', peerCount: 30, evidence: [] }
	]);
	assert.notEqual(results[0].programme.id, 'sport-england-movement');
	assert.equal(
		results.find((r) => r.programme.id === 'sport-england-movement')!.category,
		'not-fit'
	);
});

test('hard grant boundaries and expense exclusions are programme-specific', () => {
	for (const [amount, status] of [
		[299, 'fail'],
		[300, 'pass'],
		[15000, 'pass'],
		[15001, 'fail']
	] as const)
		assert.equal(check('sport-england-movement', 'amount', { amount }).status, status);
	assert.equal(check('garfield-weston-regular', 'amount', { amount: 100000 }).status, 'fail');
	assert.equal(check('tnl-awards-for-all-england', 'amount', { amount: 20000 }).status, 'pass');
	assert.equal(
		check('tnl-reaching-communities-england', 'amount', { amount: 20000 }).status,
		'fail'
	);
	assert.equal(check('clothworkers-open', 'expense', { expense: 'core' }).status, 'fail');
	assert.equal(check('clothworkers-open', 'expense', { expense: 'capital' }).status, 'pass');
	assert.equal(check('sport-england-movement', 'expense', { expense: 'core' }).status, 'unknown');
});

test('annual and typical ranges never become hard total-request limits', () => {
	assert.equal(check('bbc-project', 'amount', { amount: 60000 }).status, 'unknown');
	assert.equal(check('yapp-core', 'amount', { amount: 9000 }).status, 'unknown');
	assert.equal(check('hedley-projects', 'amount', { amount: 10000 }).status, 'unknown');
	assert.equal(check('jlc-open', 'amount', { amount: 60000 }).status, 'unknown');
});

test('lead time separates hard minimums from indicative decision times', () => {
	assert.equal(
		check('sport-england-movement', 'timing', { startDate: '2027-02-26' }).status,
		'pass'
	);
	assert.equal(
		check('sport-england-movement', 'timing', { startDate: '2027-02-25' }).status,
		'fail'
	);
	assert.equal(
		check('tnl-awards-for-all-england', 'timing', { startDate: '2026-12-10' }).status,
		'unknown'
	);
	assert.equal(
		assess('tnl-awards-for-all-england', { startDate: '2026-12-10', focus: 'community' }).category,
		'check'
	);
});

test('country, income thresholds and request-size-dependent limits are checked without inventing expenditure', () => {
	assert.equal(check('sport-england-movement', 'location', { country: 'Scotland' }).status, 'fail');
	assert.equal(
		check('clothworkers-open', 'income', { amount: 15000, annualIncome: 2000000 }).status,
		'fail'
	);
	assert.equal(
		check('clothworkers-open', 'income', { amount: 15001, annualIncome: 2000000 }).status,
		'pass'
	);
	assert.equal(
		check('clothworkers-open', 'income', { amount: 30000, annualIncome: 10000000 }).status,
		'fail'
	);
	assert.equal(check('paul-hamlyn-youth', 'income').status, 'fail');
	assert.equal(check('paul-hamlyn-youth', 'income', { annualIncome: null }).status, 'unknown');
	assert.ok(!assess('yapp-core').checks.some((c) => c.key === 'income'));
});

test('unknown information is not a match or a rejection; stale rules cannot reject a request', () => {
	const { conditions, ...unstructured } = p('sport-england-movement');
	const unknown = assessProgramme(unstructured, project, now);
	assert.equal(unknown.category, 'check');
	assert.equal(unknown.checks.find((c) => c.key === 'amount')!.status, 'unknown');
	const expired = assessProgramme(
		p('sport-england-movement'),
		{ ...project, amount: 30000 },
		new Date('2026-12-18T00:00:00Z')
	);
	assert.equal(expired.category, 'unlikely');
	assert.ok(!expired.checks.some((c) => c.status === 'fail'));
	assert.deepEqual(
		expired.blockers.map((c) => c.key),
		['amount']
	);
	assert.match(expired.blockers[0].detail, /4 December 2026, so check it again/);
	assert.equal(assess('city-bridge-access-to-justice').category, 'not-fit');
	assert.equal(check('heritage-10k-250k', 'focus').status, 'unknown');
});

test('invalid or incomplete requests cannot quietly produce recommendations', () => {
	for (const change of [
		{ amount: NaN },
		{ amount: -1 },
		{ startDate: '2027-02-30' },
		{ startDate: '2026-12-03' },
		{ annualIncome: -1 }
	])
		assert.throws(() => validateProject({ ...project, ...change }, now));
});

test('purpose changes the order of equally eligible leads without changing eligibility', () => {
	const input = {
		...project,
		focus: 'other' as const,
		description: 'Climate and wildlife conservation'
	};
	const results = matchProgrammes(programmes, input, now);
	assert.equal(results[0].programme.id, 'tnl-environment');
	assert.deepEqual(results[0].purpose.terms, ['environment']);
	const baseline = matchProgrammes(programmes, { ...input, description: '' }, now);
	assert.notEqual(baseline[0].programme.id, results[0].programme.id);
	for (const match of results)
		assert.equal(
			match.category,
			baseline.find((m) => m.programme.id === match.programme.id)!.category
		);
	const overBudget = matchProgrammes(
		programmes,
		{ ...input, description: 'football sport', amount: 30000 },
		now
	);
	assert.equal(
		overBudget.find((m) => m.programme.id === 'sport-england-movement')!.category,
		'not-fit'
	);
});

test('purpose overlap uses distinct whole terms and does not reward exclusion-only words', () => {
	const sport = p('sport-england-movement');
	assert.deepEqual(purposeOverlap('Football FOOTBALL boxing', sport).terms, ['sport']);
	assert.equal(purposeOverlap('We want to help people', sport).score, 0);
	assert.equal(purposeOverlap('sportingness', sport).score, 0);
	assert.equal(purposeOverlap('qwerty', sport).score, 0);
	assert.equal(purposeOverlap('sports clubs', p('screwfix-buildings')).score, 0);
});

test('funders that are paused or invitation-only are ruled out with the date checked', () => {
	for (const status of ['paused', 'invitation-only', 'closed'] as const) {
		const result = assessProgramme({ ...p('sport-england-movement'), status }, project, now);
		assert.equal(result.category, 'not-fit');
		assert.equal(result.blockers[0].key, 'availability');
		assert.match(result.blockers[0].detail, /Checked 4 December 2026/);
	}
});

test('an old check asks a question instead of ruling a funder out, even after its deadline', () => {
	const later = new Date('2027-02-01T12:00:00Z');
	for (const change of [{ status: 'closed' as const }, { deadlineAt: '2026-12-20T12:00:00Z' }]) {
		const result = assessProgramme({ ...p('sport-england-movement'), ...change }, project, later);
		const open = result.checks.find((c) => c.key === 'availability')!;
		assert.equal(result.category, 'unlikely');
		assert.deepEqual([open.status, open.stale], ['unknown', 'fail']);
		assert.match(open.detail, /check it again/);
	}
});

test('a funder with a local limit is never ticked for a charity based somewhere else', () => {
	const local = (id: string, place: { district: string; region: string } | null) => {
		const programme = p(id);
		const conditions = { ...programme.conditions!, area: { name: 'London', regions: ['London'] } };
		const result = assessProgramme({ ...programme, conditions }, { ...project, place }, now);
		return { result, check: result.checks.find((c) => c.key === 'location')! };
	};
	const leeds = local('trust-london-main', {
		district: 'Leeds',
		region: 'Yorkshire and The Humber'
	});
	assert.equal(leeds.result.category, 'unlikely');
	assert.equal(leeds.check.status, 'unknown');
	assert.match(leeds.check.detail, /Only funds work in London\. Your postcode is in Leeds/);
	assert.equal(leeds.result.blockers[0].key, 'location');
	assert.equal(
		local('trust-london-main', { district: 'Camden', region: 'London' }).check.status,
		'pass'
	);
	assert.equal(local('trust-london-main', null).check.status, 'unknown');
});

test('programmes can be ruled out before the charity has described a project', () => {
	const blank = {
		...project,
		amount: null,
		startDate: null,
		focus: null,
		expense: null,
		description: ''
	};
	validateProject(blank, now);
	const result = assessProgramme(p('sport-england-movement'), blank, now);
	assert.notEqual(result.category, 'shortlist');
	assert.equal(result.checks.find((c) => c.key === 'amount')!.status, 'unknown');
	const scotland = matchProgrammes(programmes, { ...blank, country: 'Scotland' }, now);
	assert.ok(scotland.some((m) => m.category === 'not-fit' && m.blockers[0].key === 'location'));
});

test('someone with too few programmes learns which answer removes the most', () => {
	const removed = (changes: Partial<FundingProject>) =>
		matchProgrammes(programmes, { ...project, ...changes }, now).filter((m) => m.blockers.length);
	const answers = { amount: 900_000, expense: 'capital' as const, focus: null, startDate: null };
	const strictest = strictestAnswer(matchProgrammes(programmes, { ...project, ...answers }, now))!;
	const without = { 'The amount': { amount: null }, 'What it pays for': { expense: null } }[
		strictest.answer
	]!;
	assert.ok(strictest.removed >= strictest.alone);
	assert.ok(strictest.alone > 0);
	assert.equal(
		removed(answers).length - removed({ ...answers, ...without }).length,
		strictest.alone
	);
	const open = {
		...project,
		amount: null,
		expense: null,
		focus: null,
		startDate: null,
		annualIncome: null
	};
	assert.equal(strictestAnswer(matchProgrammes(programmes, open, now)), null);
});

test('a request far from the usual award is a question, and never overrides a published limit', () => {
	const facts = (low: number, high: number) =>
		new Map(
			['GB-CHC-230260', 'GB-COH-RC000766'].map((id) => [
				id,
				{ id, name: id, typical_award: { low, middle: low, high }, register: null }
			])
		);
	const find = (id: string, amount: number, low: number, high: number) =>
		matchProgrammes(programmes, { ...project, amount }, now, [], facts(low, high)).find(
			(m) => m.programme.id === id
		)!;
	const usual = (m: ReturnType<typeof find>) => m.checks.find((c) => c.key === 'usual');
	const settled = find('sport-england-movement', 8000, 100, 200);
	assert.equal(settled.checks.find((c) => c.key === 'amount')!.status, 'pass');
	assert.equal(usual(settled), undefined);
	const open = programmes.find((x) => x.conditions?.amount?.basis !== 'total')!;
	const asked = matchProgrammes(
		[open],
		{ ...project, amount: 90000 },
		now,
		[],
		new Map([
			[
				open.funderId,
				{
					id: open.funderId,
					name: 'x',
					typical_award: { low: 1000, middle: 2000, high: 3000 },
					register: null
				}
			]
		])
	)[0];
	assert.equal(usual(asked)!.status, 'unknown');
	assert.match(usual(asked)!.detail, /much more than this funder usually gives/);
});

test('past awards say nothing about a request that the programme itself covers', () => {
	const usual = { low: 1000, middle: 2000, high: 5000 };
	const prompted = (amount: number, range: NonNullable<Opportunity['conditions']>['amount']) => {
		const programme = { ...p('sport-england-movement') };
		programme.conditions = { ...programme.conditions!, amount: range };
		return assessProgramme(programme, { ...project, amount }, now, undefined, usual).checks.some(
			(c) => c.key === 'usual'
		);
	};
	const typical = { min: 10000, max: 60000, basis: 'typical' } as const;
	assert.equal(prompted(45000, typical), false);
	assert.equal(prompted(60001, typical), true);
	const annual = { min: 1000, max: 40000, basis: 'annual' } as const;
	assert.equal(prompted(120000, { ...annual, years: 3 }), false);
	assert.equal(prompted(120001, { ...annual, years: 3 }), true);
	assert.equal(
		prompted(45000, annual),
		true,
		'without a stated number of years, one year is covered'
	);
	assert.equal(prompted(45000, { max: 60000, basis: 'total' }), false);
	assert.equal(prompted(45000, undefined), true);
});
