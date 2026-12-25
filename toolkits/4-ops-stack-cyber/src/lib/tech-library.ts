import data from './data/tech-library.json';

export type FunctionId =
	| 'email'
	| 'documents'
	| 'files'
	| 'video'
	| 'chat'
	| 'newsletter'
	| 'crm'
	| 'accounts'
	| 'forms'
	| 'design'
	| 'tasks'
	| 'events'
	| 'website'
	| 'passwords'
	| 'other';

export interface CharityOffer {
	/** confirmed: the seller's page states it. ask: a scheme exists but details are not published. */
	status: 'confirmed' | 'ask' | 'none-found';
	summary: string;
	url: string;
	/** ISO date somebody last read the seller's page. */
	checked: string;
}

export interface LibraryTool {
	id: string;
	name: string;
	aliases: string[];
	/** The main job people buy it for. */
	job: FunctionId;
	/** Other jobs it usually covers. Plans differ, so treat this as a prompt to check. */
	alsoIncludes: FunctionId[];
	/** Null means nobody has looked yet. */
	charityOffer: CharityOffer | null;
}

/** What one charity says about a tool it uses. The feed has none yet: see docs/tech-library.md. */
export interface PeerReport {
	tool: string;
	incomeBand: 'under-10k' | '10k-100k' | '100k-1m' | '1m-10m' | 'over-10m';
	yearlySpendBand: 'free' | 'under-100' | '100-500' | '500-2000' | 'over-2000';
	discountFrom: string | null;
	dataStoredIn: string | null;
	goodFor: string;
	watchOutFor: string;
	reported: string;
}

export interface TechLibrary {
	format: 'charity-tech-library/0.1';
	updated: string;
	functions: { id: FunctionId; label: string }[];
	tools: LibraryTool[];
	peerReports: PeerReport[];
}

export const library = data as TechLibrary;

const labels = new Map<string, string>(library.functions.map((f) => [f.id, f.label]));

export function isFunctionId(value: unknown): value is FunctionId {
	return typeof value === 'string' && labels.has(value);
}

export function functionLabel(id: FunctionId): string {
	return labels.get(id)!;
}

/** Ignores case, spaces and punctuation, so "Mail Chimp" and "mailchimp" match. */
function normalise(name: string): string {
	return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const byName = new Map(
	library.tools.flatMap((tool) =>
		[tool.name, ...tool.aliases].map((name) => [normalise(name), tool] as const),
	),
);

export function findTool(name: string): LibraryTool | undefined {
	return byName.get(normalise(name));
}
