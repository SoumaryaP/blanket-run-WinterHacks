export function validPoint(lat, lon) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 &&
    Number.isFinite(lon) && Math.abs(lon) <= 180;
}

export function pointFor(centre) {
  if (validPoint(centre?.latitude, centre?.longitude)) {
    return { lat: centre.latitude, lon: centre.longitude };
  }
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function byDistance(origin, centres) {
  if (!origin || !validPoint(origin.lat, origin.lon)) return [];
  return centres.filter(c => c.type !== "Collection" && pointFor(c))
    .map(c => ({ ...c, km: distanceKm(origin, pointFor(c)) }))
    .sort((a, b) => a.km - b.km || a.id.localeCompare(b.id));
}

export function rankedCentres(row, centres) {
  const origin = pointFor(row);
  if (origin) return byDistance(origin, centres);
  // Earlier campaigns saved only names. Keep a known ranking for those rows.
  const names = [...new Set([row.centre, ...(row.centreOrder || [])].filter(Boolean).map(n => n.toLowerCase()))];
  const candidates = centres.filter(c => c.type !== "Collection");
  const known = names.map(n => candidates.find(c => c.id === n || c.name.toLowerCase() === n)).filter(Boolean);
  return [...known, ...byDistance(pointFor(known[0]), candidates).filter(c => !known.some(k => k.id === c.id))];
}
