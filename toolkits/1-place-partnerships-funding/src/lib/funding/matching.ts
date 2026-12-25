import type { FunderFacts } from '../place/real/funders.js';
import { unusualRequest } from './funder-facts.ts';
import { opportunityStatus, statusAsRead, type Opportunity } from './opportunities.ts';
import { purposeOverlap } from './purpose.ts';
import {
	countries,
	expenses,
	focuses,
	type Country,
	type Expense,
	type Focus
} from './programme-conditions.ts';

/** Names as Postcodes.io gives them. */
export type Place = { district: string | null; region: string | null };

/** Null means the charity has not said yet, so the rules that need it stay unchecked. */
export interface FundingProject {
	amount: number | null;
	startDate: string | null;
	description: string;
	focus: Focus | null;
	expense: Expense | null;
	country: Country;
	/** Where the charity's postcode is. The work may be somewhere else. */
	place?: Place | null;
	annualIncome: number | null;
}
export type Check = {
	key: string;
	label: string;
	status: 'pass' | 'fail' | 'unknown';
	detail: string;
	/** What a rule we last read too long ago would have said. The status itself stays unknown. */
	stale?: 'pass' | 'fail';
	/** Probably breaks the rule, but only the charity can say. */
	doubtful?: boolean;
};
export interface PeerEvidence {
	funderId: string;
	peerCount: number;
	evidence: {
		recipientId: string;
		recipientName: string;
		grants: number;
		amountGbp: number;
		lastYear: number;
	}[];
}
const money = (n: number) =>
	new Intl.NumberFormat('en-GB', {
		style: 'currency',
		currency: 'GBP',
		maximumFractionDigits: 0
	}).format(n);
const validDate = (date: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(date) &&
	Number.isFinite(Date.parse(date)) &&
	new Date(date).toISOString().slice(0, 10) === date;

export function validateProject(project: FundingProject, now: Date) {
	const { amount, startDate, focus, expense, country, description, annualIncome } = project;
	if (amount !== null && (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000))
		throw new Error('Enter a grant request between £0.01 and £100 million.');
	if (startDate !== null && (!validDate(startDate) || startDate < now.toISOString().slice(0, 10)))
		throw new Error('Choose today or a future project start date.');
	if (
		(focus !== null && !(focus in focuses)) ||
		(expense !== null && !(expense in expenses)) ||
		!countries.includes(country)
	)
		throw new Error('Choose the project focus, expense and location.');
	if (typeof description !== 'string' || description.length > 2000)
		throw new Error('Keep your purpose under 2,000 characters.');
	if (annualIncome !== null && (!Number.isFinite(annualIncome) || annualIncome < 0))
		throw new Error('Enter a valid annual income or leave it blank.');
}

type Finding = Pick<Check, 'status' | 'detail' | 'doubtful'>;
type Rules = NonNullable<Opportunity['conditions']>;

const reviewDate = (date: string) =>
	new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	});

const AVAILABILITY: Record<Opportunity['status'], Finding> = {
	open: { status: 'pass', detail: 'Open to applications.' },
	closed: { status: 'fail', detail: 'Closed to applications.' },
	paused: { status: 'fail', detail: 'The funder has paused applications.' },
	'invitation-only': { status: 'fail', detail: 'The funder only accepts applications it invites.' },
	upcoming: { status: 'fail', detail: 'Applications have not opened yet.' },
	unknown: { status: 'unknown', detail: 'Check whether applications are open.' }
};

/** The programme's own words cover this request, so what the funder gave before adds nothing. */
function insidePublishedRange(rules: Rules | undefined, request: number | null): boolean {
	const { min = 0, max, years = 1 } = rules?.amount ?? {};
	return request !== null && max !== undefined && request >= min && request <= max * years;
}

function amountFinding(programme: Opportunity, project: FundingProject): Finding {
	const amount = programme.conditions?.amount;
	if (!amount || amount.basis !== 'total')
		return {
			status: 'unknown',
			detail:
				amount?.basis === 'annual'
					? `${programme.amount}. Confirm the annual split of your total request.`
					: amount?.basis === 'typical'
						? `${programme.amount}. This is typical funding, not a hard limit.`
						: 'Confirm the current grant range with the funder.'
		};
	if (project.amount === null)
		return { status: 'unknown', detail: `${programme.amount}. Add your amount to check it.` };
	if (amount.min !== undefined && project.amount < amount.min)
		return { status: 'fail', detail: `Minimum request: ${money(amount.min)}.` };
	if (
		amount.max !== undefined &&
		(amount.maxExclusive ? project.amount >= amount.max : project.amount > amount.max)
	)
		return {
			status: 'fail',
			detail: `Request must be ${amount.maxExclusive ? 'under' : 'no more than'} ${money(amount.max)}.`
		};
	return {
		status: 'pass',
		detail: `${money(project.amount)} fits the published limits. ${programme.amount}.`
	};
}

