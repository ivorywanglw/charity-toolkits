/** The one-page trustee summary, worked out from everything the charity has entered. */
import { formatDate } from './dates';
import { listOf, money, plural } from './format';
import { firstQuestions, question, questions, type Question } from './questions';
import {
	countProducts,
	findDeadlines,
	findOddities,
	findOverlaps,
	findSpareSeats,
	findSupportEnds,
	totalSpend,
	type Deadline,
	type Overlap,
	type SpareSeats,
	type Spend,
	type SupportEnd,
} from './software';
import { isStarted, type Answer, type State, type Supplier } from './state';
import { functionLabel } from './tech-library';

export interface Checked {
	question: Question;
	answer: Answer;
}

export interface SupplierSummary {
	supplier: Supplier;
	concerns: Checked[];
	unsure: Checked[];
	good: Checked[];
	/** First questions with no reply and no verdict yet. */
	toAsk: Question[];
}

/** A concern, with what the supplier said and what happens next, for the top of the page. */
export interface Concern {
	supplier: string;
	question: string;
	reply: string;
	next: string;
}

export interface Summary {
	suppliers: SupplierSummary[];
	spend: Spend;
	overlaps: Overlap[];
	spareSeats: SpareSeats[];
	deadlines: Deadline[];
	concerns: Concern[];
	/** Everything else to chase or decide. Anything overdue comes first. */
	actions: string[];
}

/** Answers in the order of the question list, leaving out any key this version does not know. */
function checked(supplier: Supplier): Checked[] {
	return questions.flatMap((q) => {
		const answer = supplier.answers[q.key];
		return isStarted(answer) ? [{ question: q, answer }] : [];
	});
}

export function summariseSupplier(supplier: Supplier): SupplierSummary {
	const all = checked(supplier);
	return {
		supplier,
		concerns: all.filter(({ answer }) => answer.verdict === 'concern'),
		// A reply nobody has judged yet still needs a decision, so it counts as not sure.
		unsure: all.filter(({ answer }) => answer.verdict === 'unsure' || answer.verdict === null),
		good: all.filter(({ answer }) => answer.verdict === 'good'),
		toAsk: firstQuestions.filter((q) => !isStarted(supplier.answers[q.key])),
	};
}

export function names(tools: { name: string }[]): string {
	return listOf([...new Set(tools.map((tool) => tool.name))]);
}

export function describeOverlap({ job, bought, included }: Overlap): string {
	const label = functionLabel(job).toLowerCase();
	if (countProducts(bought) > 1) {
		const all = bought.length === 2 ? 'both' : 'them all';
		return `${names(bought)} may do the same job: ${label}. Do you need ${all}?`;
	}
	return `${names(included)} usually ${included.length === 1 ? 'includes' : 'include'} ${label}. Do you still need ${names(bought)} as well?`;
}

export function describeDeadline({ tool, kind, date, days }: Deadline): string {
	if (days < 0) {
		const what = kind === 'cancel' ? 'last date to cancel' : 'renewal date';
		return `${tool.name}: the ${what} you entered, ${formatDate(date)}, has passed.`;
	}
	return kind === 'cancel'
		? `${tool.name}: last day to cancel is ${formatDate(date)}.`
		: `${tool.name} renews on ${formatDate(date)}.`;
}

export function describeSupportEnd({ tool, product, ended, paid }: SupportEnd): string {
	const start = `${tool.name}: free security updates for ${product.name}`;
	const date = formatDate(product.supportEnds);
	const paidDate = product.paidUpdatesUntil && formatDate(product.paidUpdatesUntil);
	if (!ended) {
		const longer = paid === 'available' ? ` Paid updates run until ${paidDate}.` : '';
		return `${start} stop on ${date}. Plan its replacement.${longer}`;
	}
	if (paid === 'available') {
		return `${start} stopped on ${date}. Replace it, or ask your IT supplier whether you have the paid updates, which run until ${paidDate}.`;
	}
	const both = paid === 'ended' ? `, and paid ones stopped on ${paidDate}` : '';
	return `${start} stopped on ${date}${both}. Replace it, or keep it off the internet.`;
}

