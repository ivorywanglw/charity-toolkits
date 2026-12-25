import assert from 'node:assert/strict';
import test from 'node:test';
import catalogue from '../src/lib/data/opportunities.json' with { type: 'json' };
import type { LiveFundingLead } from '../src/lib/funding/live.ts';
import { validateOpportunities } from '../src/lib/funding/opportunities.ts';
import { newLeads } from '../src/lib/funding/web-leads.ts';

const programmes = validateOpportunities(catalogue);
const lead = (url: string): LiveFundingLead => ({
	title: 'Community funding',
	url,
	host: new URL(url).hostname,
	sourceKind: 'discovered',
	excerpt: 'Open to applications',
	pageReadAt: null,
	evidence: []
});

test('a web result cannot bring back a programme whose rules we already hold', () => {
	const url = new URL(programmes[0].sourceUrl);
	url.hostname = url.hostname.startsWith('www.') ? url.hostname.slice(4) : `www.${url.hostname}`;
	url.pathname += '/';
	url.searchParams.set('utm_source', 'search');
	url.hash = 'apply';
	assert.deepEqual(newLeads(programmes, [lead(url.href)]), []);
});

test('repeated links appear once, and other pages at a known funder are kept', () => {
	const other = new URL('/different-funding-programme', programmes[0].sourceUrl).href;
	assert.deepEqual(
		newLeads(programmes, [lead(other), lead(`${other}?utm_campaign=demo`)]).map((l) => l.url),
		[other]
	);
});
