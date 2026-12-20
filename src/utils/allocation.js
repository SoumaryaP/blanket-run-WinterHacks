import { distanceKm, pointFor, rankedCentres } from "./geography.js";

export function allocateBlankets(surveys, inventory, pool = true) {
  const held = new Set(inventory.households.map(h => h.code));
  const eligible = surveys.filter(s => s.status === "APPROVED" &&
    Number.isSafeInteger(s.requested) && s.requested > 0 && !held.has(s.code))
    .sort((a,b) => b.score - a.score || a.createdAt.localeCompare(b.createdAt) || a.code.localeCompare(b.code));
  const sites = inventory.centres.map(c => ({ ...c, free: c.available, needed: 0, demand: 0 }));
  const index = new Map(sites.map(c => [c.id, c]));
  let remaining = sites.reduce((sum, c) => sum + c.available, 0);
  const allocated = [], waitlisted = [];
  // Decide which complete households can be funded before moving any stock.
  for (const row of eligible) {
    const ranked = rankedCentres(row, sites);
    const nearest = ranked[0];
    if (nearest) index.get(nearest.id).demand += row.requested;
    const selected = pool ? nearest : ranked.find(c => index.get(c.id).free >= row.requested);
    if (!selected || remaining < row.requested) {
      waitlisted.push({ code: row.code, requested: row.requested, score: row.score,
        reason: !nearest ? "No mapped pickup site. Add or edit a centre in Inventory." :
          pool ? "Insufficient available stock in the pool." : "No single centre has enough stock." });
      continue;
    }
    const site = index.get(selected.id);
    site.needed += row.requested;
    if (!pool) site.free -= row.requested;
    remaining -= row.requested;
    allocated.push({ code: row.code, score: row.score, recipientUsername: row.recipientUsername,
      requested: row.requested, preferredCentre: nearest.name, centreId: site.id, centreName: site.name,
      source: nearest.km == null ? "Legacy area" : nearest.km.toFixed(2) + " km",
      sources: [] });
  }

  // Protect each site's own funded demand. Transfer only the shortfall,
  // drawing from collection sites and other surplus stock, never reservations.
  for (const c of sites) {
    c.surplus = Math.max(0, c.available - c.needed);
    c.local = Math.min(c.available, c.needed);
  }
  const routes = new Map();
  for (const row of allocated) {
    const site = index.get(row.centreId);
    const local = Math.min(site.local, row.requested);
    site.local -= local;
    let gap = row.requested - local;
    if (!gap) continue;
    const distance = c => pointFor(c) && pointFor(site) ? distanceKm(pointFor(c), pointFor(site)) : Infinity;
    const donors = sites.filter(c => c.surplus > 0)
      .sort((a,b) => distance(a) - distance(b) || b.surplus - a.surplus || a.id.localeCompare(b.id));
    for (const donor of donors) {
      const qty = Math.min(gap, donor.surplus);
      donor.surplus -= qty;
      gap -= qty;
      row.sources.push({ id: donor.id, qty });
      const key = JSON.stringify([donor.id, site.id]);
      const route = routes.get(key) || { from: donor.name, to: site.name, qty: 0 };
      route.qty += qty;
      routes.set(key, route);
      if (!gap) break;
    }
    if (gap || row.sources.length > 90) throw new Error("Consolidate stock at a collection centre and generate again.");
  }
  const groups = sites.filter(c => c.needed || c.demand).map(c => ({
    name: c.name, households: allocated.filter(h => h.centreId === c.id).length,
    blankets: c.needed, demand: c.demand, available: c.available,
    inbound: Math.max(0, c.needed - c.available),
  }));
  const transfers = Array.from(routes.values());
  return { groups, transfers, allocated, waitlisted, pool,
    totalTransferred: transfers.reduce((sum, r) => sum + r.qty, 0),
    totalAllocated: allocated.reduce((sum, r) => sum + r.requested, 0) };
}
