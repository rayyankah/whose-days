// What a late order costs if it has to fly, split by whose days they were.
// An estimate from three visible inputs (pieces, weight per piece, air rate), not a quote.
// The split follows the late days: it is a starting point for a conversation, not a claim.

/** Middle of the US$8-10 per kg in docs/SOURCES.md row 1 (Reuters, May 2023). Editable on the page. */
export const DEFAULT_USD_PER_KG = 9;
/** Used only when an order has no weight of its own. An assumption, shown on screen. */
export const DEFAULT_KG_PER_PIECE = 0.3;

const positive = (v, fallback) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

/**
 * @param r      analyzeOrder result
 * @param order  the order ({ quantity, kgPerPiece? })
 * @param opts   { usdPerKg? }
 * @returns null when the order is on time or has shipped; else whole-dollar amounts where
 *          buyerUsd + factoryUsd + sharedUsd = totalUsd
 */
export function freightIfFlown(r, order, opts = {}) {
  const shipped = r.milestones.every((m) => m.status === 'done');
  const a = r.attribution;
  const lateDays = a.buyerDays + a.factoryDays + a.sharedDays;
  const quantity = positive(order.quantity, 0);
  if (shipped || r.slipDays <= 0 || lateDays <= 0 || !quantity) return null;
  const usdPerKg = positive(opts.usdPerKg, DEFAULT_USD_PER_KG);
  const kgPerPiece = positive(order.kgPerPiece, DEFAULT_KG_PER_PIECE);
  const totalUsd = Math.round(quantity * kgPerPiece * usdPerKg);
  const factoryUsd = Math.round((totalUsd * a.factoryDays) / lateDays);
  const sharedUsd = Math.round((totalUsd * a.sharedDays) / lateDays);
  return {
    totalUsd,
    buyerUsd: totalUsd - factoryUsd - sharedUsd,
    factoryUsd,
    sharedUsd,
    quantity,
    kgPerPiece,
    weightAssumed: !positive(order.kgPerPiece, 0),
    usdPerKg,
  };
}

export function sumFreight(list) {
  const sum = (k) => list.reduce((n, f) => n + (f ? f[k] : 0), 0);
  return { orders: list.filter(Boolean).length, totalUsd: sum('totalUsd'), buyerUsd: sum('buyerUsd'), factoryUsd: sum('factoryUsd'), sharedUsd: sum('sharedUsd') };
}
