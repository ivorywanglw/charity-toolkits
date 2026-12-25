/** The invented registers in `fixtures/register.sql`, behind the part of Cloudflare D1 that the app uses. */
import { readFileSync } from 'node:fs';
// @ts-expect-error The project's types describe Cloudflare Workers, which do not have this module.
import { DatabaseSync } from 'node:sqlite';

export function asD1(source: DatabaseSync): D1Database {
	return {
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
	} as unknown as D1Database;
}

export function inventedRegisters(): DatabaseSync {
	const store = new DatabaseSync(':memory:');
	store.exec(readFileSync(new URL('./fixtures/register.sql', import.meta.url), 'utf8'));
	return store;
}
