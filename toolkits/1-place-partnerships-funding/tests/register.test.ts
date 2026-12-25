import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test, { after } from 'node:test';
import { activeRegister, findCharity, searchRegister, type RegisterSearch } from '../src/lib/server/register.ts';

const store = new DatabaseSync(':memory:');
store.exec(readFileSync(new URL('./fixtures/register.sql', import.meta.url), 'utf8'));
after(() => store.close());

const database = (source: DatabaseSync) =>
	({
		prepare(sql: string) {
			let values: (string | number)[] = [];
			const statement = {
				bind(...given: (string | number)[]) {
					values = given;
					return statement;
				},
				first: async () => source.prepare(sql).get(...values) ?? null,
				all: async () => ({ results: source.prepare(sql).all(...values) })
			};
			return statement;
		}
	}) as unknown as D1Database;

const db = database(store);
const active = (await activeRegister(db))!;
const find = (change: Partial<RegisterSearch>) =>
	searchRegister(db, active, { register: 'ew', words: ['football'], match: 'all', limit: 10, ...change });
const names = async (change: Partial<RegisterSearch>) => (await find(change)).charities.map((c) => c.name);
const bethnalGreen = { lat: 51.529, lng: -0.069 };

test('says when nobody has loaded the registers', async () => {
	assert.equal(await activeRegister(undefined), null);
	const empty = new DatabaseSync(':memory:');
	assert.equal(await activeRegister(database(empty)), null);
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
	assert.equal(await findCharity(db, active, 'ew', '012345'), null, 'a Scottish number is not looked up in England');
	assert.equal(await findCharity(db, active, 'ni', '100123'), null, 'that register was not loaded');
});

test('a removed charity is found by number, with its date, and never by a search', async () => {
	const mill = (await findCharity(db, active, 'ew', '1000007'))!;
	assert.deepEqual([mill.status, mill.removedOn, mill.income], ['removed', '2024-02-29', null]);
	assert.deepEqual(await names({ words: ['boxing'] }), []);
});

test('a missing income stays missing, and an income filter leaves it out', async () => {
	const garden = (await findCharity(db, active, 'ew', '1000006'))!;
	assert.deepEqual([garden.income, garden.insolvent], [null, true]);
	assert.deepEqual(await names({ words: ['garden'] }), ['Quiet Garden Trust']);
	for (const filter of [{ incomeMin: 0 }, { incomeMax: 100_000 }, { hasWebsite: true }, { hasAccounts: true }])
		assert.deepEqual(await names({ words: ['garden'], ...filter }), []);
	assert.deepEqual(await names({ words: ['garden'], registeredSince: '2026-01-01' }), ['Quiet Garden Trust']);
});

test('all words must match, or the closest matches to any', async () => {
	assert.equal((await find({ words: ['football', 'boxing'] })).total, 0);
	assert.equal((await find({ words: ['football', 'boxing'], match: 'any' })).total, 5);
	assert.equal((await find({ words: ['footballs'] })).total, 5, 'other forms of a word count');
	assert.equal((await names({ words: ['riverside', 'football'], match: 'any' }))[0], 'Riverside Football for All');
	assert.deepEqual(await names({ register: 'sc' }), ['Glen Football Trust'], 'one register at a time');
});

test('distance narrows the search, and orders it when there are no words', async () => {
	const near = (miles: number) => ({ near: { ...bethnalGreen, miles } });
	assert.deepEqual(await names({ ...near(1), words: [] }), [
		'Riverside Football for All', 'Quiet Garden Trust', 'Canal Street Young People'
	]);
	const everywhere = await names({ near: { ...bethnalGreen, miles: null }, words: [], register: 'sc' });
	assert.deepEqual(everywhere, ['Glen Football Trust'], 'no limit on distance');
	const { charities, total } = await find({ ...near(2), limit: 2 });
	assert.equal(total, 5, 'counts past the limit');
	assert.equal(charities.length, 2);
	assert.ok(charities.every((c) => c.miles !== null && c.miles <= 2));
	assert.deepEqual(await find({ words: [] }), { charities: [], total: 0 }, 'nothing to look for');
});

test('what someone types is only ever looked for as words', async () => {
	for (const words of [['"'], ['football" OR "garden'], ['name:football'], ["'; DROP TABLE x"], ['*']])
		await assert.doesNotReject(find({ words }));
	assert.equal((await find({ words: ['NOT', 'football'] })).total, 0);
});
