import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { draftSummary, type SummaryCharity } from '#lib/server/draft-summary.js';

const MAX_CHARITIES = 6;
const text = (value: unknown, max: number) =>
	typeof value === 'string' ? value.trim().slice(0, max) : '';
const number = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

function readCharity(raw: unknown): SummaryCharity[] {
	if (!raw || typeof raw !== 'object') return [];
	const c = raw as Record<string, unknown>;
	const name = text(c.name, 200);
	if (!name) return [];
	return [
		{
			name,
			purpose: text(c.purpose, 1000),
			income: number(c.income),
			miles: number(c.miles),
			sharedServices: text(c.sharedServices, 300)
		}
	];
}

export async function POST({ request, url }: { request: Request; url: URL }) {
	const headers = { 'cache-control': 'no-store' };
	const origin = request.headers.get('origin');
	if (origin && origin !== url.origin)
		return json({ error: 'Open this from the toolkit.' }, { status: 403, headers });
	const raw = await request.text();
	if (raw.length > 20_000)
		return json({ error: 'The request is too large.' }, { status: 413, headers });
	let body: Record<string, unknown>;
	try {
		body = Object(JSON.parse(raw));
	} catch {
		return json({ error: 'Provide a JSON request.' }, { status: 400, headers });
	}
	const charities = Array.isArray(body.charities)
		? body.charities.slice(0, MAX_CHARITIES).flatMap(readCharity)
		: [];
	if (!charities.length)
		return json({ error: 'Add a charity to your shortlist first.' }, { status: 400, headers });
	return json(
		await draftSummary(
			{ issue: text(body.issue, 200), you: text(body.you, 200), charities },
			env.DB as D1Database | undefined
		),
		{ headers }
	);
}
