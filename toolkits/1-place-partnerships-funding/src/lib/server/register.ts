/**
 * Every charity on the three UK registers, from the app's own database. `scripts/data/load_register.py`
 * fills it. Nothing here calls another service, and nothing names a trustee.
 */
export const REGISTERS = {
	ew: {
		name: 'the register for England and Wales',
		regulator: 'Charity Commission for England and Wales',
		countries: ['England', 'Wales'],
		offset: 0
	},
	sc: {
		name: 'the Scottish Charity Register',
		regulator: 'Scottish Charity Regulator',
		countries: ['Scotland'],
		offset: 1_000_000_000
	},
	ni: {
		name: 'the register for Northern Ireland',
		regulator: 'Charity Commission for Northern Ireland',
		countries: ['Northern Ireland'],
		offset: 2_000_000_000
	}
} as const;

export type Register = keyof typeof REGISTERS;

export type RegisterCharity = {
	/** `ew/1164883`, `sc/SC012345` or `ni/100123`. */
	id: string;
	register: Register;
	number: string;
	name: string;
	status: 'registered' | 'removed';
	removedOn: string | null;
	/** "insolvent", "in administration" or both, as the register says. Only England and Wales says. */
	warning: string | null;
	/** Null when the charity has published no income. Never zero for "not known". */
	income: number | null;
	accountsTo: string | null;
	purpose: string | null;
	whoHelps: string[];
	whatDoes: string[];
	howWorks: string[];
	website: string | null;
	postcode: string | null;
	area: string | null;
	lat: number | null;
	lng: number | null;
	/** Its page on the regulator's own site. */
	href: string;
	/** The date of the register file that these facts came from. */
	asOf: string;
	/** From the point that was searched for. */
	miles: number | null;
};

type Row = {
	id: number;
	name: string;
	status: 'registered' | 'removed';
	removed_on: string | null;
	warning: string | null;
	income: number | null;
	accounts_to: string | null;
	purpose: string | null;
	who: string | null;
	what: string | null;
	how: string | null;
	website: string | null;
	postcode: string | null;
	area: string | null;
	lat: number | null;
	lng: number | null;
	page: number | null;
	square_miles?: number | null;
};

export type ActiveRegister = {
	table: string;
	registers: Partial<Record<Register, { as_of: string; registered: number; removed: number }>>;
};

/** The copy in use, or null when nobody has loaded one. */
export async function activeRegister(db: D1Database | undefined): Promise<ActiveRegister | null> {
	if (!db) return null;
	let stored: { value: string } | null;
	try {
		stored = await db.prepare("SELECT value FROM register_meta WHERE key = 'active'").first();
	} catch (error) {
		if (String(error).includes('no such table')) return null;
		throw error;
	}
	const active = stored && (JSON.parse(stored.value) as ActiveRegister);
	if (active && !/^register_[a-f0-9]{16}$/.test(active.table))
		throw new Error('Invalid register table.');
	return active;
}

/** `1164883`, `SC012345` or `100123`. */
const written = (register: Register, digits: string) =>
	register === 'sc' ? `SC${digits.padStart(6, '0')}` : digits;

const registerOf = (id: number): Register =>
	id >= REGISTERS.ni.offset ? 'ni' : id >= REGISTERS.sc.offset ? 'sc' : 'ew';

/** The regulator's own page. Its main address needs a page number that only our copy gives, so without one the charity number is used. */
function official(register: Register, number: string, page: number | null): string {
	if (register === 'sc')
		return `https://www.oscr.org.uk/about-charities/search-the-register/charity-details/?number=${number}`;
	if (register === 'ni')
		return `https://www.charitycommissionni.org.uk/charity-search/charity-details-page/?regId=${number}&subId=0`;
	const site = 'https://register-of-charities.charitycommission.gov.uk';
	return page === null
		? `${site}/charity-details/?regid=${number}&subid=0`
		: `${site}/en/charity-search/-/charity-details/${page}`;
}

const list = (options: string | null) => options?.split('|') ?? [];

function charity(row: Row, active: ActiveRegister): RegisterCharity {
	const register = registerOf(row.id);
	const number = written(register, String(row.id - REGISTERS[register].offset));
	return {
		id: `${register}/${number}`,
		register,
		number,
		name: row.name,
		status: row.status,
		removedOn: row.removed_on,
		warning: row.warning,
		income: row.income,
		accountsTo: row.accounts_to,
		purpose: row.purpose,
		whoHelps: list(row.who),
		whatDoes: list(row.what),
		howWorks: list(row.how),
		website: row.website,
		postcode: row.postcode,
		area: row.area,
		lat: row.lat,
		lng: row.lng,
		href: official(register, number, row.page),
		asOf: active.registers[register]!.as_of,
		miles: row.square_miles == null ? null : Math.sqrt(row.square_miles)
	};
}

