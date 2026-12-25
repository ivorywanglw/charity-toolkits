/**
 * Environment variables the app reads (SvelteKit 3). Server code imports them from
 * `$app/env/private`. Secrets live in Worker Environment / `.env.development.local`.
 */
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (description: string) => ({
	description,
	schema: (value: string | undefined) => value || undefined
});

export const variables = defineEnvVars({
	TAVILY_API_KEY: optional('Server-only key for live funding search at app.tavily.com.'),
	OPENROUTER_API_KEY: optional(
		'Server-only key for the optional partnership summary, from openrouter.ai.'
	),
	OPENROUTER_MODEL: {
		description: "Model to use, from openrouter.ai/models. Default 'openrouter/auto'.",
		schema: (value: string | undefined) => value || 'openrouter/auto'
	}
});
