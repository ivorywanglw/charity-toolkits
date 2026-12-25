/**
 * What the charity has typed in, and the checks that run whenever it is read back.
 * Saved data can come from an older version of the site or a hand-edited backup file, so nothing
 * is trusted until `parseState` has rebuilt it field by field.
 */
import type { CharityRegister } from 'identifiers';
import { newId, personalDataIn } from 'record-helpers';
import { registers } from './charity-number';
import { isIsoDate } from './dates';
import { isFunctionId, type FunctionId } from './tech-library';

export type Verdict = 'good' | 'unsure' | 'concern';

export interface Answer {
	/** What the supplier said, in their words. */
	reply: string;
	verdict: Verdict | null;
	/** Something the supplier has agreed to do about it. */
	promise: string;
	/** ISO date the promise is due, or '' when none was given. */
	promiseDue: string;
	/** ISO date this answer was last changed. */
	updated: string;
}

export interface Supplier {
	id: string;
	name: string;
	/** What they do for the charity, such as "Email and laptops". */
	services: string;
	answers: Record<string, Answer>;
}

export interface Tool {
	id: string;
	name: string;
	/** The main job the charity uses it for. */
	job: FunctionId | null;
	/** Pounds a year. Null means not known, which is different from free. */
	annualCost: number | null;
	seatsPaid: number | null;
	seatsUsed: number | null;
	/** ISO date, or '' when not known. */
	renews: string;
	/** Last day to cancel before it renews. ISO date, or '' when not known. */
	cancelBy: string;
}

export interface State {
	version: 1;
	charity: string;
	/** The charity's register number as typed, or ''. See charity-number.ts. */
	charityNumber: string;
	/** Where the number comes from, for a number that does not say. */
	register: CharityRegister | '';
	suppliers: Supplier[];
	tools: Tool[];
	/** What earlier exports wrote, by fact. See exchange.ts. */
	exported: Record<string, ExportedRecord>;
	/** When the last export was made, or ''. It shows which of two histories is the newer one. */
	exportedAt: string;
}

/** Enough to recognise a record again, without keeping a second copy of anyone's words. */
export interface ExportedRecord {
	id: string;
	/**
	 * current: the charity's data still says the same. changed: it has been edited or deleted since,
	 * and the next export will say so. withdrawn: an export has said that the fact no longer holds.
	 * If a new version of the app writes a fact differently, such as a new label for a job, it must
	 * read "current" as "changed", or that record would keep its id with new content.
	 */
	status: (typeof statuses)[number];
	supersedes: string | null;
	confirmedBy: string | null;
	confirmedAt: string | null;
}

const statuses = ['current', 'changed', 'withdrawn'] as const;

export const LIMITS = { suppliers: 50, tools: 500, text: 5000, name: 200, amount: 999_999_999 };

export function emptyState(): State {
	return {
		version: 1,
		charity: '',
		charityNumber: '',
		register: '',
		suppliers: [],
		tools: [],
		exported: {},
		exportedAt: '',
	};
}

/** True when there is nothing at all to back up or delete. */
export function isEmpty(state: State): boolean {
	return JSON.stringify(state) === JSON.stringify(emptyState());
}

/**
 * Takes a supplier or tool off the list. The ids of what earlier exports said about it stay, so that
 * the next one can withdraw them.
 */
export function forget(state: State, id: string): void {
	state.suppliers = state.suppliers.filter((supplier) => supplier.id !== id);
	state.tools = state.tools.filter((tool) => tool.id !== id);
}

export function emptyAnswer(): Answer {
	return { reply: '', verdict: null, promise: '', promiseDue: '', updated: '' };
}

/** An answer the charity has started: it has a reply, a verdict or a promise. */
export function isStarted(answer: Answer | undefined): answer is Answer {
	return !!answer && !!(answer.reply.trim() || answer.verdict || answer.promise.trim());
}

export class StateError extends Error {}

type Fields = Record<string, unknown>;

function fields(value: unknown, what: string): Fields {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new StateError(`${what} is not in the expected form.`);
	}
	return value as Fields;
}

