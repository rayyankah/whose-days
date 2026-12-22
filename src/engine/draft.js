// Draft of a revised ex-factory date request, built only from recorded dates.
// Deterministic on purpose: every sentence can be traced to the record. Rovo may
// rephrase it, but the facts come from here.

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function fmt(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

/**
 * @param analysis result of analyzeOrder
 * @param opts { factoryName, contactName }
 * @returns { subject, body, evidence: [{milestone, line}], canSend }
 */
export function draftRevisedDateRequest(analysis, opts = {}) {
  const factory = opts.factoryName || 'our factory';
  const contact = opts.contactName || 'team';
  const a = analysis.attribution;

  // Buyer-side milestones that took longer than agreed, on the critical path first.
  const buyerLate = analysis.milestones
    .filter((m) => m.excess.buyer > 0)
    .sort((x, y) => Number(y.critical) - Number(x.critical) || y.excess.buyer - x.excess.buyer);

  const evidence = [];
  for (const m of buyerLate) {
    const pieces = m.pieces.filter((p) => p.party === 'buyer');
    const first = pieces[0];
    const last = pieces[pieces.length - 1];
    const waiting = last.open ? `still waiting as of ${fmt(analysis.asOf)}` : `reply on ${fmt(last.to)}`;
    evidence.push({
      milestone: m.key,
      critical: m.critical,
      line:
        `${m.name}: sent ${fmt(first.from)}, ${waiting}; ` +
        `${plural(m.total.buyer, 'day')} with you against ${plural(m.plan.buyer, 'day')} agreed in the T&A` +
        (m.critical ? ' (on the critical path to ex-factory).' : '.'),
    });
  }

  // Ask only when the order is late and the buyer's approval times are part of why. Never
  // claim more days than the order is late (see attribution: parts add up to the days late).
  const late = Math.max(0, analysis.slipDays);
  const canSend = late > 0 && buyerLate.length > 0 && (a.buyerDays > 0 || a.sharedDays > 0);
  const subject = canSend
    ? `${analysis.key}: revised ex-factory date ${fmt(analysis.forecastExFactory)} (approval timing)`
    : `${analysis.key}: approval status`;

  const lines = [];
  lines.push(`Dear ${contact},`);
  lines.push('');
  if (canSend) {
    lines.push(
      `For ${analysis.key} (${analysis.style}, ${Number(analysis.quantity).toLocaleString('en-US')} pcs) our agreed ex-factory date is ` +
        `${fmt(analysis.plannedExFactory)}. Based on the dates below, the earliest ex-factory we can now ` +
        `reach is ${fmt(analysis.forecastExFactory)}.`,
    );
    lines.push('');
    const why = [];
    if (a.buyerDays > 0) {
      why.push(
        `${plural(a.buyerDays, 'day')} of this change ${a.buyerDays === 1 ? 'comes' : 'come'} from approval times beyond those agreed in the ` +
          'Time & Action plan.',
      );
    }
    if (a.overlapDays > 0) {
      why.push(
        `${plural(a.overlapDays, 'day')} would not have been lost if either side had kept to the agreed times: ` +
          'approvals took longer than agreed, and so did some of our own steps.',
      );
    }
    if (a.concurrentDays > 0) {
      why.push(
        `${plural(a.concurrentDays, 'day')} ${a.concurrentDays === 1 ? 'was' : 'were'} lost on both sides at once (an approval and one of our own ` +
          'steps on parallel paths).',
      );
    }
    const ifOnTime = analysis.butFor.buyerOnTime;
    why.push(
      ifOnTime <= analysis.plannedExFactory
        ? 'Had the approvals come within the agreed times, we would ship by the agreed date.'
        : `Had the approvals come within the agreed times, we would ship on ${fmt(ifOnTime)}.`,
    );
    lines.push(why.join(' '));
    if (a.factoryDays > 0) {
      lines.push(
        a.factoryDays === 1
          ? '1 day is on our side, and we are working to recover it.'
          : `${a.factoryDays} days are on our side, and we are working to recover them.`,
      );
    }
    lines.push('');
    lines.push('Dated record:');
    for (const e of evidence) lines.push(`- ${e.line}`);
    lines.push('');
    lines.push(
      `Please confirm the revised ex-factory date of ${fmt(analysis.forecastExFactory)}, or tell us how ` +
        `you would like us to recover the time (for example a split shipment, or how the cost of faster ` +
        `freight would be shared).`,
    );
  } else {
    lines.push(
      `For ${analysis.key} (${analysis.style}) all approvals are within the agreed times so far. ` +
        `Current ex-factory forecast: ${fmt(analysis.forecastExFactory)}.`,
    );
  }
  lines.push('');
  lines.push('Kind regards,');
  lines.push(factory);

  return { subject, body: lines.join('\n'), evidence, canSend };
}
