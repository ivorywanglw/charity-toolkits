/**
 * How the charity toolkits identify an organisation and a place. The rules are in README.md.
 * identifiers.py does the same for data scripts; cases.json holds the examples both must pass.
 */
import areaChanges from './area-changes.json' with { type: 'json' };

/** Six or seven digits, and one exception: the Queen Elizabeth Trust was given the number 19262026. */
const CHARITY_EW = /^0*([2-9]\d{5}|1\d{6}|19262026)(?:-(\d{1,3}))?$/;
const SCOTTISH = /^SC\d{6}$/;
/** Eight characters: digits, or two letters (SC, CE, IP...) then digits, sometimes with letters at the end. */
const COMPANY = /^(\d{8}|R\d{7}|(?=.{8}$)[A-Z]{2}\d{3,6}[A-Z]{0,3})$/;
/** Zero-width characters that spreadsheets and web pages leave inside numbers. */
const INVISIBLE = /[\u200B-\u200F\u2060\uFEFF]/g;

/** Tidy an organisation ID. Never guesses which register a bare number belongs to. */
export function parseOrgId(raw) {
	const result = { id: null, scheme: null, status: 'missing', part_of: null, notes: [] };
	const text = String(raw ?? '').replace(INVISIBLE, '').trim();
	if (!text) return result;
	const invalid = (note) => ({ ...result, status: 'invalid', notes: [note] });

	if (/^360G-/i.test(text)) return { ...result, id: text, scheme: '360G', status: 'local' };

	const match = /^([A-Z]{2}-[A-Z]+)-(.+)$/i.exec(text);
	if (!match) {
		// For example tnlcomfund-org-ReadEasyLambeth: one funder's own label for a recipient.
		if (/^[a-z0-9]{3,}-[a-z]+-\S+$/i.test(text)) return { ...result, id: text, scheme: 'publisher', status: 'local' };
		return invalid(/^(SC)?\d+$/i.test(text) ? 'register_not_stated' : 'not_an_org_id');
	}
	const scheme = match[1].toUpperCase();
	const given = match[2].trim();
	const code = given
		.toUpperCase()
		.replace(/\s+/g, '')
		.replace(/[.,;]+$/, '')
		.replace(/^SCO(?=\d{5}$)/, 'SC0'); // the letter O typed for a zero
	const ok = (id, status = 'ok', extra = {}) => ({
		...result,
		id,
		scheme: /^[A-Z]{2}-[A-Z]+/.exec(id)[0],
		status,
		notes: id === String(raw) ? [] : ['tidied'],
		...extra
	});

	if (scheme === 'GB-CHC') {
		if (SCOTTISH.test(code)) return ok(`GB-SC-${code}`, 'ok', { notes: ['wrong_register_corrected'] });
		if (/^NIC1\d{5}$/.test(code)) return ok(`GB-NIC-${code.slice(3)}`, 'ok', { notes: ['wrong_register_corrected'] });
		const charity = CHARITY_EW.exec(code);
		if (!charity) return invalid('not_a_charity_number');
		const main = `GB-CHC-${charity[1]}`;
		const linked = Number(charity[2] ?? 0);
		return linked ? ok(`${main}-${linked}`, 'ok', { part_of: main }) : ok(main);
	}
	if (scheme === 'GB-SC') {
		const number = code.startsWith('SC') ? code : `SC${code}`;
		return SCOTTISH.test(number) ? ok(`GB-SC-${number}`) : invalid('not_a_charity_number');
	}
	if (scheme === 'GB-NIC') {
		const number = code.replace(/^NIC?/, '');
		return /^1\d{5}$/.test(number) ? ok(`GB-NIC-${number}`) : invalid('not_a_charity_number');
	}
	if (scheme === 'GB-COH') {
		const number = /^\d{5,8}$/.test(code) ? code.padStart(8, '0') : code;
		const valid = COMPANY.test(number) && !/^0+$/.test(number);
		return valid ? ok(`GB-COH-${number}`) : invalid('not_a_company_number');
	}
	if (/^(N\/?A|NONE|NULL|UNKNOWN|TBC|0+)$/.test(code)) return invalid('placeholder');
	// Other registers: tidy only. Their formats are not checked here.
	return ok(`${scheme}-${given.replace(/^\((.*)\)$/, '$1')}`, 'unchecked');
}

