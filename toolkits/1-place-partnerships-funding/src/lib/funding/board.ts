/**
 * The verification board: programmes a charity is considering, and what someone there has
 * confirmed with the funder. Only a person's own check counts here. Catalogue and web results
 * arrive as hints, never as confirmations.
 */
import type { LiveFundingLead } from './live.ts';
import type { ProgrammeMatch } from './matching.ts';
import { opportunityStatus, type Opportunity } from './opportunities.ts';

export const BOARD_CHECKS = {
	open: 'Applications are open to new applicants',
	applicant: 'They fund our kind of organisation',
	income: 'Our income is within their limits',
	area: 'They fund work in our area',
	costs: 'They pay for these costs and this amount',
	deadline: 'The deadline is confirmed'
} as const;
export type BoardCheckKey = keyof typeof BOARD_CHECKS;
export const BOARD_CHECK_KEYS = Object.keys(BOARD_CHECKS) as BoardCheckKey[];

export type Answer = 'unknown' | 'yes' | 'no';

export type BoardCheck = {
	answer: Answer;
	/** The funder's own words. */
	quote: string;
	url: string;
	/** When someone at the charity recorded this answer (ISO time). */
	checkedAt: string | null;
	/** Identifies this answer in an exchange file. A changed answer gets a new id. */
	recordId: string | null;
	/** The last record another tool may hold for this check, which this answer replaces. */
	supersedes: string | null;
	/** Names the page behind this answer in an exchange file. Answers from one page share it. */
	sourceId: string | null;
	/** True once this answer, or its withdrawal, has gone into an exported file. */
	exported: boolean;
	/** When a file last carried an answer to this check, or its withdrawal (ISO time). */
	exportedAt: string | null;
	/** The role that the first file named. Later files repeat it, whoever saves them. */
	confirmedBy: string | null;
};

export type BoardItem = {
	id: string;
	title: string;
	funder: string;
	url: string;
	amount: string;
	/** Closing date, YYYY-MM-DD. Null for rolling programmes or when it is not known. */
	deadline: string | null;
	addedAt: string;
	/** What our catalogue or a web page said, to help with checking. */
	hints: Partial<Record<BoardCheckKey, string>>;
	checks: Record<BoardCheckKey, BoardCheck>;
};

/** What stays of a removed programme that a file already carries: the IDs, and none of its words. */
export type WithdrawnItem = Pick<BoardItem, 'id' | 'checks'>;

export type Board = { board: BoardItem[]; withdrawn: WithdrawnItem[] };

/** Funders change their terms, so an answer needs checking again after this long. */
export const RECHECK_AFTER_DAYS = 30;
const DAY = 86_400_000;

export type Stage = 'verify' | 'ready' | 'ruled-out' | 'past';

const blankCheck = (): BoardCheck => ({
	answer: 'unknown',
	quote: '',
	url: '',
	checkedAt: null,
	recordId: null,
	supersedes: null,
	sourceId: null,
	exported: false,
	exportedAt: null,
	confirmedBy: null
});

export function isDay(value: unknown): value is string {
	return (
		typeof value === 'string' &&
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		Number.isFinite(Date.parse(value)) &&
		new Date(value).toISOString().slice(0, 10) === value
	);
}

export function isWebUrl(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	try {
		return ['http:', 'https:'].includes(new URL(value).protocol);
	} catch {
		return false;
	}
}

export function newBoardItem(
	input: Pick<BoardItem, 'id' | 'title' | 'funder' | 'url'> &
		Partial<Pick<BoardItem, 'amount' | 'deadline' | 'hints'>>,
	now: Date
): BoardItem {
	return {
		amount: '',
		deadline: null,
		hints: {},
		...input,
		addedAt: now.toISOString(),
		checks: Object.fromEntries(
			BOARD_CHECK_KEYS.map((key) => [key, blankCheck()])
		) as BoardItem['checks']
	};
}

const HINT_FOR: Record<string, BoardCheckKey> = {
	availability: 'open',
	income: 'income',
	location: 'area',
	amount: 'costs',
	remaining: 'applicant'
};

