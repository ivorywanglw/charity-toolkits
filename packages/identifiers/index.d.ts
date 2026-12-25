export type OrgId = {
	/** Tidied ID, or null when it cannot be used. */
	id: string | null;
	scheme: string | null;
	/** `local`: a publisher's own ID, which only means something inside that publisher's data. */
	status: 'ok' | 'unchecked' | 'local' | 'invalid' | 'missing';
	/** The main charity, when this is a linked charity such as GB-CHC-219432-49. */
	part_of: string | null;
	notes: string[];
};
export function parseOrgId(raw: string | null | undefined): OrgId;
export function primaryOrgId(ids: string[]): string | null;
export function parsePostcode(raw: string | null | undefined): string | null;
export type AreaCode = {
	code: string;
	type: string;
	replaced_by: string | null;
	/** `recoded`: same area or a small boundary change. `merged`: part of a larger area now. */
	change: 'recoded' | 'merged' | null;
};
export function parseAreaCode(raw: string | null | undefined): AreaCode | null;
