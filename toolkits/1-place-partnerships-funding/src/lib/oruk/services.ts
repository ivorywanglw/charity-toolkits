/**
 * Reads Open Referral UK v3 service feeds into the few fields signposting needs.
 *
 * Publishers fill in optional fields unevenly, so nothing here is assumed: a missing field stays
 * null and is listed in `missing`. Named contact people and assurer emails are never kept.
 */

export type ServiceLocation = { lat: number; lng: number; label: string };

export type ServiceRecord = {
	id: string;
	name: string;
	organisation: string | null;
	description: string;
	status: 'active' | 'temporarily closed';
	/** A notice from the publisher, such as a pause in referrals. */
	alert: string | null;
	phone: string | null;
	email: string | null;
	url: string | null;
	who: string | null;
	cost: string | null;
	when: string | null;
	areas: string[];
	locations: ServiceLocation[];
	/** Date the publisher says it last confirmed the details (YYYY-MM-DD). */
	assuredOn: string | null;
	/** Date the record last changed, which does not mean anyone checked it. */
	modifiedOn: string | null;
	/** Fields people need that the publisher left out. */
	missing: string[];
};

export type ServicePage = {
	services: ServiceRecord[];
	page: number;
	/** Null when the feed gives only a link to the next page. */
	totalPages: number | null;
	totalItems: number | null;
	/** Records left out, and why. */
	skipped: { noContact: number; closed: number; unreadable: number };
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);

/** Plain text on one line. Feeds sometimes carry HTML. */
function text(value: unknown, max = 600): string | null {
	if (typeof value !== 'string') return null;
	const plain = value
		.replace(/<[^>]*>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
		.trim();
	return plain ? plain.slice(0, max) : null;
}

function webUrl(value: unknown): string | null {
	if (typeof value !== 'string' || !value.trim()) return null;
	try {
		const url = new URL(/^[a-z]+:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
	} catch {
		return null;
	}
}

function email(value: unknown): string | null {
	const found = text(value, 254);
	return found && /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(found) ? found : null;
}

function day(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const found = /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0];
	return found && Number.isFinite(Date.parse(found)) ? found : null;
}

function phoneOf(...sources: unknown[]): string | null {
	for (const phone of sources.flatMap(objects)) {
		const number = text(phone.number, 40)?.replace(/^"|"$/g, '');
		if (number && /\d{3}/.test(number)) return number;
	}
	return null;
}

function ages(min: unknown, max: unknown): string | null {
	const low = typeof min === 'number' && min > 0 ? min : null;
	const high = typeof max === 'number' && max > 0 && max < 120 ? max : null;
	if (low !== null && high !== null) return `Ages ${low} to ${high}`;
	if (low !== null) return `Ages ${low} and over`;
	return high !== null ? `Up to age ${high}` : null;
}

function costOf(service: Json): string | null {
	const stated = text(service.fees_description, 200) ?? text(service.fees, 200);
	if (stated) return stated;
	const [option] = objects(service.cost_options);
	if (!option) return null;
	const amount = typeof option.amount === 'number' ? option.amount : null;
	const label = text(option.option, 100);
	if (amount === 0) return 'Listed as free';
	const price = amount === null ? null : `£${amount.toFixed(2)}`;
	return [price, text(option.amount_description, 100), label].filter(Boolean).join(', ') || null;
}

function locationOf(entry: Json): ServiceLocation | null {
	const location = isObject(entry.location) ? entry.location : entry;
	const lat = Number(location.latitude);
	const lng = Number(location.longitude);
	// 0,0 is how some systems export "not known".
	if (!location.latitude || !location.longitude || !Number.isFinite(lat) || !Number.isFinite(lng))
		return null;
	if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
	const [address] = objects(location.addresses);
	const label = [text(location.name, 120), text(address?.city, 60), text(address?.postal_code, 12)]
		.filter(Boolean)
		.join(', ');
	return { lat, lng, label: label || 'Service location' };
}

type Read = ServiceRecord | 'no-contact' | 'closed' | 'unreadable';

export function readService(raw: unknown): Read {
	if (!isObject(raw)) return 'unreadable';
	const id = text(raw.id, 200);
	const name = text(raw.name, 200);
	if (!id || !name) return 'unreadable';
	const status = text(raw.status, 40)?.toLowerCase() ?? 'active';
	if (status === 'inactive' || status === 'defunct') return 'closed';
	const organisation = isObject(raw.organization) ? raw.organization : {};
	const places = objects(raw.service_at_locations);
	const phone = phoneOf(raw.phones, ...places.map((p) => p.phones), organisation.phones);
	const contactEmail = email(raw.email) ?? email(organisation.email);
	const url = webUrl(raw.url) ?? webUrl(organisation.website);
	if (!phone && !contactEmail && !url) return 'no-contact';

	const schedules = [...objects(raw.schedules), ...places.flatMap((p) => objects(p.schedules))];
	const record: ServiceRecord = {
		id,
		name,
		organisation: text(organisation.name, 200),
		description: text(raw.description, 900) ?? '',
		status: status === 'temporarily closed' ? status : 'active',
		alert: text(raw.alert, 300),
		phone,
		email: contactEmail,
		url,
		who: text(raw.eligibility_description, 300) ?? ages(raw.minimum_age, raw.maximum_age),
		cost: costOf(raw),
		when: schedules.map((s) => text(s.description, 200)).find(Boolean) ?? null,
		areas: objects(raw.service_areas)
			.map((a) => text(a.name, 80))
			.filter((a): a is string => a !== null)
			.slice(0, 8),
		locations: places.map(locationOf).filter((l): l is ServiceLocation => l !== null),
		assuredOn: day(raw.assured_date),
		modifiedOn: day(raw.last_modified),
		missing: []
	};
	if (!record.locations.length && !record.areas.length) record.missing.push('where it runs');
	if (!record.cost) record.missing.push('cost');
	if (!record.who) record.missing.push('who it is for');
	if (!record.when) record.missing.push('opening times');
	return record;
}

/** One page of a feed, a bare list of services, or a single service. */
export function readServicePage(raw: unknown): ServicePage {
	let entries: unknown[];
	let envelope: Json = {};
	if (Array.isArray(raw)) entries = raw;
	else if (isObject(raw) && Array.isArray(raw.contents)) {
		entries = raw.contents;
		envelope = raw;
	} else if (isObject(raw) && 'id' in raw && 'name' in raw) entries = [raw];
	else throw new Error('This is not an Open Referral UK v3 list of services.');

	const services: ServiceRecord[] = [];
	const seen = new Set<string>();
	const skipped = { noContact: 0, closed: 0, unreadable: 0 };
	for (const entry of entries) {
		const read = readService(entry);
		if (read === 'no-contact') skipped.noContact++;
		else if (read === 'closed') skipped.closed++;
		else if (read === 'unreadable') skipped.unreadable++;
		// Some feeds list a service twice. The first one stands.
		else if (!seen.has(read.id)) {
			seen.add(read.id);
			services.push(read);
		}
	}
	const whole = (value: unknown, fallback: number) => {
		const n = Number(value);
		return value != null && Number.isInteger(n) && n >= 0 ? n : fallback;
	};
	// A feed with a next link counts this page as the whole list, so its totals mean nothing.
	const linked = typeof envelope.nextUrl === 'string' && entries.length > 0;
	return {
		services,
		page: whole(envelope.page_number, 1),
		totalPages: linked ? null : whole(envelope.total_pages, 1),
		totalItems: linked ? null : whole(envelope.total_items, entries.length),
		skipped
	};
}
