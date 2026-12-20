function count(value) {
  if (typeof value === "string" && /^[0-9]+$/.test(value.trim())) value = Number(value);
  if (!Number.isSafeInteger(value) || value < 1 || value > 9999) {
    throw new Error("Invalid blanket count. Check the survey and reservation before handing out stock.");
  }
  return value;
}

// AWS enforces full-household reservations. Older responses can omit one
// count. Verification and distribution still check both records atomically.
export function blanketCounts(reservation, survey) {
  const held = reservation.qty ?? reservation.quantity;
  const needed = survey.requested;
  const requested = count(needed ?? held);
  const quantity = count(held ?? needed);
  if (requested !== quantity) {
    throw new Error(`Survey requests ${requested} blankets but the reservation holds ${quantity}. Check Inventory before distributing.`);
  }
  return { requested, quantity };
}