function list(value: unknown, what: string, max: number): unknown[] {
	if (!Array.isArray(value)) throw new StateError(`${what} is not a list.`);
	if (value.length > max) throw new StateError(`${what} has more than ${max} entries.`);
	return value;
}

function text(value: unknown, max: number = LIMITS.text): string {
	return typeof value === 'string' ? value.slice(0, max) : '';
}

function amount(value: unknown): number | null {
	return typeof value === 'number' && value >= 0 && value <= LIMITS.amount ? value : null;
}

function count(value: unknown): number | null {
	const n = amount(value);
	return n !== null && Number.isInteger(n) ? n : null;
}

function date(value: unknown): string {
	return typeof value === 'string' && isIsoDate(value) ? value : '';
}

/** Only the form that toISOString writes, so that two of them compare as text. */
function time(value: unknown): string {
	return typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value)
		? value
		: '';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
	return typeof value === 'string' && UUID.test(value);
}

function id(value: unknown, seen: Set<string>): string {
	const usable = isUuid(value) && !seen.has(value);
	const result = usable ? value : newId();
	seen.add(result);
	return result;
}

function parseAnswer(value: unknown): Answer {
	const raw = fields(value, 'An answer');
	const verdict = raw.verdict;
	return {
		reply: text(raw.reply),
		verdict: verdict === 'good' || verdict === 'unsure' || verdict === 'concern' ? verdict : null,
		promise: text(raw.promise),
		promiseDue: date(raw.promiseDue),
		updated: date(raw.updated),
	};
}

/** Rebuilds a State from untrusted data. Throws StateError when it is not one of our files. */
export function parseState(value: unknown): State {
	const raw = fields(value, 'This file');
	if (raw.version !== 1) {
		throw new StateError('This does not look like a backup from the IT check-up.');
	}
	const seen = new Set<string>();
	return {
		version: 1,
		charity: text(raw.charity, LIMITS.name),
		charityNumber: text(raw.charityNumber, LIMITS.name),
		register: registers.find(({ id }) => id === raw.register)?.id ?? '',
		suppliers: list(raw.suppliers, 'The supplier list', LIMITS.suppliers).map((entry) => {
			const supplier = fields(entry, 'A supplier');
			return {
				id: id(supplier.id, seen),
				name: text(supplier.name, LIMITS.name),
				services: text(supplier.services, LIMITS.name),
				answers: Object.fromEntries(
					Object.entries(fields(supplier.answers ?? {}, 'A set of answers')).map(
						([key, answer]) => [key, parseAnswer(answer)],
					),
				),
			};
		}),
		tools: list(raw.tools, 'The software list', LIMITS.tools).map((entry) => {
			const tool = fields(entry, 'A tool');
			return {
				id: id(tool.id, seen),
				name: text(tool.name, LIMITS.name),
				job: isFunctionId(tool.job) ? tool.job : null,
				annualCost: amount(tool.annualCost),
				seatsPaid: count(tool.seatsPaid),
				seatsUsed: count(tool.seatsUsed),
				renews: date(tool.renews),
				cancelBy: date(tool.cancelBy),
			};
		}),
		exported: Object.fromEntries(
			Object.entries(fields(raw.exported ?? {}, 'The export history')).flatMap(([slot, value]) => {
				const record = fields(value, 'An exported record');
				if (!isUuid(record.id)) return [];
				const known = statuses.find((status) => status === record.status) ?? 'changed';
				const role = text(record.confirmedBy, LIMITS.name).trim();
				// The form refuses a role that names a person, and so do we. The record then says something
				// else than before, so it needs a new id.
				const status = known === 'current' && personalDataIn(role) ? 'changed' : known;
				const at = text(record.confirmedAt, 30);
				const by = status === 'current' && !Number.isNaN(Date.parse(at)) ? role : '';
				return [
					[
						slot,
						{
							id: record.id,
							status,
							supersedes: isUuid(record.supersedes) ? record.supersedes : null,
							confirmedBy: by || null,
							confirmedAt: by ? at : null,
						},
					],
				];
			}),
		),
		exportedAt: time(raw.exportedAt),
	};
}
