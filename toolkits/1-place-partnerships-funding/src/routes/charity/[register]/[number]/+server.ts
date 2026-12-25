/** Sends someone from a charity's number to its page on the regulator's own site. */
import { error, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { REGISTERS, activeRegister, findCharity, type Register } from '#lib/server/register.js';

const OFFICIAL = [
	'https://register-of-charities.charitycommission.gov.uk', 'https://www.oscr.org.uk', 'https://www.charitycommissionni.org.uk'
];

export async function GET({ params }: { params: { register: string; number: string } }) {
	const db = env.DB as D1Database | undefined;
	const active = await activeRegister(db);
	if (!active) error(503, 'This copy of the app has no charity register yet.');
	const known = Object.hasOwn(REGISTERS, params.register);
	const charity = known ? await findCharity(db!, active, params.register as Register, params.number) : null;
	if (!charity) error(404, 'No charity register that we hold has this number.');
	redirect(303, charity.href, { external: OFFICIAL });
}
