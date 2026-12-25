import { validateConditions, type ProgrammeConditions } from './programme-conditions.ts';
/** What the funder said about new applications when the page was last reviewed. */
const statuses = ['open', 'closed', 'paused', 'invitation-only', 'upcoming', 'unknown'] as const;
const isDate = (value: unknown): value is string =>
	typeof value === 'string' &&
	/^\d{4}-\d{2}-\d{2}$/.test(value) &&
	Number.isFinite(Date.parse(value)) &&
	new Date(value).toISOString().slice(0, 10) === value;

/** Programme-level facts reviewed against an official source; not scraped predictions. */
export interface Opportunity {
	id: string;
	funderId: string;
	funderName?: string;
	title: string;
	status: (typeof statuses)[number];
	amount: string;
	eligibility: string;
	sourceUrl: string;
	reviewedAt: string;
	reviewWithinDays: number;
	deadlineAt: string | null;
	/** The funder's own words behind this record, the one on applying first. From `sourceUrl` unless it names a page. */
	quotes?: { text: string; url?: string }[];
	conditions?: ProgrammeConditions;
}

export function validateOpportunities(raw: unknown): Opportunity[] {
	if (!Array.isArray(raw)) throw new Error('Opportunities must be an array.');
	const ids = new Set<string>();
	for (const p of raw) {
		if (!p || typeof p !== 'object') throw new Error('Invalid opportunity.');
		for (const key of ['id', 'funderId', 'title', 'amount', 'eligibility']) {
			if (typeof p[key] !== 'string' || !p[key].trim()) throw new Error(`Missing ${key}.`);
		}
		if (ids.has(p.id)) throw new Error(`Duplicate opportunity ${p.id}.`);
		ids.add(p.id);
		if (p.funderName !== undefined && (typeof p.funderName !== 'string' || !p.funderName.trim()))
			throw new Error('Invalid funder name.');
		if (!statuses.includes(p.status)) throw new Error('Invalid status.');
		if (!isDate(p.reviewedAt)) throw new Error('Invalid review date.');
		if (!Number.isInteger(p.reviewWithinDays) || p.reviewWithinDays < 1 || p.reviewWithinDays > 30)
			throw new Error('Review interval must be 1–30 days.');
		if (typeof p.sourceUrl !== 'string' || new URL(p.sourceUrl).protocol !== 'https:')
			throw new Error('An official HTTPS source URL is required.');
		if (
			p.deadlineAt !== null &&
			(typeof p.deadlineAt !== 'string' ||
				!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(p.deadlineAt) ||
				!isDate(p.deadlineAt.slice(0, 10)) ||
				!Number.isFinite(Date.parse(p.deadlineAt)))
		)
			throw new Error('Deadline must be a UTC timestamp or null.');
		for (const quote of p.quotes ?? []) {
			if (typeof quote?.text !== 'string' || !quote.text.trim())
				throw new Error('A quotation needs text.');
			if (quote.url !== undefined && new URL(quote.url).protocol !== 'https:')
				throw new Error('A quotation needs an HTTPS page.');
		}
		if (p.conditions !== undefined) validateConditions(p.conditions);
	}
	return raw as Opportunity[];
}

/** What the last review says today, however old it is. A passed deadline closes a programme. */
export const statusAsRead = (p: Opportunity, now: Date): Opportunity['status'] =>
	p.deadlineAt && now.getTime() >= Date.parse(p.deadlineAt) ? 'closed' : p.status;

export type OpportunityStatus = Opportunity['status'] | 'needs-review';

/** Recompute on read: a successful fetch never renews a reviewed status. */
export function opportunityStatus(p: Opportunity, now: Date): OpportunityStatus {
	const time = now.getTime();
	if (!Number.isFinite(time)) throw new Error('Invalid current time.');
	const reviewed = Date.parse(`${p.reviewedAt}T00:00:00Z`);
	if (time < reviewed) return 'needs-review';
	if (time >= reviewed + p.reviewWithinDays * 86_400_000) return 'needs-review';
	return statusAsRead(p, now);
}

export const opportunityLabels: Record<OpportunityStatus, string> = {
	open: 'Open at last review',
	closed: 'Closed',
	paused: 'Paused',
	'invitation-only': 'By invitation only',
	upcoming: 'Upcoming',
	unknown: 'Status unknown',
	'needs-review': 'Needs a fresh check'
};
