export interface GuidanceSource {
	key: string;
	title: string;
	url: string;
	public_updated_at: string;
}

export interface GuidanceSection {
	/** `<source key>#<GOV.UK heading anchor>` */
	id: string;
	source: string;
	heading: string;
	parent: string | null;
	title: string;
	url: string;
	/** Light markdown: paragraphs, "- " list items and whole-line **headings**. */
	text: string;
}

export interface Guidance {
	fetched_at: string;
	licence: string;
	jurisdiction: string;
	sources: GuidanceSource[];
	sections: GuidanceSection[];
}
