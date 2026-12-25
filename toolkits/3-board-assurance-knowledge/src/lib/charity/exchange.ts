/**
 * Builds a pilos.exchange/0.1 file (packages/exchange-format) from the charity's records.
 * Nothing is sent anywhere: the charity downloads the file.
 */
import { parseOrgId } from 'identifiers';
import { formatMonth, lastDayOf } from '../reviews/dates.js';
import { reviewBy } from '../reviews/status.js';
import type { ExportLog, ExportLogEntry } from './exchange-log.js';
import type { CharityData, Item } from './types.js';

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
	value: string;
	unit: null;
	as_of: string | null;
}

interface Commitment {
	kind: 'commitment';
	debtor: Party;
	creditor: Party;
	antecedent: null;
	consequent: string;
	due_text: string;
	due_date: string;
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

/** An exported record needs an owner, so the charity has to say its name first. */
export function canExport(data: CharityData): boolean {
	return data.profile.name.trim() !== '' && data.items.length > 0;
}

type Draft = { key: string; content: Content; evidence: Omit<Evidence, 'source_id'>[] };

function draftsFor(item: Item, party: (post: string | null) => Party): Draft[] {
	const subject = `document:${item.id}`;
	const title = { locator: 'Title', quote: item.title };
	const drafts: Draft[] = [];

	if (item.kind !== 'resource') {
		drafts.push({
			key: `${item.id}/rule_basis`,
			content: {
				kind: 'statement',
				subject,
				attribute: 'governance.rule_basis',
				value: RULE_BASIS[item.kind],
				unit: null,
				as_of: item.lastReviewedOn
			},
			evidence: [title, ...(item.says ? [{ locator: 'What it says', quote: item.says }] : [])]
		});
	}

	const due = reviewBy(item);
	if (due !== null) {
		drafts.push({
			key: `${item.id}/review_due`,
			content: {
				kind: 'statement',
				subject,
				attribute: 'governance.review_due',
				value: due,
				unit: null,
				as_of: item.lastReviewedOn
			},
			evidence: [
				title,
				{ locator: 'Last reviewed', quote: String(item.lastReviewedOn) },
				{ locator: 'Review every (months)', quote: String(item.reviewEveryMonths) }
			]
		});
	}

	if (item.plannedMonth !== null) {
		drafts.push({
			// One commitment for each round of review, so next year's does not replace this year's.
			key: `${item.id}/planned_review/${item.history.length}`,
			content: {
				kind: 'commitment',
				debtor: party(item.ownerRole || null),
				creditor: party('Board of trustees'),
				antecedent: null,
				consequent: `Review “${item.title}”.`,
				due_text: `By the end of ${formatMonth(item.plannedMonth)}`,
				due_date: lastDayOf(item.plannedMonth)
			},
			evidence: [title, { locator: 'Planned month', quote: item.plannedMonth }]
		});
	}
	return drafts;
}

/** What makes two versions of a record the same. The id, the link back and the time do not count. */
function fingerprint(record: ExchangeRecord): string {
	const { id: _id, supersedes: _supersedes, confirmed_at: _at, ...rest } = record;
	return JSON.stringify(Object.entries(rest).sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * An exported record is never edited. If it has changed since the last export, the new one
 * points back to it. If it has gone, it is marked withdrawn, or completed when the planned
 * review was carried out.
 */
export function buildExchange(
	data: CharityData,
	log: ExportLog,
	{ now, version, confirmedBy, newId = () => crypto.randomUUID() }: ExportOptions
): { file: ExchangeFile; log: ExportLog } {
	const { profile, items } = data;
	const orgId = profile.registered === false ? null : parseOrgId(`GB-CHC-${profile.number}`).id;
	const party = (post: string | null): Party => ({
		name: profile.name.trim(),
		org_id: orgId,
		post
	});
	const sourceId = log.sourceId ?? newId();
	const timestamp = now.toISOString();
	const previous = new Map(log.entries.map((entry) => [entry.key, entry]));
	const entries: ExportLogEntry[] = [];

	const add = (draft: Draft, item: Item) => {
		const before = previous.get(draft.key);
		previous.delete(draft.key);
		const record: ExchangeRecord = {
			id: newId(),
			...draft.content,
			state: confirmedBy ? 'confirmed' : 'proposed',
			confirmed_by: confirmedBy,
			confirmed_at: confirmedBy ? timestamp : null,
			visibility: 'owner',
			supersedes: before?.record.id ?? null,
			evidence: draft.evidence.map((part) => ({ source_id: sourceId, ...part }))
		};
		const unchanged = before && fingerprint(before.record) === fingerprint(record);
		entries.push({
			key: draft.key,
			itemId: item.id,
			record: unchanged ? before.record : record,
			reviewCount: item.history.length
		});
	};

	for (const item of items) {
		for (const draft of draftsFor(item, party)) add(draft, item);
	}

	const byId = new Map(items.map((item) => [item.id, item]));
	for (const [key, entry] of previous) {
		const { record } = entry;
		if (record.kind === 'chain_event' || record.state === 'withdrawn') {
			entries.push(entry);
			continue;
		}
		const item = byId.get(entry.itemId);
		const review = item?.history.at(-1);
		if (record.kind === 'commitment' && item && review && item.history.length > entry.reviewCount) {
			entries.push(entry);
			add(
				{
					key: `${key}/done`,
					content: {
						kind: 'chain_event',
						event: 'claims_completion',
						event_date: review.on,
						commitment_id: record.id,
						summary: `“${item.title}” was reviewed.`
					},
					evidence: [{ locator: 'Reviewed on', quote: review.on }]
				},
				item
			);
		} else {
			const withdrawn: ExchangeRecord = {
				...record,
				id: newId(),
				state: 'withdrawn',
				supersedes: record.id
			};
			entries.push({ ...entry, record: withdrawn });
		}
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
			records: entries.map((entry) => entry.record)
		},
		log: { sourceId, entries }
	};
}
