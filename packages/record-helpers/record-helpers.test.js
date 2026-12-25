import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUnedited, newId, personalDataIn, withChecksum } from './index.js';

test('makes a different version 4 UUID each time', () => {
	const ids = Array.from({ length: 200 }, newId);
	for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
	assert.equal(new Set(ids).size, ids.length);
});

const personal = [
	['jo@example.org', 'an email address'],
	['020 7946 0018', 'a phone number'],
	['+44 20 7946 0018', 'a phone number'],
	['Mrs Example', 'a person’s name'],
	['Dr. Jane Example', 'a person’s name'],
	['Ask Ms Example', 'a person’s name'],
	['Prof Example', 'a person’s name'],
	['MR EXAMPLE', 'a person’s name'],
	['DR JANE EXAMPLE', 'a person’s name'],
	['mr example', 'a person’s name'],
	['MR Example', 'a person’s name'],
	['Mr Lead', 'a person’s name'],
	['0044 7700 900123', 'a phone number'],
	['07700.900.123', 'a phone number'],
	['Dr Jane Smith', 'a person’s name'],
	['Dr. Example', 'a person’s name'],
	['CLLR Khan', 'a person’s name'],
	['REV Smith', 'a person’s name'],
	['MISS Jones', 'a person’s name'],
	['SIR John', 'a person’s name'],
];
for (const [text, what] of personal) test(`notices ${text}`, () => assert.equal(personalDataIn(text), what));

const fine = [
	'Treasurer',
	'Chair and MD',
	'We test on 2026-12-01, for £1,000',
	'Restored on 01-12-2026 10:30',
	'Head of DR Planning',
	'Staff who miss Training are followed up.',
	'Within 14 days, on all 25 laptops',
	'MS Office 2016',
	'MS OFFICE',
	'MS Teams',
	'Ms Access',
	'MS Exchange is patched',
	'MS Office administrator',
	'DR Lead',
	'DR Plan tested in May',
	'DR PLAN',
	'DR AND BC PLAN',
	'DR COORDINATOR',
	'DR RTO is 4 hours',
	'Our DR Site',
	'MX Records',
	'Firewall at 192.168.100.200',
	'DR Plan',
	'DR Drill',
	'DR policy',
	'DR and backup policy',
	'Safeguarding lead',
	'Agreed on 2026-12-01, over £1,000',
	'Trustees who miss three meetings are removed.',
	'Risk register 2025-04-01 - 2026-03-31',
];
for (const text of fine) test(`accepts ${text}`, () => assert.equal(personalDataIn(text), null));

test('notices an edited copy, but not a new layout', () => {
	const content = { name: 'Café 🙂', cost: 240, list: [{ id: 'a', gone: undefined }] };
	const copy = JSON.stringify(withChecksum(content), null, 2);
	assert.equal(isUnedited(JSON.parse(copy)), true);
	assert.equal(isUnedited(JSON.parse(copy.replaceAll('\n', '\r\n'))), true);
	assert.equal(isUnedited(JSON.parse(copy.replace('240', '999'))), false);
	assert.equal(isUnedited(JSON.parse(copy.replace('Café', 'Cafe'))), false);
	assert.equal(isUnedited(content), false);
});

test('keeps the checksums of copies that Toolkit 3 saved before the function moved here', () => {
	assert.equal(withChecksum({ format: 'x', items: [1, 'é'] }).checksum, 2137996721);
});