function locationFinding(rules: Rules | undefined, project: FundingProject): Finding {
	const { country, place } = project;
	if (!rules?.countries)
		return {
			status: 'unknown',
			detail: 'Confirm eligible locations and any borough restrictions.'
		};
	if (!rules.countries.includes(country))
		return { status: 'fail', detail: `Only funds work in ${rules.countries.join(', ')}.` };
	const { area } = rules;
	if (!area)
		return {
			status: 'pass',
			detail: `${country} is within the country coverage; check any local restrictions.`
		};
	const limit = `Only funds work in ${area.name}.`;
	const checkable = area.regions || area.districts || area.excludedRegions;
	if (!checkable || !place?.district)
		return { status: 'unknown', detail: `${limit} Check that your work is there.` };
	const inside =
		!area.excludedRegions?.includes(place.region ?? '') &&
		(area.regions?.includes(place.region ?? '') ||
			area.districts?.includes(place.district) ||
			!(area.regions || area.districts));
	return inside
		? { status: 'pass', detail: `${limit} Your postcode is in ${place.district}.` }
		: {
				status: 'unknown',
				doubtful: true,
				detail: `${limit} Your postcode is in ${place.district}, so this fits only if the work happens there.`
			};
}

function expenseFinding(rules: Rules | undefined, expense: Expense | null): Finding {
	if (expense === null)
		return { status: 'unknown', detail: 'Say what the grant would pay for to check this.' };
	if (rules?.excludedExpenses?.includes(expense))
		return { status: 'fail', detail: `${expenses[expense]} are excluded by this programme.` };
	if (rules?.allowedExpenses?.includes(expense))
		return {
			status: 'pass',
			detail: `${expenses[expense]} are an allowed cost category; project-specific restrictions still apply.`
		};
	return { status: 'unknown', detail: 'Confirm that this programme covers these costs.' };
}

function focusFinding(rules: Rules | undefined, focus: Focus | null): Finding {
	if (focus !== null && rules?.focus?.includes(focus))
		return {
			status: 'pass',
			detail: `Your selected focus overlaps with the programme remit: ${focuses[focus].toLowerCase()}.`
		};
	return {
		status: 'unknown',
		detail: rules?.focus
			? `Explain the connection to ${rules.focus.map((f) => focuses[f].toLowerCase()).join(' / ')}.`
			: 'Check the programme priorities against your project.'
	};
}

function timingFinding(rules: Rules | undefined, startDate: string | null, now: Date): Finding {
	if (rules?.leadDays === undefined)
		return {
			status: 'unknown',
			detail: 'Confirm decision times and whether work can start before an award.'
		};
	if (startDate === null)
		return {
			status: 'unknown',
			detail: `Allow ${rules.leadDays} days before you start. Add your start date to check it.`
		};
	const days = Math.floor(
		(Date.parse(`${startDate}T00:00:00Z`) - Date.parse(now.toISOString().slice(0, 10))) / 86_400_000
	);
	if (days >= rules.leadDays)
		return {
			status: 'pass',
			detail: `${days} days until your project: allows the published ${rules.leadDays}-day lead time. Apply promptly; a decision is not guaranteed.`
		};
	return rules.leadKind === 'minimum'
		? {
				status: 'fail',
				detail: `Apply at least ${rules.leadDays} days before starting; your project is ${days} days away.`
			}
		: {
				status: 'unknown',
				detail: `Allow around ${rules.leadDays} days for a decision; your project starts in ${days} days. Discuss timing with the funder.`
			};
}

/** Null when the programme publishes no income rule. */
function incomeFinding(rules: Rules | undefined, project: FundingProject): Finding | null {
	const small =
		rules?.smallGrant && project.amount !== null && project.amount <= rules.smallGrant.requestMax
			? rules.smallGrant
			: null;
	const max = small ? small.incomeMaxExclusive : rules?.incomeMax;
	const exclusive = small ? true : rules?.incomeMaxExclusive;
	const min = rules?.incomeMin;
	if (min === undefined && max === undefined) return null;
	const income = project.annualIncome;
	if (income === null)
		return {
			status: 'unknown',
			detail: 'Add annual income to check the organisation-size requirement.'
		};
	if (min !== undefined && income < min)
		return { status: 'fail', detail: `Annual income must be at least ${money(min)}.` };
	if (max !== undefined && (exclusive ? income >= max : income > max))
		return {
			status: 'fail',
			detail: `Annual income must be ${exclusive ? 'under' : 'no more than'} ${money(max)}.`
		};
	return {
		status: 'pass',
		detail: `Reported income of ${money(income)} fits the published limits.`
	};
}

export type MatchCategory = 'shortlist' | 'check' | 'unlikely' | 'not-fit';

/**
 * Checks one programme's published rules against a project.
 *
 * Once a review has expired, its rules can no longer establish a match or a rejection. A mismatch
 * under the old rule still matters to someone deciding where to spend time, so it is kept as
 * `stale` and puts the programme in `unlikely` instead of `not-fit`.
 */
