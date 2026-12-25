/** Checks on the published programme list. The other tests use a fixed copy, so this file can change freely. */
import assert from 'node:assert/strict';
import test from 'node:test';
import catalogue from '../src/lib/data/opportunities.json' with { type: 'json' };
import { opportunityStatus, validateOpportunities } from '../src/lib/funding/opportunities.ts';

type Quote = { text: string; url?: string };
const programmes = validateOpportunities(catalogue);
const quotes = (id: string) =>
	(catalogue as { id: string; quotes?: Quote[] }[]).find((p) => p.id === id)!.quotes ?? [];
const latest = programmes
	.map((p) => p.reviewedAt)
	.sort()
	.at(-1)!;

test('every programme said to be open, closed, paused, upcoming or by invitation quotes the funder', () => {
	for (const p of programmes) {
		if (p.status === 'unknown') continue;
		assert.ok(quotes(p.id).length, `${p.id} is "${p.status}" with no quotation`);
	}
});

test('a quotation has text, and any page it names is a secure address', () => {
	for (const p of programmes)
		for (const quote of quotes(p.id)) {
			assert.ok(quote.text.trim().length > 8, p.id);
			if (quote.url) assert.equal(new URL(quote.url).protocol, 'https:', p.id);
		}
});

test('on the day of the last review some programmes show as open', () => {
	const now = new Date(`${latest}T12:00:00Z`);
	assert.ok(programmes.filter((p) => opportunityStatus(p, now) === 'open').length > 0);
});

test('no programme shows as open once its check is out of date', () => {
	const later = new Date(Date.parse(`${latest}T00:00:00Z`) + 31 * 86_400_000);
	assert.deepEqual(
		programmes.filter((p) => opportunityStatus(p, later) === 'open').map((p) => p.id),
		[]
	);
});
