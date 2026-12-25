/**
 * Builds a pilos.exchange/0.1 file (packages/exchange-format) from the charity's records.
 * Nothing is sent anywhere: the charity downloads the file.
 */
import { newId as randomId } from 'record-helpers';
import { formatMonth, lastDayOf } from '../reviews/dates.js';
import { reviewBy } from '../reviews/status.js';
import type { ExportLog, ExportLogEntry, Outline } from './exchange-log.js';
import { readNumber } from './number.js';
import { readUnedited, type SavedCharity } from './parse.js';
import type { CharityData, Item, Profile } from './types.js';

export const EXCHANGE_FORMAT = 'pilos.exchange/0.1';

interface Party {
	name: string;
	org_id: string | null;
	post: string | null;
}

interface Evidence {
	source_id: string;
	locator: string | null;
	quote: string;
}

interface Base {
	id: string;
	state: 'proposed' | 'confirmed' | 'withdrawn';
	confirmed_by: string | null;
	confirmed_at: string | null;
	visibility: 'owner';
	supersedes: string | null;
	evidence: Evidence[];
}

interface Statement {
	kind: 'statement';
	subject: string;
	attribute: string;
	/** Null once withdrawn. */
	value: string | null;
	unit: null;
	as_of: string | null;
}

interface Commitment {
	kind: 'commitment';
	debtor: Party | null;
	creditor: Party | null;
	antecedent: null;
	consequent: string | null;
	due_text: string | null;
	due_date: string | null;
}

interface ChainEvent {
	kind: 'chain_event';
	event: 'claims_completion';
	event_date: string;
	commitment_id: string;
	summary: string;
}

type Content = Statement | Commitment | ChainEvent;
export type ExchangeRecord = Base & Content;

export interface ExchangeFile {
	format: typeof EXCHANGE_FORMAT;
	exported_at: string;
	tool: { name: string; version: string };
	owner: Party;
	sources: {
		id: string;
		kind: 'form_entry';
		title: string;
		url: null;
		sha256: null;
	}[];
	records: ExchangeRecord[];
}

export interface ExportOptions {
	now: Date;
	version: string;
	/** The role of the person who says that the records are right, or null for a draft. */
	confirmedBy: string | null;
	newId?: () => string;
}

const RULE_BASIS = {
	'governing-document': 'governing_document',
	policy: 'board_policy',
	decision: 'board_decision'
} as const;

/**
 * An exported record needs an owner, so the charity has to say its name first. A charity that has
 * removed its last document still has withdrawals to send.
 */
export function canExport({ profile, items, exportLog }: SavedCharity): boolean {
	return profile.name.trim() !== '' && (items.length > 0 || exportLog.entries.length > 0);
}

interface Draft {
	key: string;
	content: Content;
	evidence: Omit<Evidence, 'source_id'>[];
	outline: Outline;
}

const subjectOf = (itemId: string) => `document:${itemId}`;

function statement(
	itemId: string,
	attribute: string,
	value: string | null,
	as_of: string | null
): Pick<Draft, 'content' | 'outline'> {
	return {
		content: { kind: 'statement', subject: subjectOf(itemId), attribute, value, unit: null, as_of },
		outline: { kind: 'statement', attribute }
	};
}

/**
 * If you change what a record says for the same data, change its key too. Otherwise a charity that
 * exported the old wording would send the new one under the same id.
 */
