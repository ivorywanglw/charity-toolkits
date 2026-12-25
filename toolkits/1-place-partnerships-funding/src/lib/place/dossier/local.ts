/**
 * Who is in the clicked area: charities registered at an address there, how many say they work in
 * its borough, and the activity sessions listed there. All from the bundled London files.
 */
import type { Geometry, Position } from 'geojson';
import { BOUNDARY_LEVELS } from '../shell/boundary.js';
import { loadGeoJson } from '../shell/geo.js';
import { publishedLayers } from '../registry.js';
import {
	getBoroughProvision,
	getCharitiesInBorough,
	provenance as charitySources,
	type CharitySummary
} from '../real/charities.js';
import { loadServices, provenance as serviceSources, type Service } from '../real/services.js';
import type { Provenance, SelectedArea } from '../types.js';
import { boroughForArea } from './data.js';

export type AreaLocal = {
	borough: { code: string; name: string };
	/** Registered at an address in the area. That is not where they work. */
	charities: CharitySummary[];
	/** Charities that told the regulator they work in this borough. */
	workInBorough: { local: number; all: number } | null;
	services: Service[];
	/** Day the session list was copied. */
	servicesReadOn: string | null;
	sources: Provenance[];
};

type Ring = Position[];

function inRing([x, y]: Position, ring: Ring): boolean {
	let inside = false;
	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];
		if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
	}
	return inside;
}

/** The first ring of a polygon is its edge and the others are holes. */
export function contains(geometry: Geometry, lat: number, lng: number): boolean {
	const polygons: Ring[][] =
		geometry.type === 'Polygon'
			? [geometry.coordinates]
			: geometry.type === 'MultiPolygon'
				? geometry.coordinates
				: [];
	return polygons.some(
		([edge, ...holes]) =>
			inRing([lng, lat], edge) && !holes.some((hole) => inRing([lng, lat], hole))
	);
}

async function geometryOf(area: SelectedArea): Promise<Geometry> {
	const id = BOUNDARY_LEVELS.find((l) => l.id === area.level)?.manifest ?? 'london-msoa-2021';
	const entry = publishedLayers.find((l) => l.id === id);
	const shape =
		entry &&
		(await loadGeoJson(entry.url)).features.find(
			(f) => f.properties?.[entry.feature_id_property] === area.code
		);
	if (!shape) throw new Error(`No boundary for ${area.code}`);
	return shape.geometry;
}

/** Null when the area is not in London, where we hold no such lists. */
export async function getAreaLocal(
	area: SelectedArea,
	fetchFn: typeof fetch = fetch
): Promise<AreaLocal | null> {
	const placed = await boroughForArea(area, fetchFn);
	if (!placed) return null;
	const { borough } = placed;
	const [registered, provision, sessions, shape, fromCharities, fromServices] = await Promise.all([
		getCharitiesInBorough(borough.code, fetchFn),
		getBoroughProvision(null, fetchFn),
		loadServices(fetchFn),
		placed.level === 'borough' ? null : geometryOf(area),
		charitySources(fetchFn),
		serviceSources(fetchFn)
	]);
	const here = (p: { lat: number | null; lng: number | null }) =>
		!shape || (p.lat !== null && p.lng !== null && contains(shape, p.lat, p.lng));
	const works = provision.find((p) => p.borough === borough.code);
	return {
		borough,
		charities: registered.filter(here),
		workInBorough: works ? { local: works.local, all: works.all } : null,
		services: sessions.services.filter((s) => s.borough_code === borough.code && here(s)),
		servicesReadOn: sessions.retrieved_at,
		sources: [...fromCharities, ...fromServices].filter(
			(p) => p.evidence_type !== 'reference_geography'
		)
	};
}

/** Charities the person's own search found come first, then by name. */
export function searchFirst(
	charities: CharitySummary[],
	found: ReadonlySet<string>
): CharitySummary[] {
	return [...charities].sort(
		(a, b) =>
			Number(found.has(b.number)) - Number(found.has(a.number)) ||
			a.name.localeCompare(b.name, 'en-GB')
	);
}
