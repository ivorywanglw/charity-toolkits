/** The London boundaries someone can click in the Area picture. */
import type { LayerManifestEntry } from '../manifest.js';
import { polygonLayerFromManifest } from '../manifest.js';
import { publishedLayers } from '../registry.js';
import type { PolygonLayer } from '../types.js';

export const SHELL_OWNER = 'shell';
/** Area sizes someone can choose to click on, largest first. */
export const BOUNDARY_LEVELS = [
	{ id: 'borough', label: 'Boroughs', manifest: 'london-boroughs-2021' },
	{ id: 'ward', label: 'Wards', manifest: 'london-wards-2026' },
	{ id: 'lsoa', label: 'Neighbourhoods (LSOA)', manifest: 'london-lsoa-2021' }
] as const;

/** Boundaries at the chosen level, or boroughs. Null when that level is not published. */
export function boundaryLayer(
	level: string | undefined,
	entries: LayerManifestEntry[] = publishedLayers
): PolygonLayer | null {
	const chosen = BOUNDARY_LEVELS.find((l) => l.id === level) ?? BOUNDARY_LEVELS[0];
	const entry = entries.find((e) => e.id === chosen.manifest && e.kind === 'polygon');
	if (!entry) return null;
	// Shading for boroughs answers clicks itself. Smaller areas must sit above it to be clickable.
	const above =
		chosen.id === 'borough' ? {} : { order: 60, style: { ...entry.style, fillOpacity: 0 } };
	return polygonLayerFromManifest(entry, {
		...above,
		id: `${SHELL_OWNER}:${entry.id}`,
		selectable: true,
		level: chosen.id
	});
}
