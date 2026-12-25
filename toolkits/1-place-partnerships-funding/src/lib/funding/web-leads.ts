import type { LiveFundingLead } from './live.ts';
import type { Opportunity } from './opportunities.ts';

function sourceKey(value: string) {
	const url = new URL(value);
	url.hostname = url.hostname.replace(/^www\./, '');
	url.hash = '';
	url.pathname = url.pathname.replace(/\/+$/, '') || '/';
	for (const key of [...url.searchParams.keys()])
		if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key);
	url.searchParams.sort();
	return url.toString();
}

/**
 * Web results that are not a programme we already hold rules for. A programme the rules exclude
 * must not come back as a fresh find.
 */
export function newLeads(programmes: Opportunity[], leads: LiveFundingLead[]): LiveFundingLead[] {
	const known = new Set(programmes.map((p) => sourceKey(p.sourceUrl)));
	return leads.filter((lead) => {
		const key = sourceKey(lead.url);
		if (known.has(key)) return false;
		known.add(key);
		return true;
	});
}
