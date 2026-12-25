/**
 * The app's own register IDs, such as ew/1164883 → identifiers used by 360Giving award records.
 * A number that names its own register, such as ew/NIC100166 from Settings, wins over the one beside it.
 */
export function grantOrganisationId(id: string): string {
	const named = /^(?:ew|sc|ni)\/(SC|NIC)(\d{6})$/i.exec(id);
	if (named) return named[1].toUpperCase() === 'SC' ? `GB-SC-SC${named[2]}` : `GB-NIC-${named[2]}`;
	const ew = /^ew\/(\d{1,10})$/i.exec(id);
	if (ew) return `GB-CHC-${ew[1]}`;
	const sc = /^sc\/(\d{6})$/i.exec(id);
	if (sc) return `GB-SC-SC${sc[1]}`;
	const ni = /^ni\/(\d{6})$/i.exec(id);
	if (ni) return `GB-NIC-${ni[1]}`;
	return id;
}

/**
 * A register number as someone typed it. People also paste the longer form, such as GB-CHC-1164277.
 * A Scottish number starts with SC. A Northern Irish one looks like any other, so it keeps its NIC.
 */
export const typedNumber = (value: string) =>
	value
		.trim()
		.replace(/^GB-(?:CHC|SC|(NIC))-/i, '$1')
		.slice(0, 12);
