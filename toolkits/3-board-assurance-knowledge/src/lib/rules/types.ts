/** Who sets a rule, and so whether the board can choose. */
export type Layer = 'law' | 'good-practice' | 'charity';

/** The six trustee duties, numbered as in the Charity Commission's guidance CC3. */
export type DutyNumber = 1 | 2 | 3 | 4 | 5 | 6;

/** Facts about a charity that decide whether a rule reaches it. */
export type Condition =
	| 'registered'
	| 'income-over-10k'
	| 'income-up-to-10k'
	| 'income-over-10k-or-cio'
	| 'income-over-25k-or-cio';

export interface PublishedRule {
	id: string;
	layer: Exclude<Layer, 'charity'>;
	/** Our plain-English wording. The site labels it as ours. */
	plain: string;
	/** Section id in guidance.json, such as `cc3#s6-3`. */
	section: string;
	/**
	 * The guidance's own words, character for character. Two parts mean a list:
	 * the line that introduces it, then the item. validate.ts checks both.
	 */
	quote: [string] | [string, string];
	/** Leave out when the rule applies to every charity in England and Wales. */
	condition?: Condition;
	/** Something a reader must know so that the label does not mislead. */
	caution?: string;
}

export interface Topic {
	id: string;
	title: string;
	/** Ours: what a trustee might be facing, in their words. The search looks here too. */
	situations: [string, string];
	/** Ours: everyday words that should find this topic. Only the search uses them. */
	alsoCalled: string[];
	duty: DutyNumber;
	rules: PublishedRule[];
	/** Ours: what the published rules leave to the board. */
	boardDecides: string[];
	/** Numbers of the Charity Governance Code principles that cover it, closest first. */
	codePrinciples: number[];
	/** Documents a charity often keeps on this topic, for the "add yours" prompt. */
	usualDocuments: string[];
	/** Months between reviews to suggest. Ours, unless `reviewBasis` cites a source. */
	reviewEveryMonths: number;
	reviewBasis?: { section: string; quote: string };
}

export interface Duty {
	number: DutyNumber;
	title: string;
	/** Ours. */
	plain: string;
	section: string;
}
