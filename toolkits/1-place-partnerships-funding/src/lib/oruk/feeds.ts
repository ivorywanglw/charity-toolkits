import type { ServiceRecord } from './services.ts';

/**
 * Open Referral UK v3 feeds listed as passing on the national dashboard on 25 December 2026:
 * https://www.openreferraluk.org/developers/dashboard
 * The server only ever fetches addresses in this list.
 */
export type ServiceFeed = {
	id: string;
	name: string;
	covers: string;
	baseUrl: string;
	/** Query parameter that searches the text. Feeds differ, and ignore ones they do not know. */
	searchParam: 'text' | 'q' | null;
	/** Who publishes the listings. */
	publisher: string;
	/** The publisher's own shared address for corrections. Null when it gives none. */
	reportTo: string | null;
};

export const FEEDS_CHECKED_ON = '2026-12-25';

export const SERVICE_FEEDS: ServiceFeed[] = [
	{
		id: 'open-sessions',
		name: 'Open Sessions',
		covers: 'Sport and activity sessions, UK-wide',
		baseUrl: 'https://opensessions.io/api/rpde/OpenReferralFeed',
		searchParam: null,
		publisher: 'London Sport',
		// https://londonsport.org/contact/
		reportTo: 'info@londonsport.org'
	},
	{
		id: 'shropshire',
		name: 'Shropshire Council',
		covers: 'Shropshire',
		baseUrl: 'https://shropshire.openplace.directory/o/OpenReferralService/v3',
		searchParam: 'text',
		publisher: 'Shropshire Council',
		// https://directory.shropshire.gov.uk/contact-us/ asks for changes to a listing here.
		reportTo: 'directory@shropshire.gov.uk'
	},
	{
		id: 'dorset',
		name: 'Community Action Network',
		covers: 'Dorset',
		baseUrl: 'https://dorset.localplacedirectory.org.uk/aggregator',
		searchParam: null,
		publisher: 'Community Action Network',
		// The feed gives this shared address as the one that checked each record.
		reportTo: 'servicefinder@can100.org'
	},
	{
		id: 'nuneaton-bedworth',
		name: 'Nuneaton and Bedworth Primary Care Networks',
		covers: 'Nuneaton and Bedworth',
		baseUrl: 'https://www.riviam.directory/nbpcn/api',
		searchParam: 'q',
		publisher: 'Nuneaton and Bedworth Primary Care Networks',
		// Neither the feed nor https://www.riviam.directory/nbpcn gives an address.
		reportTo: null
	}
];

/**
 * Opens the person's own email program. This toolkit sees neither them nor the report. The email
 * names the directory, because some of these inboxes serve a whole organisation.
 */
export function reportLink(
	{ name: directory, baseUrl, reportTo }: Pick<ServiceFeed, 'name' | 'baseUrl' | 'reportTo'>,
	listing?: Pick<ServiceRecord, 'name' | 'id' | 'organisation'>
): string | null {
	if (!reportTo) return null;
	const subject = `${directory}: problem with ${listing ? `the listing “${listing.name}”` : 'a listing'}`;
	const facts = [
		`Directory: ${directory} (${new URL(baseUrl).hostname})`,
		`Listing: ${listing?.name ?? ''}`,
		listing?.organisation && `Organisation: ${listing.organisation}`,
		listing && `Record: ${listing.id}`
	].filter(Boolean);
	const body = `${facts.join('\n')}\n\nWhat is wrong with it:\n`;
	return `mailto:${reportTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
