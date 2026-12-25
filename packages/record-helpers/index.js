/** A random UUID. Browsers offer crypto.randomUUID only over HTTPS, and a charity may host this without. */
export function newId() {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** The limit on the first part keeps a long text without spaces quick to check. */
const EMAIL = /[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}/i;
/** UK numbers: 0, 0044 or +44, then nine or ten more digits with any spacing. */
const PHONE = /(?:\+44|\b0044|\b0)(?:[\s().-]*\d){9,10}\b/;
const TITLE = /\b(mr|mrs|miss|ms|mx|dr|prof|rev|sir|dame|cllr)\b\.?\s+(\p{L}+)/giu;
const DATE = /\b(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/g;
/** Words after MS (Microsoft), DR (disaster recovery) and MX (mail) that are IT and not a surname. */
const IT_WORDS = new Set(
	(
		'access azure defender dynamics edge entra excel exchange forms intune office onedrive onenote ' +
		'outlook planner powerpoint project publisher server sharepoint sql teams visio windows word ' +
		'and coordinator copy environment exercise lead manager plan plans planning policy record records recovery rpo rto site test ' +
		'tests testing'
	).split(' '),
);
const isCapitals = (word) => word === word.toUpperCase();

/** A title and then a name: “Dr Jane”, “MR SMITH” or “mr smith”, but not “MS Teams” or “DR Lead”. */
function hasTitledName(text) {
	return [...text.matchAll(TITLE)].some(([, title = '', next = '']) => {
		if (/^mrs?$/i.test(title)) return true;
		if (/^(ms|dr|mx)$/i.test(title)) {
			if (IT_WORDS.has(next.toLowerCase())) return false;
			// “DR Drill” is no person. This also lets “DR Smith” through.
			if (isCapitals(title)) return isCapitals(next);
		}
		// In small letters, “miss” is nearly always the verb.
		return title !== 'miss' && /^\p{Lu}/u.test(next);
	});
}

/**
 * Catches the plainest personal details in text that should name a role. It cannot
 * recognise a name on its own, so the forms also say "a role, not a name".
 */
export function personalDataIn(text) {
	if (EMAIL.test(text)) return 'an email address';
	if (PHONE.test(text.replace(DATE, 'date'))) return 'a phone number';
	if (hasTitledName(text)) return 'a person’s name';
	return null;
}

const checksumOf = (content) =>
	[...JSON.stringify(content)].reduce((sum, char) => (Math.imul(sum, 31) + char.codePointAt(0)) | 0, 0);

/** What to write in a saved copy, so that `isUnedited` can tell later whether somebody changed it. */
export function withChecksum(content) {
	const plain = JSON.parse(JSON.stringify(content));
	return { ...plain, checksum: checksumOf(plain) };
}

/** False if a saved copy was edited, or has no checksum. The layout of the file does not matter. */
export function isUnedited({ checksum, ...content }) {
	return checksum === checksumOf(content);
}
