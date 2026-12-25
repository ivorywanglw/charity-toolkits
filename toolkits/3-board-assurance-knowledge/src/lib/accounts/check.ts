/** Works out what the law asks of a year's accounts. The limits are in data/thresholds.json. */
import thresholds from '../../../data/thresholds.json';

export type AccountsDuty = 'independent-examination' | 'qualified-examiner' | 'audit';

export interface Limit {
	income_over: number;
	assets_over?: number;
}

interface Year {
	/** The last day of the financial year. */
	yearEnd: string;
	income: number;
	/** The total at the year end, before debts are taken off. */
	assets: number;
}

/** Earlier years had other limits, which we do not hold (SI 2015/321, article 5). */
export const EARLIEST_YEAR_END = '2015-03-31';

function limitsFor(yearEnd: string): { id: AccountsDuty; unless?: string; anyOf: Limit[] }[] {
	return thresholds.duties.map(({ id, unless, periods }) => ({
		id: id as AccountsDuty,
		unless,
		anyOf: periods.find(
			({ year_end_before }) => year_end_before === undefined || yearEnd < year_end_before
		)!.any_of
	}));
}

export function dutiesFor({ yearEnd, income, assets }: Year): AccountsDuty[] {
	const met = limitsFor(yearEnd).filter(({ anyOf }) =>
		anyOf.some(
			({ income_over, assets_over }) =>
				income > income_over && (assets_over === undefined || assets > assets_over)
		)
	);
	const ids = new Set<string>(met.map(({ id }) => id));
	return met.filter(({ unless }) => !unless || !ids.has(unless)).map(({ id }) => id);
}

export interface IncomeBand {
	over: number;
	/** null for the highest band. */
	upTo: number | null;
	/** Set where the answer turns on assets above this. */
	assetsOver: number | null;
}

/** The incomes between which nothing changes, for a year that ends on this day. */
export function incomeBands(yearEnd: string): IncomeBand[] {
	const limits = limitsFor(yearEnd).flatMap(({ anyOf }) => anyOf);
	const steps = [...new Set([0, ...limits.map(({ income_over }) => income_over)])].sort(
		(a, b) => a - b
	);
	return steps.map((over, index) => {
		const answer = (assets: number) => dutiesFor({ yearEnd, income: over + 1, assets }).join();
		const assetsOver =
			answer(0) === answer(Infinity)
				? null
				: limits.find((limit) => limit.income_over === over && limit.assets_over)!.assets_over!;
		return { over, upTo: steps[index + 1] ?? null, assetsOver };
	});
}

export type Outcome = 'none' | 'examination' | 'listed-examiner' | 'audit';

export function outcomeFor(year: Year): Outcome {
	const duties = dutiesFor(year);
	if (duties.includes('audit')) return 'audit';
	if (duties.includes('qualified-examiner')) return 'listed-examiner';
	return duties.includes('independent-examination') ? 'examination' : 'none';
}