function describePromise(answer: Answer, today: string): string {
	const promise = answer.promise.trim();
	if (!promise) return 'No fix agreed yet.';
	if (!answer.promiseDue) return `Agreed, with no date yet: ${promise}`;
	const due = formatDate(answer.promiseDue);
	return isOverdue(answer, today)
		? `This was due on ${due}. Check it was done: ${promise}`
		: `Agreed by ${due}: ${promise}`;
}

function isOverdue(answer: Answer, today: string): boolean {
	return answer.promiseDue !== '' && answer.promiseDue < today;
}

export function buildSummary(state: State, today: string): Summary {
	const suppliers = state.suppliers.map(summariseSupplier);
	const overlaps = findOverlaps(state.tools);
	const spareSeats = findSpareSeats(state.tools);
	const deadlines = findDeadlines(state.tools, today);
	const concerns: Concern[] = [];
	const overdue: string[] = [];
	const other: string[] = [];

	for (const { supplier, concerns: found, unsure, good, toAsk } of suppliers) {
		for (const { question: q, answer } of found) {
			concerns.push({
				supplier: supplier.name,
				question: q.text,
				reply: answer.reply.trim(),
				next: describePromise(answer, today),
			});
		}
		for (const { question: q, answer } of unsure) {
			if (answer.promise.trim()) {
				(isOverdue(answer, today) ? overdue : other).push(
					`${supplier.name}. ${describePromise(answer, today)}`,
				);
			} else if (answer.verdict) {
				other.push(`Ask ${supplier.name} for a clearer answer: ${q.text}`);
			} else {
				other.push(`Decide whether ${supplier.name}’s reply is good enough: ${q.text}`);
			}
		}
		if (toAsk.length) {
			other.push(
				`${supplier.name} still has ${toAsk.length} of the ${firstQuestions.length} first questions to answer.`,
			);
		}
		const unwritten = good.filter(({ answer }) => !answer.reply.trim()).length;
		if (unwritten) {
			other.push(
				`${supplier.name}: ${plural(unwritten, 'answer')} marked good with no reply recorded. Write down what they said, so you can show it.`,
			);
		}
	}
	for (const deadline of deadlines) {
		(deadline.days < 0 ? overdue : other).push(describeDeadline(deadline));
	}
	for (const end of findSupportEnds(state.tools, today)) {
		(end.ended ? overdue : other).push(describeSupportEnd(end));
	}
	for (const tool of state.tools) {
		other.push(...findOddities(tool).map((odd) => `${tool.name}: ${odd}`));
	}
	other.push(...overlaps.map(describeOverlap));
	for (const { tool, spare, yearlyCost } of spareSeats) {
		const cost = yearlyCost ? `, about ${money(yearlyCost)} a year` : '';
		other.push(
			`${tool.name} has ${plural(spare, 'seat')} nobody uses${cost}. Can you drop ${spare === 1 ? 'it' : 'them'}?`,
		);
	}

	return {
		suppliers,
		spend: totalSpend(state.tools),
		overlaps,
		spareSeats,
		deadlines,
		concerns,
		actions: [...overdue, ...other],
	};
}

/** An email the charity can send from its own mailbox. */
export function questionsEmail(supplierName: string, charity: string, keys: string[]): string {
	const list = keys
		.map((key) => question(key))
		.filter((q) => q !== undefined)
		.map((q, index) => `${index + 1}. ${q.text}`);
	return [
		`Hello ${supplierName},`,
		'',
		'We are checking how our IT is looked after. Please could you answer these questions in plain English? If something is not in place yet, tell us what you will do and by when.',
		'',
		...list,
		'',
		'Thank you,',
		charity || '[Your charity]',
	].join('\n');
}
