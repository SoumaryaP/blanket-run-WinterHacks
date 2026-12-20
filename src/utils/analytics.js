const india = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
});

export const number = n => n.toLocaleString("en-IN");
export const percent = (n, total) => total ? Math.round(100 * n / total) : 0;

export function totals(centres) {
  const result = { received: 0, distributed: 0, reserved: 0, available: 0 };
  for (const centre of centres) {
    for (const key of Object.keys(result)) result[key] += centre[key];
  }
  return result;
}

// Keep only anonymous daily counts and campaign aggregates in dashboard state.
export function surveySummary(rows, tickets) {
  const allocated = new Set(tickets.filter(t => ["DISTRIBUTED","RESERVED"].includes(t.status)).map(t => t.code));
  const summary = { total: rows.length, approved: 0, pending: 0, rejected: 0, waiting: 0, needed: 0, daily: {} };
  for (const row of rows) {
    const time = Date.parse(row.createdAt);
    if (Number.isFinite(time)) {
      const day = india.format(time);
      summary.daily[day] = (summary.daily[day] || 0) + 1;
    }
    if (row.status === "APPROVED") {
      summary.approved++;
      if (!allocated.has(row.code) && row.requested > 0) {
        summary.waiting++;
        summary.needed += row.requested;
      }
    } else if (row.status === "PENDING_REVIEW") summary.pending++;
    else if (row.status === "REJECTED") summary.rejected++;
  }
  return summary;
}

export function recentDays(daily, days, now) {
  const label = new Intl.DateTimeFormat("en-IN", { timeZone:"Asia/Kolkata", day:"numeric", month:"short" });
  return Array.from({length: days}, (_, i) => {
    const time = now - (days - i - 1) * 86400000;
    const day = india.format(time);
    return {day, label: label.format(time), count: daily[day] || 0};
  });
}

export function centreCsv(centres) {
  const cells = value => {
    const text = String(value);
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return ["Centre,Type,Net received,Distributed,Reserved,Available,Incoming,Outgoing",
    ...centres.map(c => [c.name,c.type,c.received,c.distributed,c.reserved,c.available,c.incoming,c.outgoing].map(cells).join(","))
  ].join("\r\n");
}
