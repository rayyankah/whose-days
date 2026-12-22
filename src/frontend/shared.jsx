import React, { useState } from 'react';
import {
  Box, Inline, Stack, Heading, Text, Strong, Lozenge, Button, DynamicTable,
  SectionMessage, Spinner, Tooltip, TextArea, Textfield, DatePicker, Label, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const COLORS = {
  factory: { within: 'color.background.accent.blue.subtler', over: 'color.background.accent.blue.bolder' },
  buyer: { within: 'color.background.accent.orange.subtler', over: 'color.background.accent.orange.bolder' },
  shared: { within: 'color.background.accent.gray.subtler', over: 'color.background.accent.gray.bolder' },
};
const DAY_PX = 8;

export const statusLozenge = (s) => {
  if (s === 'late') return <Lozenge appearance="removed">Late</Lozenge>;
  if (s === 'at-risk') return <Lozenge appearance="moved">At risk</Lozenge>;
  return <Lozenge appearance="success">On track</Lozenge>;
};

export const fmt = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};

export const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

export const usd = (n) => `US$${Math.round(n).toLocaleString('en-US')}`;

/** Late days as one bar: orange = buyer's, grey = shared, blue = factory's. */
export function SplitBar({ buyer, factory, shared = 0, px = 6, height = '16px' }) {
  const parts = [['buyer', buyer, "the buyer's"], ['shared', shared, 'shared'], ['factory', factory, "the factory's"]].filter((p) => p[1] > 0);
  if (!parts.length) return <Text color="color.text.subtle">No late days</Text>;
  return (
    <Inline space="space.0">
      {parts.map(([party, n, label]) => (
        <Tooltip key={party} content={`${days(n)} ${label}`}>
          <Box xcss={xcss({ backgroundColor: COLORS[party].over, width: `${Math.max(4, n * px)}px`, height })} />
        </Tooltip>
      ))}
    </Inline>
  );
}

/** One number with a label, for the row at the top of the season page. */
export function Figure({ label, value, detail, tone = 'neutral' }) {
  const bg = { neutral: 'color.background.neutral', buyer: 'color.background.accent.orange.subtlest', factory: 'color.background.accent.blue.subtlest' }[tone];
  return (
    <Box xcss={xcss({ backgroundColor: bg, padding: 'space.200', borderRadius: 'radius.medium', width: '220px' })}>
      <Stack space="space.050">
        <Text size="small">{label}</Text>
        <Heading size="large">{value}</Heading>
        <Text size="small" color="color.text.subtle">{detail}</Text>
      </Stack>
    </Box>
  );
}

function FlyingCost({ freight, order }) {
  const parts = [
    freight.buyerUsd > 0 ? `${usd(freight.buyerUsd)} on the buyer's days` : null,
    freight.sharedUsd > 0 ? `${usd(freight.sharedUsd)} on shared days` : null,
    freight.factoryUsd > 0 ? `${usd(freight.factoryUsd)} on the factory's days` : null,
  ].filter(Boolean).join(', ');
  return (
    <Box xcss={xcss({ padding: 'space.200', backgroundColor: 'color.background.accent.yellow.subtlest', borderRadius: 'radius.medium' })}>
      <Stack space="space.100">
        <Heading size="small">{`If this order has to fly: about ${usd(freight.totalUsd)}`}</Heading>
        <Text><Strong>{`Split by whose days they were: ${parts}.`}</Strong></Text>
        <Text size="small">
          {`Estimate: ${order.quantity.toLocaleString('en-US')} pcs × ${freight.kgPerPiece} kg${freight.weightAssumed ? ' (assumed weight)' : ''} × US$${freight.usdPerKg} per kg by air. Use it to start the conversation. It is not a quote or a claim.`}
        </Text>
      </Stack>
    </Box>
  );
}

/** 'ships 17 Dec 2026 (2 days late)' or 'ships by the agreed date' */
const onTimeOr = (iso, agreed) => (iso <= agreed ? 'ships by the agreed date' : `ships ${fmt(iso)} (${days(Math.round((Date.parse(iso) - Date.parse(agreed)) / 86400000))} late)`);

export function Strip({ strip }) {
  return (
    <Stack space="space.050">
      <Inline space="space.0" shouldWrap>
        {strip.map((s, i) => (
          <Tooltip key={i} content={`${s.name}: ${days(s.days)} ${s.party}${s.over ? ' beyond the agreed time' : ' within the agreed time'}`}>
            <Box
              xcss={xcss({
                backgroundColor: COLORS[s.party][s.over ? 'over' : 'within'],
                width: `${Math.max(2, s.days * DAY_PX)}px`,
                height: '28px',
                borderRightWidth: 'border.width',
                borderRightStyle: 'solid',
                borderRightColor: 'color.border.inverse',
              })}
            />
          </Tooltip>
        ))}
      </Inline>
      <Text><Strong>Blue</Strong> factory's days · <Strong>Orange</Strong> buyer's days · Darker = beyond the agreed time</Text>
    </Stack>
  );
}