/** How a typed number shows which register it is from. Not NI alone, which starts a company number. */
const STATED = { 'GB-CHC': /^GB-CHC-/i, 'GB-SC': /^(GB-SC-|SC)/i, 'GB-NIC': /^(GB-NIC-|NIC)/i };

/**
 * Read a charity number that a person typed, with the register they chose, if any. Stricter than
 * parseOrgId, which tidies data files: there a leading zero is usually padding, but a person who
 * types one usually has a company number, and dropping it would give another charity's number.
 */
export function readCharityNumber(typed, chosen) {
	const number = String(typed ?? '')
		.replace(/[\p{Cf},]/gu, '') // commas, and characters that nobody sees
		.replace(/\p{Pd}/gu, '-')
		.trim()
		.replace(/^(SC|NIC)\s*-/i, '$1');
	const ask_register = /^\d/.test(number);
	const register = (ask_register ? chosen : Object.keys(STATED).find((id) => STATED[id].test(number))) || null;
	const refuse = (problem) => ({ id: null, register, ask_register, problem });

	if (!number) return refuse(null);
	if (!register) return refuse(ask_register ? 'choose_register' : 'not_a_charity_number');
	if (register === 'GB-CHC' && /^(GB-CHC-\s*)?0/i.test(number)) return refuse('company_number');
	const { id, scheme, status } = parseOrgId(/^GB-/i.test(number) ? number : `${register}-${number}`);
	return status === 'ok' ? { id, register: scheme, ask_register, problem: null } : refuse('wrong_for_register');
}

const PRIORITY = ['GB-CHC', 'GB-SC', 'GB-NIC', 'GB-EDU', 'GB-HESA', 'GB-UKPRN', 'GB-MPR', 'GB-COH'];

/** The one ID to group by when a register confirms that several IDs are the same organisation. */
export function primaryOrgId(ids) {
	const rank = (scheme) => (PRIORITY.indexOf(scheme) + 1 || PRIORITY.length + 1);
	const usable = ids
		.map(parseOrgId)
		.filter((p) => p.status === 'ok' || p.status === 'unchecked')
		.sort((a, b) => rank(a.scheme) - rank(b.scheme) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	return usable[0]?.id ?? null;
}

/** "e27dg" -> "E2 7DG". Checks the shape only, not that the postcode exists. */
export function parsePostcode(raw) {
	const text = String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
	const match = /^([A-Z]{1,2}\d[A-Z\d]?)(\d[ABD-HJLNP-UW-Z]{2})$/.exec(text);
	return match ? `${match[1]} ${match[2]}` : null;
}

const AREA_TYPES = {
	E01: 'lsoa', W01: 'lsoa', E02: 'msoa', W02: 'msoa',
	E05: 'ward', W05: 'ward', S13: 'ward', N08: 'ward',
	E06: 'local_authority', E07: 'local_authority', E08: 'local_authority', E09: 'local_authority',
	W06: 'local_authority', S12: 'local_authority', N09: 'local_authority',
	S01: 'data_zone', S02: 'intermediate_zone', N20: 'data_zone', N21: 'super_data_zone',
	E10: 'county', E12: 'region',
	E92: 'country', W92: 'country', S92: 'country', N92: 'country'
};

/** Read an ONS area code. `replaced_by` is set when the authority has since been recoded or merged. */
export function parseAreaCode(raw) {
	const code = String(raw ?? '').trim().toUpperCase();
	const type = /^[EWSN]\d{8}$/.test(code) ? AREA_TYPES[code.slice(0, 3)] : undefined;
	if (!type) return null;
	let current = code;
	let change = null;
	for (let next; (next = areaChanges.changes.find((c) => c.old === current)); current = next.new) {
		if (change !== 'merged') change = next.change;
	}
	return { code, type, replaced_by: current === code ? null : current, change };
}