function draftsFor(item: Item, party: (post: string | null) => Party): Draft[] {
	const title = { locator: 'Title', quote: item.title };
	const drafts: Draft[] = [];

	if (item.kind !== 'resource') {
		drafts.push({
			key: `${item.id}/rule_basis`,
			...statement(item.id, 'governance.rule_basis', RULE_BASIS[item.kind], item.lastReviewedOn),
			evidence: [title, ...(item.says ? [{ locator: 'What it says', quote: item.says }] : [])]
		});
	}

	const due = reviewBy(item);
	if (due !== null) {
		drafts.push({
			key: `${item.id}/review_due`,
			...statement(item.id, 'governance.review_due', due, item.lastReviewedOn),
			evidence: [
				title,
				{ locator: 'Last reviewed', quote: String(item.lastReviewedOn) },
				{ locator: 'Review every (months)', quote: String(item.reviewEveryMonths) }
			]
		});
	}

	if (item.plannedMonth !== null) {
		const round = item.history.length;
		drafts.push({
			// One commitment for each round of review, so next year's does not replace this year's.
			key: `${item.id}/planned_review/${round}`,
			content: {
				kind: 'commitment',
				debtor: party(item.ownerRole || null),
				creditor: party('Board of trustees'),
				antecedent: null,
				consequent: `Review “${item.title}”.`,
				due_text: `By the end of ${formatMonth(item.plannedMonth)}`,
				due_date: lastDayOf(item.plannedMonth)
			},
			evidence: [title, { locator: 'Planned month', quote: item.plannedMonth }],
			outline: { kind: 'commitment', round }
		});
	}
	return drafts;
}

/** It names no document, because it outlives the document's removal. */
function completion(key: string, commitment_id: string, event_date: string): Draft {
	return {
		key,
		content: {
			kind: 'chain_event',
			event: 'claims_completion',
			event_date,
			commitment_id,
			summary: 'The planned review was carried out.'
		},
		evidence: [{ locator: 'Reviewed on', quote: event_date }],
		outline: { kind: 'chain_event', event_date, commitment_id }
	};
}

/** Says which record has gone and repeats nothing that it held. */
function withdrawnContent(itemId: string, outline: Exclude<Outline, { kind: 'chain_event' }>) {
	if (outline.kind === 'statement') return statement(itemId, outline.attribute, null, null).content;
	return {
		kind: 'commitment',
		debtor: null,
		creditor: null,
		antecedent: null,
		consequent: null,
		due_text: null,
		due_date: null
	} satisfies Commitment;
}

const partyOf =
	({ name, number, registered }: Profile) =>
	(post: string | null): Party => ({
		name: name.trim(),
		org_id: registered === false ? null : readNumber(number).id,
		post
	});

/** What each record would say now, by key. Keep it in memory only, to notice when one changes. */
export function factsIn({ profile, items }: CharityData): Map<string, string> {
	const drafts = items.flatMap((item) => draftsFor(item, partyOf(profile)));
	return new Map(
		drafts.map(({ key, content, evidence }) => [key, JSON.stringify([content, evidence])])
	);
}

/** Marks the exported records that an edit has changed or removed. */
export function noteChanges(
	log: ExportLog,
	before: Map<string, string>,
	after: Map<string, string>
): ExportLog {
	return {
		...log,
		entries: log.entries.map((entry) =>
			before.get(entry.key) === after.get(entry.key) ? entry : { ...entry, changed: true }
		)
	};
}

/**
 * Marks the exported records that may say something else now that a copy has been read: those that
 * reading it changed, or all of them if somebody has edited the copy.
 */
export function noteRepairs(copy: string, { exportLog, ...data }: SavedCharity): ExportLog {
	const saved = readUnedited(copy);
	if (saved) return noteChanges(exportLog, factsIn(saved), factsIn(data));
	return { ...exportLog, entries: exportLog.entries.map((entry) => ({ ...entry, changed: true })) };
}

/**
 * The log to go on with after a restore. A copy may be older than this browser's last export, and
 * then its log names records that have been replaced since. The browser's log goes on in that case,
 * unless it belongs to another charity.
 */
export function followOn(copy: SavedCharity, browser: SavedCharity): ExportLog {
	const [older, newer] = [copy.exportLog, browser.exportLog];
	const documents = new Set([
		...copy.items.map((item) => item.id),
		...older.entries.map((entry) => entry.itemId)
	]);
	if (
		(newer.exportedAt ?? '') <= (older.exportedAt ?? '') ||
		!newer.entries.some((entry) => documents.has(entry.itemId))
	)
		return older;

	const log = noteChanges(newer, factsIn(browser), factsIn(copy));
	const known = new Map(log.entries.map((entry) => [entry.key, entry]));
	const missing = older.entries.flatMap((entry) => {
		if (known.has(entry.key)) return [];
		// The browser forgets a planned review once it is done, except for the version that was done.
		const done = known.get(`${entry.key}/done`)?.outline;
		const id = done?.kind === 'chain_event' ? done.commitment_id : entry.id;
		// A record also names its source, which differs if two browsers each exported on their own.
		const changed = entry.changed || id !== entry.id || older.sourceId !== newer.sourceId;
		return [{ ...entry, id, changed }];
	});
	return { ...log, entries: [...log.entries, ...missing] };
}

