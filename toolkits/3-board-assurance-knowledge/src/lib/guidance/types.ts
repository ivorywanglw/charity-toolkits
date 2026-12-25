export interface GuidanceSource {
	key: string;
	title: string;
	url: string;
	public_updated_at: string;
	/** Whether the page says that "must" means the law and "should" means good practice. */
	defines_must_should: boolean;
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
	/** Links in the section. The text drops lines that were only a link, such as "Read more about…". */
	links?: { text: string; url: string }[];
	/** Our notes, for example where the page points to a section that does not exist. */
	notes?: { note: string; basis_url: string }[];
	/** The earlier section that most of this one repeats word for word. */
	repeats?: string;
}

export interface Guidance {
	fetched_at: string;
	licence: string;
	jurisdiction: string;
	sources: GuidanceSource[];
	sections: GuidanceSection[];
}