export function assessProgramme(
	programme: Opportunity,
	project: FundingProject,
	now: Date,
	peer?: PeerEvidence,
	usual?: FunderFacts['typical_award']
) {
	const status = opportunityStatus(programme, now);
	const fresh = status !== 'needs-review';
	const rules = programme.conditions;
	const reviewed = reviewDate(programme.reviewedAt);
	const checks: Check[] = [];
	const add = (key: string, label: string, finding: Finding | null) => {
		if (!finding) return;
		if (fresh || finding.status === 'unknown') checks.push({ key, label, ...finding });
		else
			checks.push({
				key,
				label,
				status: 'unknown',
				detail: `${finding.detail} That is from ${reviewed}, so check it again.`,
				stale: finding.status
			});
	};
	const availability = AVAILABILITY[statusAsRead(programme, now)];
	add('availability', 'Open to applications', {
		...availability,
		detail: fresh ? `${availability.detail} Checked ${reviewed}.` : availability.detail
	});
	add('income', 'Organisation size', incomeFinding(rules, project));
	add('location', 'Project location', locationFinding(rules, project));
	const amount = amountFinding(programme, project);
	add('amount', 'Your request', amount);
	// What a programme publishes says more than history, so history only speaks when that settles nothing.
	const unusual =
		amount.status === 'unknown' && !insidePublishedRange(rules, project.amount)
			? unusualRequest(project.amount, usual)
			: null;
	add('usual', 'Usual award', unusual ? { status: 'unknown', detail: unusual } : null);
	add('expense', 'Use of funds', expenseFinding(rules, project.expense));
	add('timing', 'Start date', timingFinding(rules, project.startDate, now));
	add('focus', 'Project focus', focusFinding(rules, project.focus));
	add('remaining', 'Before applying', {
		status: 'unknown',
		detail: rules?.toConfirm ?? programme.eligibility
	});
	const checkedFit = checks.filter((c) => c.key !== 'remaining').every((c) => c.status === 'pass');
	const category: MatchCategory = checks.some((c) => c.status === 'fail')
		? 'not-fit'
		: checks.some((c) => c.stale === 'fail' || c.doubtful)
			? 'unlikely'
			: status === 'open' && checkedFit
				? 'shortlist'
				: 'check';
	return {
		programme,
		purpose: purposeOverlap(project.description, programme),
		checks,
		category,
		peer: peer ?? null,
		currentStatus: status,
		/** The rules this project breaks, current or last known. */
		blockers: checks.filter((c) => c.status === 'fail' || c.stale === 'fail' || c.doubtful),
		passed: checks.filter((c) => c.status === 'pass').length,
		unknown: checks.filter((c) => c.status === 'unknown').length
	};
}

const RANK: Record<MatchCategory, number> = { shortlist: 0, check: 1, unlikely: 2, 'not-fit': 3 };

export function matchProgrammes(
	programmes: Opportunity[],
	project: FundingProject,
	now: Date,
	evidence: PeerEvidence[] = [],
	facts: ReadonlyMap<string, FunderFacts> = new Map()
) {
	validateProject(project, now);
	const byFunder = new Map(evidence.map((p) => [p.funderId, p]));
	return programmes
		.map((p) =>
			assessProgramme(
				p,
				project,
				now,
				byFunder.get(p.funderId),
				facts.get(p.funderId)?.typical_award
			)
		)
		.sort(
			(a, b) =>
				RANK[a.category] - RANK[b.category] ||
				Number(b.currentStatus === 'open') - Number(a.currentStatus === 'open') ||
				b.purpose.score - a.purpose.score ||
				b.passed - a.passed ||
				(b.peer?.peerCount ?? 0) - (a.peer?.peerCount ?? 0) ||
				a.programme.id.localeCompare(b.programme.id)
		);
}
export type ProgrammeMatch = ReturnType<typeof assessProgramme>;

/** Checks that depend on something the person told us, in the words of the form. */
const ANSWERS: Record<string, string> = {
	income: 'Your yearly income',
	location: 'Where the work happens',
	amount: 'The amount',
	expense: 'What it pays for',
	timing: 'The start date',
	focus: 'The main focus'
};

/**
 * The answer that removes the most programmes, so that someone with too few knows which one to
 * look at again. `alone` counts those that nothing else removes. Null when no answer removes any.
 */
export function strictestAnswer(
	matches: ProgrammeMatch[]
): { answer: string; removed: number; alone: number } | null {
	const found = Object.entries(ANSWERS).map(([key, answer]) => {
		const removed = matches.filter((m) => m.blockers.some((b) => b.key === key));
		return {
			answer,
			removed: removed.length,
			alone: removed.filter((m) => m.blockers.length === 1).length
		};
	});
	const [top] = found.sort((a, b) => b.removed - a.removed || b.alone - a.alone);
	return top.removed ? top : null;
}
