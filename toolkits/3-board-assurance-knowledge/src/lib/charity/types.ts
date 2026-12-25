/** Dates are ISO strings (2027-03-31) and months are 2027-03, both without a time zone. */

export type Structure = 'cio' | 'company' | 'trust' | 'association' | 'other';
export type IncomeBand = 'up-to-10k' | '10k-to-25k' | 'over-25k';

/** null means "not said yet", which is different from "no". */
export interface Profile {
	name: string;
	/** Charity Commission number, as typed. See number.ts. */
	number: string;
	purposes: string;
	structure: Structure | null;
	registered: boolean | null;
	incomeBand: IncomeBand | null;
}

/**
 * What the charity set for itself. A governing document binds the trustees by law.
 * A policy or decision is the board's to change. A resource is a guide or web page
 * that needs refreshing but sets no rule.
 */
export type ItemKind = 'governing-document' | 'policy' | 'decision' | 'resource';

export type Effort = 1 | 2 | 3;

export interface ReviewRecord {
	on: string;
	outcome: 'no-change' | 'updated';
}

export interface Item {
	id: string;
	kind: ItemKind;
	title: string;
	topicId: string | null;
	/** What it says, in one or two sentences. */
	says: string;
	/** A role such as Treasurer. Never a person's name. */
	ownerRole: string;
	/** A web address, or words such as "Shared drive, Policies folder". */
	location: string;
	/** For a decision, the day that the board made or last confirmed it. */
	lastReviewedOn: string | null;
	/** null means that it needs no regular review. */
	reviewEveryMonths: number | null;
	effort: Effort;
	/** The month the charity chose for the next review. */
	plannedMonth: string | null;
	onInductionPage: boolean;
	history: ReviewRecord[];
}

export interface CharityData {
	profile: Profile;
	items: Item[];
	/** How much review effort fits in one month. */
	monthlyCapacity: number;
}

export const EMPTY_CHARITY: CharityData = {
	profile: {
		name: '',
		number: '',
		purposes: '',
		structure: null,
		registered: null,
		incomeBand: null
	},
	items: [],
	monthlyCapacity: 3
};

export const KIND_LABELS: Record<ItemKind, string> = {
	'governing-document': 'Governing document',
	policy: 'Board policy',
	decision: 'Board decision',
	resource: 'Guide or resource'
};

export const EFFORT_LABELS: Record<Effort, string> = {
	1: 'Small: a quick read',
	2: 'Medium: some rewriting',
	3: 'Large: advice or a board discussion'
};

export const STRUCTURE_LABELS: Record<Structure, string> = {
	cio: 'Charitable incorporated organisation (CIO)',
	company: 'Charitable company',
	trust: 'Trust',
	association: 'Unincorporated association',
	other: 'Something else'
};

export const INCOME_LABELS: Record<IncomeBand, string> = {
	'up-to-10k': 'Up to £10,000',
	'10k-to-25k': '£10,001 to £25,000',
	'over-25k': 'Over £25,000'
};

/** The longest text of each kind that still lets a full induction page fit on one side of A4. */
export const LIMITS = {
	name: 120,
	number: 30,
	purposes: 240,
	title: 80,
	says: 120,
	ownerRole: 40,
	location: 300,
	reviewEveryMonths: 120,
	monthlyCapacity: 30,
	items: 500
} as const;
