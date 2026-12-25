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
};

export const FEEDS_CHECKED_ON = '2026-12-25';

export const SERVICE_FEEDS: ServiceFeed[] = [
	{
		id: 'open-sessions',
		name: 'Open Sessions',
		covers: 'Sport and activity sessions, UK-wide',
		baseUrl: 'https://opensessions.io/api/rpde/OpenReferralFeed',
		searchParam: null
	},
	{
		id: 'shropshire',
		name: 'Shropshire Council',
		covers: 'Shropshire',
		baseUrl: 'https://shropshire.openplace.directory/o/OpenReferralService/v3',
		searchParam: 'text'
	},
	{
		id: 'dorset',
		name: 'Community Action Network',
		covers: 'Dorset',
		baseUrl: 'https://dorset.localplacedirectory.org.uk/aggregator',
		searchParam: null
	},
	{
		id: 'nuneaton-bedworth',
		name: 'Nuneaton and Bedworth Primary Care Networks',
		covers: 'Nuneaton and Bedworth',
		baseUrl: 'https://www.riviam.directory/nbpcn/api',
		searchParam: 'q'
	}
];
