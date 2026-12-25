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
export type CharityRegister = 'GB-CHC' | 'GB-SC' | 'GB-NIC';
export type TypedCharityNumber = {
	/** Tidied ID, or null when there is none or it cannot be right. */
	id: string | null;
	/** The register that the number names, or else the one the person chose. */
	register: CharityRegister | null;
	/** The number does not say which register it is from, so the person has to. */
	ask_register: boolean;
	problem: 'choose_register' | 'not_a_charity_number' | 'company_number' | 'wrong_for_register' | null;
};
/** Read a charity number that a person typed. For data files, use parseOrgId. */
export function readCharityNumber(typed: string | null | undefined, chosen: CharityRegister | '' | null): TypedCharityNumber;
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
