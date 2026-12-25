/**
 * Confirmed funder facts as a `pilos.exchange/0.1` file. Searches, shortlists and anything the
 * charity has not confirmed stay out, and so does an answer without the funder's own words.
 */
import { BOARD_CHECK_KEYS, isWebUrl, type BoardCheckKey, type BoardItem } from './board.ts';

const ATTRIBUTE: Record<BoardCheckKey, string> = {
	open: 'funding.open_to_applications',
	applicant: 'funding.applicant_type_eligible',
	income: 'funding.income_within_limits',
	area: 'funding.area_eligible',
	costs: 'funding.costs_eligible',
	deadline: 'funding.deadline'
};

export type ExchangeOwner = { name: string; orgId: string | null };

type Exportable = { item: BoardItem; key: BoardCheckKey };

export function exportableChecks(items: BoardItem[]): Exportable[] {
	return items.flatMap((item) =>
		BOARD_CHECK_KEYS.filter((key) => {
			const check = item.checks[key];
			if (check.answer === 'unknown' || !check.recordId || !check.quote.trim()) return false;
			return key !== 'deadline' || (check.answer === 'yes' && item.deadline !== null);
		}).map((key) => ({ item, key }))
	);
}

export function boardExchange(
	items: BoardItem[],
	owner: ExchangeOwner,
	/** The role of the person who made the checks. Never their name. */
	role: string,
	now: Date,
	newId: () => string = () => crypto.randomUUID()
) {
	const sources = new Map<string, { id: string; kind: 'web_page'; title: string; url: string; sha256: null }>();
	const sourceId = (item: BoardItem, url: string) => {
		let source = sources.get(url);
		if (!source) {
			source = { id: newId(), kind: 'web_page', title: item.title, url, sha256: null };
			sources.set(url, source);
		}
		return source.id;
	};
	const records = exportableChecks(items).map(({ item, key }) => {
		const check = item.checks[key];
		return {
			id: check.recordId!,
			kind: 'statement' as const,
			state: 'confirmed' as const,
			confirmed_by: role.trim(),
			confirmed_at: check.checkedAt!,
			visibility: 'owner' as const,
			supersedes: check.supersedes,
			evidence: [
				{
					source_id: sourceId(item, isWebUrl(check.url) ? check.url : item.url),
					locator: null,
					quote: check.quote
				}
			],
			subject: item.id,
			attribute: ATTRIBUTE[key],
			value: key === 'deadline' ? item.deadline! : check.answer === 'yes',
			unit: null,
			as_of: check.checkedAt!.slice(0, 10)
		};
	});
	return {
		format: 'pilos.exchange/0.1' as const,
		exported_at: now.toISOString(),
		tool: { name: 'place-partnerships-funding', version: '0.1.0' },
		owner: { name: owner.name.trim(), org_id: owner.orgId, post: null },
		sources: [...sources.values()],
		records
	};
}
