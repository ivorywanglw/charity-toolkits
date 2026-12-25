/** Services with a published location, as map points. */
import type { ServiceFeed } from '#lib/oruk/feeds.js';
import type { ServiceRecord } from '#lib/oruk/services.js';
import { MARKS } from '#lib/place/shell/marks.js';
import type { PointLayer } from '#lib/place/types.js';

export const SERVICES_OWNER = 'services';

export type ServiceSource = { name: string; url: string; readOn: string };

export const sourceOfFeed = (feed: ServiceFeed, readOn: string): ServiceSource => ({
	name: feed.name,
	url: feed.baseUrl,
	readOn
});

export function serviceLayer(services: ServiceRecord[], source: ServiceSource): PointLayer | null {
	const points = services
		.filter((s) => s.status !== 'closed')
		.flatMap((service) =>
			service.locations.map((location, i) => ({
				id: `${service.id}:${i}`,
				lat: location.lat,
				lng: location.lng,
				label: service.name,
				category: 'Service',
				detail: [service.organisation, location.label].filter(Boolean).join(', '),
				href: service.url ?? undefined
			}))
		);
	if (!points.length) return null;
	return {
		id: `${SERVICES_OWNER}:points`,
		title: `Services listed by ${source.name}`,
		kind: 'points',
		order: 45,
		points,
		cluster: true,
		key: [MARKS.service],
		colorByCategory: { Service: MARKS.service.color },
		legend: [{ ...MARKS.service, swatch: 'point' }],
		caveat: 'Check with the provider before you send anyone.',
		provenance: {
			source_id: `oruk:${source.name}`,
			title: `Open Referral UK service list: ${source.name}`,
			publisher: source.name,
			source_url: source.url,
			licence: 'Licence not stated in the feed',
			attribution: '',
			retrieved_at: source.readOn,
			as_of: source.readOn,
			resolution: 'service location',
			evidence_type: 'directory_listing'
		}
	};
}
