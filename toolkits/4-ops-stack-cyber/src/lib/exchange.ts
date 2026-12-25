/**
 * Writes a pilos.exchange/0.1 file (see packages/exchange-format). The charity downloads it;
 * nothing is sent anywhere.
 *
 * The format says an exported record is never edited: a changed record gets a new id and names the
 * one it replaces. So each export remembers the id and a hash of what it wrote, and never the words.
 *
 * Known limit: a fact that has been removed is left out of the next file, with no withdrawn record.
 * The format wants a quote on those too, and we do not keep the words of something deleted.
 */
import { version } from '../../package.json';
import { questions } from './questions';
import type { ExportedRecord, State } from './state';
import { functionLabel } from './tech-library';

interface Party {
	name: string;
	org_id: null;
	post: null;
}

interface Evidence {
	source_id: string;
	locator: string;
	quote: string;
}

interface Base {
	id: string;
	state: 'proposed' | 'confirmed';
	confirmed_by: string | null;
	confirmed_at: string | null;
	visibility: 'owner';
	supersedes: string | null;
	evidence: Evidence[];
}

interface Statement extends Base {
	kind: 'statement';
	subject: string;
	attribute: string;
	value: string | number;
	unit: string | null;
	as_of: string | null;
}

interface Commitment extends Base {
	kind: 'commitment';
	debtor: Party;
	creditor: Party;
	antecedent: null;
	consequent: string;
	due_text: string | null;
	due_date: string | null;
}

export type ExchangeRecord = Statement | Commitment;

interface Source {
	id: string;
	kind: 'form_entry';
	title: string;
	url: null;
	sha256: null;
}

export interface ExchangeFile {
	format: 'pilos.exchange/0.1';
	exported_at: string;
	tool: { name: string; version: string };
	owner: Party;
	sources: Source[];
	records: ExchangeRecord[];
}

/** The parts of a record that come from the charity's data, before ids and confirmation. */
type Content = Omit<Statement, keyof Base> | Omit<Commitment, keyof Base>;

interface Draft {
	/** Stable name for "the same fact", used to find what an earlier export said. */
	slot: string;
	content: Content;
	evidence: Evidence[];
}

function party(name: string): Party {
	return { name: name.trim() || 'Not named', org_id: null, post: null };
}

/**
 * A short, plain subject such as tool:mailchimp-2f1c09ab. The end comes from the entry's id, so two
 * entries with one name stay apart, and so do names with no Latin letters.
 */
function label(prefix: string, { id, name }: { id: string; name: string }): string {
	const slug = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	return `${prefix}:${slug || 'unnamed'}-${id.slice(0, 8)}`;
}

function drafts(state: State): { sources: Source[]; drafts: Draft[] } {
	const sources: Source[] = [];
	const result: Draft[] = [];

	function source(id: string, title: string): Source {
		return { id, kind: 'form_entry', title, url: null, sha256: null };
	}

	for (const supplier of state.suppliers) {
		const before = result.length;
		for (const { key, topic } of questions) {
			const answer = supplier.answers[key];
			if (!answer) continue;
			const as_of = answer.updated || null;
			const reply = answer.reply.trim();
			// The format needs the exact words behind a record, so a verdict with no reply stays out.
			if (reply && answer.verdict) {
				result.push({
					slot: `${supplier.id}/${key}/verdict`,
					content: {
						kind: 'statement',
						subject: label('supplier', supplier),
						attribute: `control.${key.replaceAll('-', '_')}`,
						value: answer.verdict,
						unit: null,
						as_of,
					},
					evidence: [{ source_id: supplier.id, locator: `${topic}: reply`, quote: reply }],
				});
			}
			const promise = answer.promise.trim();
			if (promise) {
				result.push({
					slot: `${supplier.id}/${key}/promise`,
					content: {
						kind: 'commitment',
						debtor: party(supplier.name),
						creditor: party(state.charity),
						antecedent: null,
						consequent: promise,
						due_text: answer.promiseDue ? `by ${answer.promiseDue}` : null,
						due_date: answer.promiseDue || null,
					},
					evidence: [
						{ source_id: supplier.id, locator: `${topic}: agreed action`, quote: promise },
					],
				});
			}
		}
		if (result.length > before) sources.push(source(supplier.id, `Answers from ${supplier.name}`));
	}

	for (const tool of state.tools) {
		// Only a job the charity chose. The library's guess is ours, not theirs.
		const { job } = tool;
		const facts: [attribute: string, value: string | number | null, unit: string | null][] = [
			['tool.used_for', job && functionLabel(job), null],
			['tool.annual_cost', tool.annualCost, 'GBP'],
			['tool.seats_paid', tool.seatsPaid, 'seats'],
			['tool.seats_used', tool.seatsUsed, 'seats'],
			['tool.renewal_date', tool.renews || null, null],
			['tool.cancel_by_date', tool.cancelBy || null, null],
		];
		const known = facts.filter(([, value]) => value !== null);
		if (known.length) sources.push(source(tool.id, `Software list: ${tool.name}`));
		for (const [attribute, value, unit] of known) {
			result.push({
				slot: `${tool.id}/${attribute}`,
				content: {
					kind: 'statement',
					subject: label('tool', tool),
					attribute,
					value: value!,
					unit,
					as_of: null,
				},
				evidence: [{ source_id: tool.id, locator: attribute, quote: String(value) }],
			});
		}
	}
	return { sources, drafts: result };
}

async function hash(value: unknown): Promise<string> {
	const bytes = new TextEncoder().encode(JSON.stringify(value));
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export interface Export {
	file: ExchangeFile;
	/** Store this as `state.exported` once the file has been handed to the person. */
	exported: Record<string, ExportedRecord>;
}

/**
 * @param role The role of the person who checked the records, or '' when nobody has. New records
 * are marked confirmed only when there is one. Unchanged records stay confirmed without it.
 */
export async function buildExchange(state: State, role: string, now: Date): Promise<Export> {
	const at = now.toISOString();
	const checkedBy = role.trim() || null;
	const { sources, drafts: found } = drafts(state);
	// Start from the old list, so that a fact which goes and comes back still supersedes itself.
	const exported = { ...state.exported };
	const records: ExchangeRecord[] = [];

	for (const { slot, content, evidence } of found) {
		const old = exported[slot];
		const says = await hash({ content, evidence });
		const reusable = old?.hash === says && (old.confirmedBy || !checkedBy);
		const entry: ExportedRecord = reusable
			? old
			: {
					id: crypto.randomUUID(),
					hash: says,
					supersedes: old?.id ?? null,
					confirmedBy: checkedBy,
					confirmedAt: checkedBy && at,
				};
		exported[slot] = entry;
		records.push({
			id: entry.id,
			state: entry.confirmedBy ? 'confirmed' : 'proposed',
			confirmed_by: entry.confirmedBy,
			confirmed_at: entry.confirmedAt,
			visibility: 'owner',
			supersedes: entry.supersedes,
			evidence,
			...content,
		} as ExchangeRecord);
	}

	return {
		file: {
			format: 'pilos.exchange/0.1',
			exported_at: at,
			tool: { name: 'it-check-up', version },
			owner: party(state.charity),
			sources,
			records,
		},
		exported,
	};
}
