/** Limits how often this copy calls a paid service, whoever is asking. */
const HOUR = 3_600_000;

/**
 * Counts one call and says whether it may go ahead. `name` keeps the counts of two services apart;
 * the first service that used this table has none.
 */
export async function withinHourlyCap(
	db: D1Database,
	name: string,
	limit: number,
	now: Date
): Promise<boolean> {
	const window = (time: number) => `${name}${new Date(time).toISOString().slice(0, 13)}`;
	await db
		.prepare(
			'CREATE TABLE IF NOT EXISTS funder_live_search_usage (window TEXT PRIMARY KEY, used INTEGER NOT NULL)'
		)
		.run();
	await db
		.prepare(
			'DELETE FROM funder_live_search_usage WHERE length(window) = ? AND window >= ? AND window < ?'
		)
		.bind(name.length + 13, name, window(now.getTime() - 24 * HOUR))
		.run();
	const allowed = await db
		.prepare(
			'INSERT INTO funder_live_search_usage(window, used) VALUES (?, 1) ON CONFLICT(window) DO UPDATE SET used = used + 1 WHERE used < ? RETURNING used'
		)
		.bind(window(now.getTime()), limit)
		.first();
	return Boolean(allowed);
}
