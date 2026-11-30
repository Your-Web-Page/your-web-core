/** Module for map (payload/seed/lib/map.ts). */
import type { MapLocation } from '../../../lib/maps/map.js';

/** The seeded shop pin for 44 Beach Grove Road Unit 3, Charlottetown. */
export const MAP_LOCATION: MapLocation = {
  latitude: 46.25610482817647,
  longitude: -63.15761984423365,
};

/** The shop's public map listings, written into the seeded Map block. */
export const GOOGLE_MAPS_PLACE_URL =
  'https://www.google.com/maps/place/Your+Seamstress+and+Embroidery/@46.2560529,-63.1601411,17z/data=!3m1!4b1!4m6!3m5!1s0x4b5fb78a8820efaf:0x499b6460dccc5b6f!8m2!3d46.2560529!4d-63.1575662!16s%2Fg%2F11x8ksz0qw?entry=ttu&g_ep=EgoyMDI2MTEyMy4wIKXMDSoASAFQAw%3D%3D';

/** Apple Maps place URL for the shop listing. */
export const APPLE_MAPS_PLACE_URL =
  'https://maps.apple.com/place?place-id=I4162EC0A7C3A4C4F&address=44+Beach+Grove+Rd%2C+Charlottetown+PE+C1E+1Y5%2C+Canada&coordinate=46.256023%2C-63.157605&name=Your+Seamstress&_provider=9902';

/** Seed helper for the initial Map block value; runtime links come from the block. */
export function googleMapsUrl(location: MapLocation) {
  const { latitude, longitude } = location;
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

/** Build a Google Maps search URL for a street address. */
export function googleMapsSearchUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

/** Seed helper for the initial Map block value; runtime links come from the block. */
export function appleMapsUrl(location: MapLocation) {
  const { latitude, longitude } = location;
  return `https://maps.apple.com/?daddr=${latitude},${longitude}&dirflg=d`;
}
