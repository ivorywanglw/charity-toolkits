import { guidance } from '#lib/guidance/guidance.server.js';

export function load() {
	return {
		fetchedOn: guidance.fetched_at.slice(0, 10),
		sources: guidance.sources
			.map(({ title, url, public_updated_at }) => ({
				title,
				url,
				updatedOn: public_updated_at.slice(0, 10)
			}))
			.sort((a, b) => b.updatedOn.localeCompare(a.updatedOn))
	};
}