/**
 * An exported record is never edited. If it has changed since the last export, the new one points
 * back to it. If it has gone, an empty withdrawn one does. A planned review that was
 * carried out is followed by a completion instead, and is not sent again.
 */
export function buildExchange(
	data: CharityData,
	log: ExportLog,
	{ now, version, confirmedBy, newId = randomId }: ExportOptions
): { file: ExchangeFile; log: ExportLog } {
	const { profile, items } = data;
	const party = partyOf(profile);
	const sourceId = log.sourceId ?? newId();
	const timestamp = now.toISOString();
	const earlier = new Map(log.entries.map((entry) => [entry.key, entry]));
	const current = new Set<string>();
	const entries: ExportLogEntry[] = [];
	const records: ExchangeRecord[] = [];

	const write = (entry: ExportLogEntry, content: Content, evidence: Draft['evidence']) => {
		entries.push(entry);
		records.push({
			id: entry.id,
			...content,
			state: entry.state,
			confirmed_by: entry.confirmedBy,
			confirmed_at: entry.confirmedAt,
			visibility: 'owner',
			supersedes: entry.supersedes,
			evidence: evidence.map((part) => ({ source_id: sourceId, ...part }))
		});
	};

	const add = ({ key, content, evidence, outline }: Draft, itemId: string) => {
		current.add(key);
		const before = earlier.get(key);
		// A later export without a role does not undo what somebody confirmed.
		const unchanged =
			before &&
			!before.changed &&
			// A review can be undone by restoring an older copy, and then be done on another day.
			JSON.stringify(before.outline) === JSON.stringify(outline) &&
			before.state !== 'withdrawn' &&
			(before.state === 'confirmed' || confirmedBy === null);
		const entry: ExportLogEntry = unchanged
			? before
			: {
					key,
					itemId,
					id: newId(),
					supersedes: before?.id ?? null,
					state: confirmedBy ? 'confirmed' : 'proposed',
					confirmedBy,
					confirmedAt: confirmedBy ? timestamp : null,
					changed: false,
					outline
				};
		write(entry, content, evidence);
	};

	for (const item of items) {
		for (const draft of draftsFor(item, party)) add(draft, item.id);
	}

	const byId = new Map(items.map((item) => [item.id, item]));
	// Claims come last, because a planned review that is done by now may replace its earlier claim.
	const isClaim = ({ outline }: ExportLogEntry) => Number(outline.kind === 'chain_event');
	for (const entry of [...earlier.values()].sort((a, b) => isClaim(a) - isClaim(b))) {
		const { key, itemId, outline } = entry;
		if (current.has(key)) continue;
		if (outline.kind === 'chain_event') {
			add(completion(key, outline.commitment_id, outline.event_date), itemId);
			continue;
		}
		if (outline.kind === 'commitment' && entry.state !== 'withdrawn') {
			const review = byId.get(itemId)?.history[outline.round];
			if (review) {
				add(completion(`${key}/done`, entry.id, review.on), itemId);
				continue;
			}
		}
		const withdrawn: ExportLogEntry =
			entry.state === 'withdrawn'
				? entry
				: {
						...entry,
						id: newId(),
						supersedes: entry.id,
						state: 'withdrawn',
						confirmedBy: null,
						confirmedAt: null,
						changed: false
					};
		write(withdrawn, withdrawnContent(itemId, outline), []);
	}

	return {
		file: {
			format: EXCHANGE_FORMAT,
			exported_at: timestamp,
			tool: { name: 'board-assurance-knowledge', version },
			owner: party(null),
			sources: [
				{
					id: sourceId,
					kind: 'form_entry',
					title: 'Document register in the board toolkit',
					url: null,
					sha256: null
				}
			],
			records
		},
		log: { sourceId, exportedAt: timestamp, entries }
	};
}