/** Null when the register has no such number. */
export async function findCharity(
	db: D1Database,
	active: ActiveRegister,
	register: Register,
	number: string
): Promise<RegisterCharity | null> {
	const digits = Number(number.replace(/\D/g, ''));
	if (!digits || !active.registers[register]) return null;
	const row = await db
		.prepare(`SELECT * FROM ${active.table} WHERE id = ?`)
		.bind(REGISTERS[register].offset + digits)
		.first<Row>();
	return row && charity(row, active);
}

/**
 * Where a link to a charity leads, or null when there is no such charity. Links on the map must work
 * before anyone has loaded a register, so without a copy the number is taken as it is.
 */
export async function regulatorPage(
	db: D1Database | undefined,
	register: string,
	number: string
): Promise<string | null> {
	if (!Object.hasOwn(REGISTERS, register)) return null;
	const known = register as Register;
	const digits = (known === 'sc' ? /^(?:SC)?0*([1-9]\d{0,5})$/i : /^0*([1-9]\d{0,7})$/).exec(
		number
	)?.[1];
	if (!digits) return null;
	const active = await activeRegister(db);
	if (!active?.registers[known]) return official(known, written(known, digits), null);
	return (await findCharity(db!, active, known, digits))?.href ?? null;
}

export type RegisterSearch = {
	register: Register;
	/** Words to look for in names, descriptions and what charities say they do. */
	words: string[];
	/** Every word, or the closest matches to any of them. */
	match: 'all' | 'any';
	/** Without `miles`, distances are worked out but leave nobody out. */
	near?: { lat: number; lng: number; miles: number | null } | null;
	incomeMin?: number | null;
	incomeMax?: number | null;
	hasWebsite?: boolean;
	hasAccounts?: boolean;
	/** ISO date. */
	registeredSince?: string | null;
	/** What comes first among all that fit: the closest match for the words (the default), the nearest, or the largest income. */
	sort?: 'match' | 'distance' | 'income';
	limit: number;
};

const MILES_PER_DEGREE = 69.09;

/** Registered charities only. Without words, the closest match is the nearest charity. */
export async function searchRegister(
	db: D1Database,
	active: ActiveRegister,
	search: RegisterSearch
): Promise<{ charities: RegisterCharity[]; total: number }> {
	const { near } = search;
	const words = search.words
		.map((word) => word.replace(/[^\p{L}\p{N}]+/gu, ''))
		.filter(Boolean)
		.slice(0, 12);
	if (!active.registers[search.register] || (!words.length && !near))
		return { charities: [], total: 0 };

	const { table } = active;
	const from = REGISTERS[search.register].offset;
	const where: string[] = [];
	const values: (string | number)[] = [];
	const must = (condition: string, ...bound: (string | number)[]) => {
		where.push(condition);
		values.push(...bound);
	};

	let distance = 'NULL';
	if (near) {
		const east = MILES_PER_DEGREE * Math.cos((near.lat * Math.PI) / 180);
		const y = `(c.lat - ${Number(near.lat)}) * ${MILES_PER_DEGREE}`;
		const x = `(c.lng - ${Number(near.lng)}) * ${east}`;
		distance = `(${y}) * (${y}) + (${x}) * (${x})`;
		if (near.miles !== null) {
			const degrees = near.miles / MILES_PER_DEGREE;
			must('c.lat BETWEEN ? AND ?', near.lat - degrees, near.lat + degrees);
			must(`${distance} <= ?`, near.miles ** 2);
		}
	}
	if (words.length)
		must(
			`${table}_text MATCH ?`,
			words.map((word) => `"${word}"`).join(search.match === 'all' ? ' AND ' : ' OR ')
		);
	must("c.status = 'registered'");
	must('c.id BETWEEN ? AND ?', from + 1, from + 999_999_999);
	if (search.incomeMin != null) must('c.income >= ?', search.incomeMin);
	if (search.incomeMax != null) must('c.income <= ?', search.incomeMax);
	if (search.hasWebsite) must('c.website IS NOT NULL');
	if (search.hasAccounts) must('c.accounts_to IS NOT NULL');
	if (search.registeredSince) must('c.registered_on >= ?', search.registeredSince);

	const source = words.length
		? `${table}_text JOIN ${table} c ON c.id = ${table}_text.rowid`
		: `${table} c`;
	const filter = `FROM ${source} WHERE ${where.join(' AND ')}`;
	const nearest = 'square_miles IS NULL, square_miles';
	// A word in the name says more than one in the description, and both say more than a ticked box.
	const match = words.length ? `bm25(${table}_text, 4, 2, 1, 1)` : nearest;
	const first =
		search.sort === 'income'
			? 'c.income IS NULL, c.income DESC, '
			: search.sort === 'distance' && near
				? `${nearest}, `
				: '';
	const order = `${first}${match}, c.id`;
	const [found, counted] = await Promise.all([
		db
			.prepare(`SELECT c.*, ${distance} AS square_miles ${filter} ORDER BY ${order} LIMIT ?`)
			.bind(...values, search.limit)
			.all<Row>(),
		db
			.prepare(`SELECT count(*) AS total ${filter}`)
			.bind(...values)
			.first<{ total: number }>()
	]);
	return {
		charities: found.results.map((row) => charity(row, active)),
		total: counted?.total ?? 0
	};
}
