/**
 * Reads the National Living Wage from GOV.UK and writes src/data/reference/wage-rates.json.
 *
 *   pnpm update:rates           writes the file
 *   pnpm update:rates --check   changes nothing, and fails if GOV.UK now says something else
 *
 * New rates are announced around the Budget and start on 1 April. Run it once in between.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PAGE = 'https://www.gov.uk/national-minimum-wage-rates';
const API = 'https://www.gov.uk/api/content/national-minimum-wage-rates';
const FILE = fileURLToPath(new URL('../src/data/reference/wage-rates.json', import.meta.url));

export interface WageYear {
	/** First and last day the rate applies, as ISO dates. */
	from: string;
	to: string;
	/** Pounds an hour. */
	hourly: number;
	/** Who the full adult rate was for. The age has changed twice. */
	age: string;
}

/** Takes the first column of every table, which is the full adult rate. */
export function readRates(html: string): WageYear[] {
	if (!/rates change on 1 April every year/i.test(html)) {
		throw new Error('The page no longer says that rates change on 1 April every year.');
	}
	const years = [...html.matchAll(/<table>.*?<\/table>/gs)].flatMap(([table]) => {
		const age = words(/<th scope="col">(.*?)<\/th>/s.exec(table)?.[1]);
		const rows = [...table.matchAll(/<th scope="row">(.*?)<\/th>\s*<td>(.*?)<\/td>/gs)];
		return rows.map(([, period, rate]): WageYear => {
			const start = /^April (20\d\d)(?: to March (20\d\d))?$/.exec(words(period));
			const pounds = /^£(\d+(?:\.\d\d)?)$/.exec(words(rate));
			if (!start || !pounds || !/^\d\d and over$/.test(age)) {
				throw new Error(`Could not read “${words(period)}: ${words(rate)}” under “${age}”.`);
			}
			const year = Number(start[1]);
			if (start[2] && Number(start[2]) !== year + 1) {
				throw new Error(`“${words(period)}” is not one year.`);
			}
			return {
				from: `${year}-04-01`,
				to: `${year + 1}-03-31`,
				hourly: Number(pounds[1]),
				age
			};
		});
	});
	years.sort((a, b) => a.from.localeCompare(b.from));
	assertSensible(years);
	return years;
}

/** A page can be read without an error and still be read wrongly. */
function assertSensible(years: WageYear[]) {
	if (years.length < 2) throw new Error('Found fewer than two years of rates.');
	years.slice(1).forEach((year, i) => {
		const before = years[i]!;
		const name = year.from.slice(0, 4);
		if (Number(name) !== Number(before.from.slice(0, 4)) + 1) {
			throw new Error(`The years do not follow each other at ${name}.`);
		}
		const rise = year.hourly / before.hourly - 1;
		if (rise < 0 || rise > 0.2) {
			throw new Error(`£${before.hourly} to £${year.hourly} in ${name} is not a likely change.`);
		}
	});
}

function words(html = ''): string {
	return html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&nbsp;|&#160;|\s+/g, ' ')
		.replace(/&pound;|&#163;/g, '£')
		.trim();
}

async function main() {
	const reply = await fetch(API);
	if (!reply.ok) throw new Error(`GOV.UK answered ${reply.status}.`);
	const page = (await reply.json()) as { updated_at: string; details: { body: string } };
	const rates = readRates(page.details.body);

	if (process.argv.includes('--check')) {
		const kept = JSON.parse(readFileSync(FILE, 'utf8')) as { rates: WageYear[] };
		if (JSON.stringify(kept.rates) !== JSON.stringify(rates)) {
			throw new Error('GOV.UK has changed. Run pnpm update:rates and read the difference.');
		}
		console.log(`The ${rates.length} rates still match GOV.UK.`);
		return;
	}
	const source = {
		title: 'National Minimum Wage and National Living Wage rates',
		publisher: 'GOV.UK',
		url: PAGE,
		licence: 'Open Government Licence v3.0',
		updated: page.updated_at.slice(0, 10),
		read: new Date().toISOString().slice(0, 10)
	};
	writeFileSync(FILE, `${JSON.stringify({ source, rates }, null, '\t')}\n`);
	console.log(`Wrote ${rates.length} rates, ${rates[0]!.from} to ${rates.at(-1)!.to}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
