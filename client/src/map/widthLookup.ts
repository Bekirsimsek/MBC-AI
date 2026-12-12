import { SIDEWALK_DERIVED_SOURCE, type LineString } from '@urban2053/shared';
import type { StreetWidths } from '../api';

export type WidthLookup = { status: 'idle' | 'loading' } | { status: 'done'; value: StreetWidths } | { status: 'failed'; message: string };

/** Geometry extras from the map lookup: the building-to-building line and the sidewalk width read from OSM. */
export function mapExtras(lookup: WidthLookup): { estimated_road_section?: LineString; map_sidewalk?: { width_m: number; from: 'osm_tag' | 'derived' } } {
  if (lookup.status !== 'done') return {};
  const { road, street } = lookup.value;
  return {
    ...(road ? { estimated_road_section: road.section } : {}),
    ...(street.sidewalk_m ? { map_sidewalk: { width_m: street.sidewalk_m, from: street.sidewalk_source === SIDEWALK_DERIVED_SOURCE ? 'derived' as const : 'osm_tag' as const } } : {}),
  };
}