/** The open approval: ship date and split if the answer comes today, in 3 days or in 7. */
function CostOfWaiting({ waiting }) {
  const head = { cells: [{ key: 'when', content: `If the buyer answers` }, { key: 'ship', content: 'It ships' }, { key: 'late', content: 'Days late' }, { key: 'split', content: 'Whose days' }] };
  const rows = waiting.options.map((o) => ({
    key: String(o.waitDays),
    cells: [
      { key: 'when', content: o.waitDays === 0 ? 'today' : `in ${days(o.waitDays)}` },
      { key: 'ship', content: fmt(o.forecastExFactory) },
      { key: 'late', content: String(o.slipDays) },
      { key: 'split', content: <SplitBar buyer={o.buyerDays} factory={o.factoryDays} shared={o.sharedDays} /> },
    ],
  }));
  return <DynamicTable caption={`${waiting.step}: what waiting does to the ship date`} head={head} rows={rows} />;
}

/** The buyer said yes to a new date. Saved on the work item; the order is measured against it from then on. */
function AgreedDate({ order, onSaved }) {
  const [date, setDate] = useState(order.forecastExFactory);
  const [agreedBy, setAgreedBy] = useState(order.contact || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = /** @type {{ ok: boolean, message?: string, error?: string }} */ (await invoke('agreeDate', { orderKey: order.key, date, agreedBy }));
      if (result.ok) {
        onSaved(result.message);
        return;
      }
      setError(result.error);
    } catch (e) {
      setError(String(e && e.message ? e.message : e));
    }
    setSaving(false);
  };
  return (
    <Box xcss={xcss({ padding: 'space.200', backgroundColor: 'color.background.accent.green.subtlest', borderRadius: 'radius.medium' })}>
      <Stack space="space.100">
        <Heading size="small">Buyer agreed to a new date?</Heading>
        <Text>Save it here. The order gets the new due date and a dated comment, and the days so far are settled on the record.</Text>
        <Inline space="space.200" alignBlock="end" shouldWrap>
          <Box xcss={xcss({ width: '180px' })}>
            <Label labelFor="agreed-date">New ex-factory date</Label>
            <DatePicker id="agreed-date" name="agreed-date" defaultValue={date} onChange={(v) => setDate(v)} />
          </Box>
          <Box xcss={xcss({ width: '220px' })}>
            <Label labelFor="agreed-by">Agreed by</Label>
            <Textfield id="agreed-by" defaultValue={agreedBy} onChange={(e) => setAgreedBy(e.target.value)} />
          </Box>
          <Button onClick={save} isDisabled={saving}>Save new date</Button>
          {saving ? <Spinner label="Saving the new date" /> : null}
        </Inline>
        {error ? <SectionMessage appearance="error" title="Not saved"><Text>{error}</Text></SectionMessage> : null}
      </Stack>
    </Box>
  );
}

/**
 * @param {{ order: any, onBack?: () => void, onSaved: (message: string) => void }} props  onBack omitted in the work item panel
 */
