/** What a list of software can tell a charity: overlaps, spare seats, renewals and charity prices. */
import { daysBetween, formatDate } from './dates';
import type { Tool } from './state';
import {
	findSupport,
	findTool,
	type CharityOffer,
	type FunctionId,
	type SupportDate,
} from './tech-library';

export const RENEWAL_WINDOW_DAYS = 90;
/** Replacing software takes longer than cancelling it, so this warns earlier. */
export const SUPPORT_WINDOW_DAYS = 365;

export interface Overlap {
	job: FunctionId;
	/** Tools bought mainly for this job. */
	bought: Tool[];
	/** Other tools on the list that usually include it. */
	included: Tool[];
}

/** The job a tool is used for: the charity's own choice first, then the library's. */
export function jobOf(tool: Tool): FunctionId | null {
	return tool.job ?? findTool(tool.name)?.job ?? null;
}

/** Jobs a tool usually covers besides its main one. */
export function alsoCovers(tool: Tool): FunctionId[] {
	const known = findTool(tool.name);
	if (!known) return [];
	const main = jobOf(tool);
	// If the charity uses it for something unusual, its normal main job is still covered.
	return [known.job, ...known.alsoIncludes].filter((job) => job !== main);
}

/** Two plans of one product, such as Microsoft 365 Basic and Premium, count as one. */
export function countProducts(tools: Tool[]): number {
	return new Set(tools.map(({ name }) => findTool(name)?.id ?? name.trim().toLowerCase())).size;
}

/**
 * Jobs covered more than once: either two tools bought for the same job, or one bought for a job
 * another tool already includes. These are questions to ask, not proof of waste.
 */
export function findOverlaps(tools: Tool[]): Overlap[] {
	const jobs = new Set(tools.map(jobOf).filter((job) => job !== null && job !== 'other'));
	const overlaps: Overlap[] = [];
	for (const job of jobs as Set<FunctionId>) {
		const bought = tools.filter((tool) => jobOf(tool) === job);
		const included = tools.filter((tool) => jobOf(tool) !== job && alsoCovers(tool).includes(job));
		if (countProducts([...bought, ...included]) > 1) overlaps.push({ job, bought, included });
	}
	// Two tools bought for one job is the stronger signal, so it comes first.
	return overlaps.sort((a, b) => b.bought.length - a.bought.length);
}

export interface SpareSeats {
	tool: Tool;
	spare: number;
	/** What the spare seats cost a year, if every seat costs the same. Null when cost is unknown. */
	yearlyCost: number | null;
}

export function findSpareSeats(tools: Tool[]): SpareSeats[] {
	return tools.flatMap((tool) => {
		const { seatsPaid, seatsUsed, annualCost } = tool;
		if (seatsPaid === null || seatsUsed === null || seatsUsed >= seatsPaid) return [];
		const spare = seatsPaid - seatsUsed;
		return [
			{ tool, spare, yearlyCost: annualCost && Math.round((annualCost / seatsPaid) * spare) },
		];
	});
}

export interface Deadline {
	tool: Tool;
	/** cancel: the last day to cancel. renew: the renewal itself. */
	kind: 'cancel' | 'renew';
	date: string;
	/** Days from today. Negative when the date has passed. */
	days: number;
}

/** The next date that matters for each tool, soonest first, up to RENEWAL_WINDOW_DAYS ahead. */
export function findDeadlines(tools: Tool[], today: string): Deadline[] {
	return tools
		.flatMap((tool): Deadline[] => {
			const { cancelBy, renews } = tool;
			if (!cancelBy && !renews) return [];
			// Once the last day to cancel has gone, the renewal is what is left to plan for. A last day
			// to cancel after the renewal is a mistake (see `findOddities`), so the renewal stands.
			const useCancel = !renews || (cancelBy >= today && cancelBy <= renews);
			const date = useCancel ? cancelBy : renews;
			return [{ tool, kind: useCancel ? 'cancel' : 'renew', date, days: daysBetween(today, date) }];
		})
		.filter(({ days }) => days <= RENEWAL_WINDOW_DAYS)
		.sort((a, b) => a.days - b.days);
}

export interface OfferMatch {
	tool: Tool;
	offer: CharityOffer;
}

/** Charity prices for tools the charity pays for. A tool entered as free needs no discount. */
export function findOffers(tools: Tool[]): OfferMatch[] {
	return tools.flatMap((tool) => {
		const offer = findTool(tool.name)?.charityOffer;
		return offer && offer.status !== 'none-found' && tool.annualCost !== 0 ? [{ tool, offer }] : [];
	});
}

export interface Spend {
	total: number;
	/** Tools with no cost entered, which the total leaves out. */
	unknown: number;
}

export function totalSpend(tools: Tool[]): Spend {
	return {
		total: tools.reduce((sum, tool) => sum + (tool.annualCost ?? 0), 0),
		unknown: tools.filter((tool) => tool.annualCost === null).length,
	};
}

/** Entries that cannot be right, worded to follow the tool's name. */
export function findOddities(tool: Omit<Tool, 'id'>): string[] {
	const { seatsPaid, seatsUsed, renews, cancelBy } = tool;
	const odd: string[] = [];
	if (seatsPaid !== null && seatsUsed !== null && seatsUsed > seatsPaid) {
		odd.push(`${seatsUsed} seats in use but only ${seatsPaid} paid for. Check both numbers.`);
	}
	if (renews && cancelBy > renews) {
		odd.push(
			`the last date to cancel, ${formatDate(cancelBy)}, is after the renewal on ${formatDate(renews)}. Check both dates.`,
		);
	}
	return odd;
}

export interface SupportEnd {
	tool: Tool;
	product: SupportDate;
	/** True when free security updates have already stopped. */
	ended: boolean;
	/** Where the maker sells longer updates: whether those have stopped too. */
	paid: 'none' | 'available' | 'ended';
}

/** Software whose maker has stopped fixing security faults, or will within a year. */
export function findSupportEnds(tools: Tool[], today: string): SupportEnd[] {
	return tools
		.flatMap((tool) => findSupport(tool.name).map((product) => ({ tool, product })))
		.filter(({ product }) => daysBetween(today, product.supportEnds) <= SUPPORT_WINDOW_DAYS)
		.map(({ tool, product }): SupportEnd => {
			const until = product.paidUpdatesUntil;
			const paid = !until ? 'none' : until < today ? 'ended' : 'available';
			return { tool, product, ended: product.supportEnds < today, paid };
		})
		.sort((a, b) => a.product.supportEnds.localeCompare(b.product.supportEnds));
}
