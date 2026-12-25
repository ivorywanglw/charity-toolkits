/**
 * Confirmed funder facts as a `pilos.exchange/0.1` file. Searches, shortlists and anything the
 * charity has not confirmed stay out, and so does an answer without the funder's own words.
 * An answer that an earlier file carried and that no longer stands is withdrawn.
 */
import type { AppSettings } from '../client/settings.ts';
import { BOARD_CHECK_KEYS, isWebUrl, type BoardCheckKey, type BoardItem } from './board.ts';
import { grantOrganisationId } from './identifiers.ts';

const ATTRIBUTE: Record<BoardCheckKey, string> = {
	open: 'funding.open_to_applications',
	applicant: 'funding.applicant_type_eligible',
	income: 'funding.income_within_limits',
	area: 'funding.area_eligible',
	costs: 'funding.costs_eligible',
	deadline: 'funding.deadline'
};

/** A list to choose from, because no check can tell a typed role from a person's name. */
export const EXPORT_ROLES = [
	'Fundraiser',
	'Chief executive or manager',
	'Finance lead',
	'Trustee',
	'Volunteer',
	'Another role at the charity'
];

export type ExchangeOwner = { name: string; orgId: string | null };

/**
 * Who the facts belong to. The name and the register number come from one place, Settings or the
 * search, and a name somebody typed over has no number.
 */
export function exchangeOwner(
	settings: Pick<AppSettings, 'orgName' | 'orgNumber' | 'defaultCountry'>,
	focus: { id: string; name: string } | null,
	typedName?: string
): ExchangeOwner {
	const { orgName, orgNumber, defaultCountry } = settings;
	const settingsId = orgNumber ? `${defaultCountry}/${orgNumber}` : null;
	const useSearch = !orgName && focus !== null && (!settingsId || settingsId === focus.id);
	const name = useSearch ? focus.name : orgName;
	const id = useSearch ? focus.id : settingsId;
	if (!name || (typedName !== undefined && typedName.trim() !== name.trim()))
		return { name: typedName?.trim() ?? '', orgId: null };
	const orgId = id && grantOrganisationId(id);
	// An ID that did not convert is not a register number.
	return { name: name.trim(), orgId: orgId === id ? null : orgId };
}

type Exportable = { item: BoardItem; key: BoardCheckKey };

const each = (items: BoardItem[], test: (item: BoardItem, key: BoardCheckKey) => boolean): Exportable[] =>
	items.flatMap((item) => BOARD_CHECK_KEYS.filter((key) => test(item, key)).map((key) => ({ item, key })));

function isFact(item: BoardItem, key: BoardCheckKey): boolean {
	const check = item.checks[key];
	if (check.answer === 'unknown' || !check.recordId || !check.quote.trim()) return false;
	return key !== 'deadline' || (check.answer === 'yes' && item.deadline !== null);
}

const isWithdrawal = (item: BoardItem, key: BoardCheckKey) =>
	!isFact(item, key) && item.checks[key].recordId !== null && item.checks[key].supersedes !== null;

export const exportableChecks = (items: BoardItem[]) => each(items, isFact);
export const withdrawnChecks = (items: BoardItem[]) => each(items, isWithdrawal);

/** Call after the file is saved, so that later changes replace what it carried. */
export function markExported(items: BoardItem[]): BoardItem[] {
	return items.map((item) => ({
		...item,
		checks: Object.fromEntries(
			BOARD_CHECK_KEYS.map((key) => [
				key,
				isFact(item, key) || isWithdrawal(item, key)
					? { ...item.checks[key], exported: true }
					: item.checks[key]
			])
		) as BoardItem['checks']
	}));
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
	const common = ({ item, key }: Exportable) => {
		const check = item.checks[key];
		return {
			id: check.recordId!,
			kind: 'statement' as const,
			confirmed_by: role.trim(),
			confirmed_at: check.checkedAt!,
			visibility: 'owner' as const,
			supersedes: check.supersedes,
			subject: item.id,
			attribute: ATTRIBUTE[key],
			unit: null,
			as_of: check.checkedAt!.slice(0, 10)
		};
	};
	const facts = exportableChecks(items).map(({ item, key }) => {
		const check = item.checks[key];
		return {
			...common({ item, key }),
			state: 'confirmed' as const,
			evidence: [
				{
					source_id: sourceId(item, isWebUrl(check.url) ? check.url : item.url),
					locator: null,
					quote: check.quote
				}
			],
			value: key === 'deadline' ? item.deadline! : check.answer === 'yes'
		};
	});
	const withdrawals = withdrawnChecks(items).map((found) => ({
		...common(found),
		state: 'withdrawn' as const,
		evidence: [],
		value: null
	}));
	return {
		format: 'pilos.exchange/0.1' as const,
		exported_at: now.toISOString(),
		tool: { name: 'place-partnerships-funding', version: '0.1.0' },
		owner: { name: owner.name.trim(), org_id: owner.orgId, post: null },
		sources: [...sources.values()],
		records: [...facts, ...withdrawals]
	};
}