export function itemFromMatch(match: ProgrammeMatch, now: Date): BoardItem {
	const { programme } = match;
	const hints: BoardItem['hints'] = {};
	for (const check of match.checks) {
		const key = HINT_FOR[check.key];
		if (key) hints[key] = check.detail;
	}
	return newBoardItem(
		{
			id: `programme:${programme.id}`,
			title: programme.title,
			funder: programme.funderName ?? '',
			url: programme.sourceUrl,
			amount: programme.amount,
			deadline: programme.deadlineAt?.slice(0, 10) ?? null,
			hints
		},
		now
	);
}

export function itemFromLead(lead: LiveFundingLead, now: Date): BoardItem {
	return newBoardItem(
		{ id: `source:${crypto.randomUUID()}`, title: lead.title, funder: lead.host, url: lead.url },
		now
	);
}

/** The page that an answer came from: its own, or else the programme's. */
export const answerUrl = (item: BoardItem, check: Pick<BoardCheck, 'url'>) =>
	isWebUrl(check.url) ? check.url : item.url;

/** The record that a reader of the files holds for this check. */
export const lastExported = (check: BoardCheck) =>
	check.exported ? check.recordId : check.supersedes;

/**
 * Records an answer. It replaces the last answer that was exported, if there is one. Clearing an
 * exported answer leaves a dated record behind, so that the next file can withdraw it.
 */
export function answerCheck(
	item: BoardItem,
	key: BoardCheckKey,
	answer: Pick<BoardCheck, 'answer' | 'quote' | 'url'>,
	now: Date,
	newId: () => string = () => crypto.randomUUID()
): BoardItem {
	const previous = item.checks[key];
	const cleared = answer.answer === 'unknown';
	if (cleared && previous.answer === 'unknown') return item;
	const supersedes = lastExported(previous);
	const samePage = Object.values(item.checks).find(
		(c) => c.sourceId && answerUrl(item, c) === answerUrl(item, { url: answer.url.trim() })
	);
	const next: BoardCheck =
		cleared && !supersedes
			? blankCheck()
			: {
					answer: answer.answer,
					quote: cleared ? '' : answer.quote.trim(),
					url: cleared ? '' : answer.url.trim(),
					checkedAt: now.toISOString(),
					recordId: newId(),
					supersedes,
					sourceId: cleared ? null : (samePage?.sourceId ?? newId()),
					exported: false,
					exportedAt: previous.exportedAt,
					confirmedBy: null
				};
	return { ...item, checks: { ...item.checks, [key]: next } };
}

/** What to keep of a removed programme: nothing, unless a file already carries its answers. */
export function withdrawnItem(
	item: BoardItem,
	now: Date,
	newId?: () => string
): WithdrawnItem | null {
	const cleared = BOARD_CHECK_KEYS.reduce(
		(rest, key) => answerCheck(rest, key, { answer: 'unknown', quote: '', url: '' }, now, newId),
		item
	);
	return Object.values(cleared.checks).some((c) => c.recordId)
		? { id: item.id, checks: cleared.checks }
		: null;
}

/** A programme that comes back carries on from its withdrawn answers. */
export function readdBoardItem(item: BoardItem, withdrawn: WithdrawnItem[]): BoardItem {
	const earlier = withdrawn.find((i) => i.id === item.id);
	return earlier ? { ...item, checks: earlier.checks } : item;
}

/** A new date has not been confirmed, whatever was confirmed about the old one. */
export function setDeadline(item: BoardItem, deadline: string | null, now: Date): BoardItem {
	if (deadline === item.deadline) return item;
	const moved = { ...item, deadline };
	return item.checks.deadline.answer === 'unknown'
		? moved
		: answerCheck(moved, 'deadline', { answer: 'unknown', quote: '', url: '' }, now);
}

export function needsRecheck(check: BoardCheck, now: Date): boolean {
	return (
		check.checkedAt !== null &&
		now.getTime() - Date.parse(check.checkedAt) > RECHECK_AFTER_DAYS * DAY
	);
}