export function OrderDetail({ order, onSaved, onBack = undefined }) {
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(null);
  const a = order.attribution;

  const getDraft = async () => {
    setLoading(true);
    setFailed(null);
    try {
      setDraft(await invoke('getDraft', { orderKey: order.key }));
    } catch (e) {
      setFailed(String(e && e.message ? e.message : e));
    }
    setLoading(false);
  };

  const head = {
    cells: [
      { key: 'step', content: 'Step' }, { key: 'who', content: 'Who acts' },
      { key: 'agreed', content: 'Agreed' }, { key: 'actual', content: 'Actual / forecast' },
      { key: 'over', content: 'Over by' }, { key: 'path', content: 'Ship date' },
    ],
  };
  const rows = order.milestones.map((m) => {
    const over = m.excess.factory + m.excess.buyer;
    const overText = over === 0 ? '-' : [
      m.excess.factory ? `factory ${m.excess.factory}` : null,
      m.excess.buyer ? `buyer ${m.excess.buyer}` : null,
    ].filter(Boolean).join(', ');
    return {
      key: m.key,
      cells: [
        { key: 'step', content: <Text>{m.name}{m.status === 'in-progress' ? ' (in progress)' : ''}{m.status === 'not-started' ? ' (not started)' : ''}</Text> },
        { key: 'who', content: m.owner },
        { key: 'agreed', content: m.planDays === m.agreedPlan.factory + m.agreedPlan.buyer ? days(m.planDays) : `${days(m.agreedPlan.factory + m.agreedPlan.buyer)}, now ${m.planDays}` },
        { key: 'actual', content: days(m.total.factory + m.total.buyer) },
        { key: 'over', content: overText },
        { key: 'path', content: m.critical ? <Lozenge appearance="inprogress">Drives it</Lozenge> : <Text>{`${days(Math.max(0, m.float))} slack`}</Text> },
      ],
    };
  });

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        {onBack ? <Button appearance="subtle" onClick={onBack}>All orders</Button> : null}
        <Heading size="medium">{`${order.key} · ${order.style}`}</Heading>
        {statusLozenge(order.status)}
      </Inline>
      <Text>{`${order.buyer} · ${order.quantity.toLocaleString()} pcs · agreed ex-factory ${fmt(order.plannedExFactory)} · forecast ${fmt(order.forecastExFactory)}`}</Text>

      {order.alerts.filter((x) => x.severity !== 'info').map((al, i) => (
        <SectionMessage key={i} appearance={al.severity === 'act-now' ? 'warning' : 'information'} title={al.severity === 'act-now' ? 'Act now' : 'Watch'}>
          <Text>{al.message}</Text>
        </SectionMessage>
      ))}

      <Box xcss={xcss({ padding: 'space.200', backgroundColor: 'color.background.neutral', borderRadius: 'radius.medium' })}>
        <Stack space="space.100">
          <Heading size="small">Whose days?</Heading>
          {order.slipDays > 0 ? (
            <Stack space="space.050">
              <Text>
                {`${days(order.slipDays)} late: ${days(a.buyerDays)} the buyer's, ${days(a.factoryDays)} the factory's`}
                {a.sharedDays > 0 ? `, ${days(a.sharedDays)} shared.` : '.'}
              </Text>
              <Text>
                {`If the buyer had approved within the agreed times: ${onTimeOr(order.butFor.buyerOnTime, order.plannedExFactory)}. `}
                {`If the factory had kept to plan: ${onTimeOr(order.butFor.factoryOnTime, order.plannedExFactory)}.`}
              </Text>
              {a.overlapDays > 0 ? <Text>{`Shared: ${days(a.overlapDays)} would not have been lost if either side alone had kept to the agreed times.`}</Text> : null}
              {a.concurrentDays > 0 ? <Text>{`Shared: ${days(a.concurrentDays)} were late on both sides at once, so both would have had to keep to time to save them.`}</Text> : null}
            </Stack>
          ) : (
            <Text>On the agreed date so far. Nobody owns any days.</Text>
          )}
          <Text>The critical path, day by day:</Text>
          <Strip strip={order.strip} />
        </Stack>
      </Box>

      {(order.revisions || []).map((x, i) => (
        <SectionMessage key={i} appearance="success" title={`New date ${fmt(x.to)}, agreed by ${x.agreedBy}`}>
          <Text>{`Recorded ${fmt(x.on)}. It was ${fmt(x.from)}. Days settled: ${x.buyerDays} the buyer's, ${x.factoryDays} the factory's, ${x.sharedDays} shared.`}</Text>
        </SectionMessage>
      ))}

      {order.ifBuyerAnswers ? <CostOfWaiting waiting={order.ifBuyerAnswers} /> : null}

      {order.freight ? <FlyingCost freight={order.freight} order={order} /> : null}

      <Inline space="space.100">
        <Button appearance="primary" onClick={getDraft} isDisabled={loading}>Draft revised date request</Button>
        {loading ? <Spinner /> : null}
      </Inline>
      {failed ? <SectionMessage appearance="error" title="Could not write the draft"><Text>{failed}</Text></SectionMessage> : null}
      {draft ? (
        draft.canSend ? (
          <Stack space="space.100">
            <Text><Strong>Subject:</Strong> {draft.subject}</Text>
            <TextArea key={draft.subject} defaultValue={draft.body} minimumRows={14} resize="smart" spellCheck />
            <Text>Edit if needed, then copy it into your email. Nothing is sent from here.</Text>
          </Stack>
        ) : (
          <SectionMessage appearance="information" title="Nothing to ask the buyer">
            <Text>{order.slipDays > 0
              ? "The days on this order are not the buyer's, so no request is drafted. Recover them on our side."
              : 'This order is on its agreed date, so there is no new date to ask for.'}</Text>
          </SectionMessage>
        )
      ) : null}

      {order.slipDays > 0 && order.milestones.some((m) => m.status !== 'done') ? <AgreedDate order={order} onSaved={onSaved} /> : null}

      <Heading size="small">Step by step</Heading>
      <DynamicTable head={head} rows={rows} />

    </Stack>
  );
}
