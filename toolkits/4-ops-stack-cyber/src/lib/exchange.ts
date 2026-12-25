/**
 * Writes a pilos.exchange/0.1 file (see packages/exchange-format). The charity downloads it;
 * nothing is sent anywhere.
 *
 * The format says an exported record is never edited: a changed record gets a new id and names the
 * one it replaces. So each export remembers the ids of what it wrote, and never the words.
 * A fact that has gone since is written as withdrawn, with nothing in it that anyone typed.
 */
import { isUnedited, newId, personalDataIn, withChecksum } from 'record-helpers';
import { version } from '../../package.json';
import { readCharityNumber } from './charity-number';
import { questions } from './questions';
import { parseState, type ExportedRecord, type State } from './state';
import { functionLabel } from './tech-library';

interface Party {
	name: string;
	org_id: string | null;
	post: null;
}

interface Evidence {
	source_id: string;
	locator: string;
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

interface Statement extends Base {
	kind: 'statement';
	subject: string;
	attribute: string;
	/** Null only on a withdrawn record. */
	value: string | number | null;
	unit: string | null;
	as_of: string | null;
}

interface Commitment extends Base {
	kind: 'commitment';
	/** Null, like the promise itself, only on a withdrawn record. */
	debtor: Party | null;
	creditor: Party | null;
	antecedent: null;
	consequent: string | null;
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

function party(name: string, org_id: string | null = null): Party {
	return { name: name.trim() || 'Not named', org_id, post: null };
}

function charityIn({ charity, charityNumber, register }: State): Party {
	return party(charity, readCharityNumber(charityNumber, register).id);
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

function controlAttribute(questionKey: string): string {
	return `control.${questionKey.replaceAll('-', '_')}`;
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
						attribute: controlAttribute(key),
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
						creditor: charityIn(state),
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

/** What a fact was about, from its slot alone. Null for a slot this version does not know. */
function withdrawnContent(slot: string): Content | null {
	const [, supplier, question, part] =
		/^([0-9a-f-]{36})\/([a-z][a-z0-9-]*)\/(verdict|promise)$/.exec(slot) ?? [];
	const [, tool, attribute] = /^([0-9a-f-]{36})\/(tool\.[a-z][a-z0-9_]*)$/.exec(slot) ?? [];
	if (part === 'promise') {
		return {
			kind: 'commitment',
			debtor: null,
			creditor: null,
			antecedent: null,
			consequent: null,
			due_text: null,
			due_date: null,
		};
	}
	// The usual subject also holds the name that the charity typed. That may be deleted or changed by
	// now, so a reader should match the records by `supersedes` and not by subject.
	const about = supplier
		? { subject: `supplier:${supplier.slice(0, 8)}`, attribute: controlAttribute(question!) }
		: tool && { subject: `tool:${tool.slice(0, 8)}`, attribute: attribute! };
	return about ? { kind: 'statement', ...about, value: null, unit: null, as_of: null } : null;
}

/** What each fact says now, by slot. Kept in memory only, to notice when one changes. */
export function factsIn(state: State): Map<string, string> {
	return new Map(
		drafts(state).drafts.map(({ slot, content, evidence }) => [
			slot,
			JSON.stringify([content, evidence]),
		]),
	);
}

/**
 * The export history after an edit, or null when it stays as it was. We note that a fact changed at
 * the moment it does, because keeping even a hash of the old words would let someone guess them.
 */
export function noteChanges(
	exported: State['exported'],
	before: Map<string, string>,
	after: Map<string, string>,
): State['exported'] | null {
	return markChanged(exported, (slot) => before.get(slot) !== after.get(slot));
}

function markChanged(
	exported: State['exported'],
	hasChanged: (slot: string) => boolean,
): State['exported'] | null {
	const changed = Object.entries(exported).filter(
		([slot, { status }]) => status === 'current' && hasChanged(slot),
	);
	if (!changed.length) return null;
	return {
		...exported,
		...Object.fromEntries(
			changed.map(([slot, record]) => [
				slot,
				{ ...record, status: 'changed' as const, confirmedBy: null, confirmedAt: null },
			]),
		),
	};
}

/** The file for "Download a backup". */
export function toBackup(state: State): string {
	return JSON.stringify(withChecksum(state), null, 2);
}

/**
 * Reads a backup. If somebody has edited the file, any fact in it may differ from what was exported
 * under its id, so every record counts as changed.
 */
export function readBackup(text: string): State {
	const saved = JSON.parse(text);
	const state = parseState(saved);
	if (isUnedited(saved)) return state;
	return { ...state, exported: markChanged(state.exported, () => true) ?? state.exported };
}

/**
 * The backup, with the export history to go on with. A backup may be older than this browser's last
 * export, and then its history names records that have been replaced since. The browser's history
 * goes on in that case, unless it belongs to another charity.
 */
export function followOn(backup: State, browser: State): State {
	// Slots start with the id of a supplier or tool, and outlive it.
	const owner = (slot: string) => slot.slice(0, slot.indexOf('/'));
	const known = new Set([
		...[...backup.suppliers, ...backup.tools].map(({ id }) => id),
		...Object.keys(backup.exported).map(owner),
	]);
	if (
		browser.exportedAt <= backup.exportedAt ||
		!Object.keys(browser.exported).some((slot) => known.has(owner(slot)))
	) {
		return backup;
	}
	const newer =
		noteChanges(browser.exported, factsIn(browser), factsIn(backup)) ?? browser.exported;
	return {
		...backup,
		exported: { ...backup.exported, ...newer },
		exportedAt: browser.exportedAt,
	};
}

function withdrawal(supersedes: string): ExportedRecord {
	return {
		id: newId(),
		status: 'withdrawn',
		supersedes,
		confirmedBy: null,
		confirmedAt: null,
	};
}

/** What stops an export, in words to show beside each field. */
export function exportProblems(
	state: State,
	role: string,
): { charity?: string; number?: string; register?: string; role?: string } {
	const { problem } = readCharityNumber(state.charityNumber, state.register);
	const inRole = personalDataIn(role);
	return {
		...(!state.charity.trim() && {
			charity: 'Enter your charity’s name, because the file has to say whose records these are.',
		}),
		...(problem && { [problem.field]: problem.text }),
		...(inRole && { role: `This looks like ${inRole}. Enter a role, such as Treasurer.` }),
	};
}

/** Places where an export would repeat what looks like somebody's details, in words to show. */
export function personalDetailsIn(state: State): string[] {
	const { sources, drafts: found } = drafts(state);
	const exported = new Set(sources.map(({ id }) => id));
	const named = [...state.suppliers, ...state.tools].filter(({ id }) => exported.has(id));
	const names = new Map(named.map(({ id, name }) => [id, name]));
	return [
		...found.flatMap(({ evidence }) =>
			evidence.map(
				({ source_id, locator, quote }) => [`${names.get(source_id)}, ${locator}`, quote] as const,
			),
		),
		...named.map(({ name }) => [`The name “${name}”`, name] as const),
	].flatMap(([where, text]) => {
		const what = personalDataIn(text);
		return what ? [`${where}. It may have ${what}.`] : [];
	});
}

export interface Export {
	file: ExchangeFile;
	/** Store this as `state.exported`, with the file's time, once the person has the file. */
	exported: Record<string, ExportedRecord>;
}

/**
 * @param role The role of the person who checked the records, or '' when nobody has. New records
 * are marked confirmed only when there is one. Unchanged records stay confirmed without it.
 */
export function buildExchange(state: State, role: string, now: Date): Export {
	const at = now.toISOString();
	const checkedBy = role.trim() || null;
	const { sources, drafts: found } = drafts(state);
	// Start from the old list, so that a fact which goes and comes back replaces its withdrawn record.
	const exported = { ...state.exported };
	const records: ExchangeRecord[] = [];

	for (const { slot, content, evidence } of found) {
		const old = exported[slot];
		const reusable = old?.status === 'current' && (old.confirmedBy || !checkedBy);
		const entry: ExportedRecord = reusable
			? old
			: {
					id: newId(),
					status: 'current',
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

	const present = new Set(found.map(({ slot }) => slot));
	for (const [slot, old] of Object.entries(exported)) {
		const content = present.has(slot) ? null : withdrawnContent(slot);
		if (!content) continue;
		// Later files repeat the same withdrawn record, for a reader who missed the first one.
		const entry = old.status === 'withdrawn' ? old : withdrawal(old.id);
		exported[slot] = entry;
		records.push({
			id: entry.id,
			state: 'withdrawn',
			confirmed_by: null,
			confirmed_at: null,
			visibility: 'owner',
			supersedes: entry.supersedes,
			evidence: [],
			...content,
		} as ExchangeRecord);
	}

	return {
		file: {
			format: 'pilos.exchange/0.1',
			exported_at: at,
			tool: { name: 'it-check-up', version },
			owner: charityIn(state),
			sources,
			records,
		},
		exported,
	};
}
