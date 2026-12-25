/** Sends someone from a charity's number to its page on the regulator's own site. */
import { error, redirect } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { regulatorPage } from '#lib/server/register.js';

const OFFICIAL = [
	'https://register-of-charities.charitycommission.gov.uk',
	'https://www.oscr.org.uk',
	'https://www.charitycommissionni.org.uk'
];

export async function GET({ params }: { params: { register: string; number: string } }) {
	const page = await regulatorPage(
		env.DB as D1Database | undefined,
		params.register,
		params.number
	);
	if (!page) error(404, 'No charity register has this number.');
	redirect(303, page, { external: OFFICIAL });
}
