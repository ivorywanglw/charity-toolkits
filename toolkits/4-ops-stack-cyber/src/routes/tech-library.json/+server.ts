import { json } from '@sveltejs/kit';
import { library } from '#lib/tech-library.ts';

export const prerender = true;
export const trailingSlash = 'never';

export function GET() {
	return json(library);
}
