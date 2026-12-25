/**
 * What the charity has typed in, and the checks that run whenever it is read back.
 * Saved data can come from an older version of the site or a hand-edited backup file, so nothing
 * is trusted until `parseState` has rebuilt it field by field.
 */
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
	suppliers: Supplier[];
	tools: Tool[];
	/** Records already written to an exchange file, so a later export can supersede them. */
	exported: Record<string, { id: string }>;
}

export const LIMITS = { suppliers: 50, tools: 500, text: 5000, name: 200 };

export function emptyState(): State {
	return { version: 1, charity: '', suppliers: [], tools: [], exported: {} };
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
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

function count(value: unknown): number | null {
	const n = amount(value);
	return n !== null && Number.isInteger(n) ? n : null;
}

function date(value: unknown): string {
	return typeof value === 'string' && isIsoDate(value) ? value : '';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function id(value: unknown, seen: Set<string>): string {
	const usable = typeof value === 'string' && UUID.test(value) && !seen.has(value);
	const result = usable ? value : crypto.randomUUID();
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
				return typeof record.id === 'string' && UUID.test(record.id)
					? [[slot, { ...record, id: record.id }]]
					: [];
			}),
		),
	};
}
