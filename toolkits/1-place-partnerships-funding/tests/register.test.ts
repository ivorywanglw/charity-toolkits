import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { stem } from '../src/lib/matching/stem.ts';
import { normaliseText } from '../src/lib/matching/terms.ts';
import {
	activeRegister,
	findCharity,
	regulatorPage,
	searchRegister,
	type RegisterSearch
} from '../src/lib/server/register.ts';
import { asD1, inventedRegisters } from './register-database.ts';

const store = inventedRegisters();
after(() => store.close());

const db = asD1(store);
const active = (await activeRegister(db))!;
const find = (change: Partial<RegisterSearch>) =>
	searchRegister(db, active, {
		register: 'ew',
		words: ['football'],
		match: 'all',
		limit: 10,
		...change
	});
const names = async (change: Partial<RegisterSearch>) =>
	(await find(change)).charities.map((c) => c.name);
const bethnalGreen = { lat: 51.529, lng: -0.069 };

test('says when nobody has loaded the registers', async () => {
	assert.equal(await activeRegister(undefined), null);
	const empty = new DatabaseSync(':memory:');
	assert.equal(await activeRegister(asD1(empty)), null);
	empty.close();
});

test('a number gives the charity, its register page and the date of the data', async () => {
	const club = (await findCharity(db, active, 'ew', '1000001'))!;
	assert.equal(club.id, 'ew/1000001');
	assert.equal(club.asOf, '2026-12-25');
	assert.deepEqual(club.whoHelps, ['Children/young People']);
	assert.match(club.href, /charitycommission\.gov\.uk\/.*\/1000002$/);
	const glen = (await findCharity(db, active, 'sc', 'SC012345'))!;
	assert.deepEqual([glen.id, glen.number, glen.asOf], ['sc/SC012345', 'SC012345', '2026-12-24']);
	assert.match(glen.href, /oscr\.org\.uk\/.*number=SC012345$/);
	assert.equal(await findCharity(db, active, 'ew', '1999999'), null);
	assert.equal(
		await findCharity(db, active, 'ew', '012345'),
		null,
		'a Scottish number is not looked up in England'
	);
	assert.equal(await findCharity(db, active, 'ni', '100123'), null, 'that register was not loaded');
});

test('a link to a charity leads to the regulator, also before anyone has loaded a register', async () => {
	const empty = new DatabaseSync(':memory:');
	for (const none of [undefined, asD1(empty)]) {
		assert.match(
			(await regulatorPage(none, 'ew', '1000001'))!,
			/^https:\/\/register-of-charities\.[^?]+\?regid=1000001&/
		);
		assert.match(
			(await regulatorPage(none, 'sc', 'sc12345'))!,
			/^https:\/\/www\.oscr\.org\.uk\/.*=SC012345$/
		);
		for (const [register, number] of [
			['ew', 'SC012345'],
			['ew', '1000001&x=1'],
			['ew', '0'],
			['constructor', '1']
		])
			assert.equal(await regulatorPage(none, register, number), null, `${register}/${number}`);
	}
	empty.close();
	assert.match((await regulatorPage(db, 'ew', '1000001'))!, /\/charity-details\/1000002$/);
	assert.equal(await regulatorPage(db, 'ew', '1999999'), null, 'the register has no such charity');
	assert.match(
		(await regulatorPage(db, 'ni', '100123'))!,
		/charitycommissionni\.org\.uk\/.*regId=100123&/,
		'not loaded'
	);
});

test('a removed charity is found by number, with its date, and never by a search', async () => {
	const mill = (await findCharity(db, active, 'ew', '1000007'))!;
	assert.deepEqual([mill.status, mill.removedOn, mill.income], ['removed', '2024-02-29', null]);
	assert.deepEqual(await names({ words: ['boxing'] }), []);
});

test('a missing income stays missing, and an income filter leaves it out', async () => {
	const garden = (await findCharity(db, active, 'ew', '1000006'))!;
	assert.deepEqual([garden.income, garden.warning], [null, 'insolvent']);
	assert.deepEqual(await names({ words: ['garden'] }), ['Quiet Garden Trust']);
	for (const filter of [
		{ incomeMin: 0 },
		{ incomeMax: 100_000 },
		{ hasWebsite: true },
		{ hasAccounts: true }
	])
		assert.deepEqual(await names({ words: ['garden'], ...filter }), []);
	assert.deepEqual(await names({ words: ['garden'], registeredSince: '2026-01-01' }), [
		'Quiet Garden Trust'
	]);
});

test('the match score reads word forms as the search index does', () => {
	const words = readFileSync(new URL('./fixtures/words.txt', import.meta.url), 'utf8')
		.trim()
		.split('\n');
	const index = new DatabaseSync(':memory:');
	index.exec(
		"CREATE VIRTUAL TABLE t USING fts5(word, tokenize = 'porter unicode61 remove_diacritics 2'); CREATE VIRTUAL TABLE v USING fts5vocab(t, 'instance')"
	);
	const add = index.prepare('INSERT INTO t(rowid, word) VALUES (?, ?)');
	words.forEach((word, i) => add.run(i, word));
	const stored = index.prepare('SELECT doc, term FROM v ORDER BY doc').all() as {
		doc: number;
		term: string;
	}[];
	index.close();
	assert.deepEqual(
		words.map((word) => stem(normaliseText(word))),
		stored.map((row) => row.term)
	);
});

test('all words must match, or the closest matches to any', async () => {
	assert.equal((await find({ words: ['football', 'boxing'] })).total, 0);
	assert.equal((await find({ words: ['football', 'boxing'], match: 'any' })).total, 5);
	assert.equal((await find({ words: ['footballs'] })).total, 5, 'other forms of a word count');
	assert.equal(
		(await names({ words: ['riverside', 'football'], match: 'any' }))[0],
		'Riverside Football for All'
	);
	assert.deepEqual(
		await names({ register: 'sc' }),
		['Glen Football Trust'],
		'one register at a time'
	);
});

test('distance narrows the search, and orders it when there are no words', async () => {
	const near = (miles: number) => ({ near: { ...bethnalGreen, miles } });
	assert.deepEqual(await names({ ...near(1), words: [] }), [
		'Riverside Football for All',
		'Quiet Garden Trust',
		'Canal Street Young People'
	]);
	const everywhere = await names({
		near: { ...bethnalGreen, miles: null },
		words: [],
		register: 'sc'
	});
	assert.deepEqual(everywhere, ['Glen Football Trust'], 'no limit on distance');
	const { charities, total } = await find({ ...near(2), limit: 2 });
	assert.equal(total, 5, 'counts past the limit');
	assert.equal(charities.length, 2);
	assert.ok(charities.every((c) => c.miles !== null && c.miles <= 2));
	assert.deepEqual(await find({ words: [] }), { charities: [], total: 0 }, 'nothing to look for');
});

test('what someone types is only ever looked for as words', async () => {
	for (const words of [
		['"'],
		['football" OR "garden'],
		['name:football'],
		["'; DROP TABLE x"],
		['*']
	])
		await assert.doesNotReject(find({ words }));
	assert.equal((await find({ words: ['NOT', 'football'] })).total, 0);
});