export function itemStage(item: BoardItem, now: Date): Stage {
	const checks = Object.values(item.checks);
	if (checks.some((c) => c.answer === 'no')) return 'ruled-out';
	if (item.deadline && item.deadline < now.toISOString().slice(0, 10)) return 'past';
	return checks.every((c) => c.answer === 'yes' && !needsRecheck(c, now)) ? 'ready' : 'verify';
}

/**
 * How far our own notes on a saved programme can be trusted now, or null when they still can.
 * The entry keeps the words it was saved with, so the current list has to be asked again.
 */
export function notesProblem(
	item: BoardItem,
	programmes: Opportunity[],
	now: Date
): { kind: 'old'; readOn: string } | { kind: 'gone' } | null {
	const id = /^programme:(.+)$/.exec(item.id)?.[1];
	if (!id) return null;
	const programme = programmes.find((p) => p.id === id);
	if (!programme) return { kind: 'gone' };
	return opportunityStatus(programme, now) === 'needs-review'
		? { kind: 'old', readOn: programme.reviewedAt }
		: null;
}

/** Soonest deadline first, then the ones without a date in the order they were added. */
export function byDeadline(a: BoardItem, b: BoardItem): number {
	if (a.deadline !== b.deadline) {
		if (!a.deadline) return 1;
		if (!b.deadline) return -1;
		return a.deadline < b.deadline ? -1 : 1;
	}
	return a.addedAt.localeCompare(b.addedAt);
}

const text = (value: unknown, max: number) =>
	typeof value === 'string' ? value.slice(0, max) : '';
const time = (value: unknown) =>
	typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
const id = (value: unknown) => (typeof value === 'string' && value ? value : null);

function readCheck(raw: unknown): BoardCheck {
	const c = (raw ?? {}) as Record<string, unknown>;
	const answer = c.answer === 'yes' || c.answer === 'no' ? c.answer : 'unknown';
	const checkedAt = time(c.checkedAt);
	const recordId = id(c.recordId);
	const supersedes = id(c.supersedes);
	const cleared = answer === 'unknown';
	if (!checkedAt || !recordId || (cleared && !supersedes)) return blankCheck();
	return {
		answer,
		quote: cleared ? '' : text(c.quote, 2000),
		url: isWebUrl(c.url) ? c.url : '',
		checkedAt,
		recordId,
		supersedes,
		sourceId: cleared ? null : (id(c.sourceId) ?? recordId),
		exported: c.exported === true,
		exportedAt: time(c.exportedAt),
		confirmedBy: id(c.confirmedBy)
	};
}

const readChecks = (raw: unknown) => {
	const checks = (raw ?? {}) as Record<string, unknown>;
	return Object.fromEntries(
		BOARD_CHECK_KEYS.map((k) => [k, readCheck(checks[k])])
	) as BoardItem['checks'];
};

/** Reads what is kept of removed programmes, and nothing else that an older version stored. */
export function parseWithdrawn(raw: unknown): WithdrawnItem[] {
	if (!Array.isArray(raw)) return [];
	return raw
		.filter((entry) => id(entry?.id))
		.map((entry) => ({ id: entry.id as string, checks: readChecks(entry.checks) }));
}

/** Reads saved board items, dropping any without the fields the board needs. */
export function parseBoard(raw: unknown): BoardItem[] {
	if (!Array.isArray(raw)) return [];
	const items = new Map<string, BoardItem>();
	for (const entry of raw) {
		if (!entry || typeof entry !== 'object') continue;
		const e = entry as Record<string, unknown>;
		const addedAt = time(e.addedAt);
		if (!id(e.id) || !text(e.title, 300).trim() || !isWebUrl(e.url) || !addedAt) continue;
		const hints = (e.hints ?? {}) as Record<string, unknown>;
		items.set(e.id as string, {
			id: e.id as string,
			title: text(e.title, 300),
			funder: text(e.funder, 300),
			url: e.url,
			amount: text(e.amount, 300),
			deadline: isDay(e.deadline) ? e.deadline : null,
			addedAt,
			hints: Object.fromEntries(
				BOARD_CHECK_KEYS.filter((k) => text(hints[k], 1)).map((k) => [k, text(hints[k], 1000)])
			),
			checks: readChecks(e.checks)
		});
	}
	return [...items.values()];
}
