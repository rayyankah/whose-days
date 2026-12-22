import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Inline, Stack, Heading, Text, Strong, Lozenge, Button, DynamicTable,
  SectionMessage, Spinner, Textfield, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { OrderDetail, SplitBar, Figure, statusLozenge, fmt, usd } from './shared.jsx';
import { NewOrder } from './newOrderForm.jsx';
import { PasteOrders } from './pasteOrders.jsx';

function whose(a) {
  const words = [
    a.buyerDays > 0 ? `buyer ${a.buyerDays}` : null,
    a.sharedDays > 0 ? `shared ${a.sharedDays}` : null,
    a.factoryDays > 0 ? `factory ${a.factoryDays}` : null,
  ].filter(Boolean).join(' · ');
  return (
    <Stack space="space.050">
      <SplitBar buyer={a.buyerDays} factory={a.factoryDays} shared={a.sharedDays} />
      {words ? <Text size="small">{words}</Text> : null}
    </Stack>
  );
}

/** How each buyer has done this season, from the same dated record. */
function Buyers({ buyers }) {
  const head = {
    cells: [
      { key: 'buyer', content: 'Buyer' }, { key: 'orders', content: 'Orders' }, { key: 'ontime', content: 'Approvals on time' },
      { key: 'over', content: 'Late ones ran over by' }, { key: 'slow', content: 'Slowest approval' },
      { key: 'days', content: 'Late days: buyer / ours' }, { key: 'fly', content: "Air freight on the buyer's days" },
    ],
  };
  const rows = buyers.map((b) => ({
    key: b.buyer,
    cells: [
      { key: 'buyer', content: b.buyer }, { key: 'orders', content: String(b.orders) },
      { key: 'ontime', content: b.approvals ? `${b.onTime} of ${b.approvals}` : '-' },
      { key: 'over', content: b.late ? `${b.averageOver} days on average` : '-' },
      { key: 'slow', content: b.slowest ? `${b.slowest.order} ${b.slowest.step}: ${b.slowest.days} days against ${b.slowest.agreed}${b.slowest.open ? ', still open' : ''}` : '-' },
      { key: 'days', content: `${b.lateDays} / ${b.factoryDays}` },
      { key: 'fly', content: b.freightUsd ? usd(b.freightUsd) : '-' },
    ],
  }));
  return <DynamicTable caption="Buyers this season" head={head} rows={rows} />;
}

function App() {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [rate, setRate] = useState(null);
  const [factory, setFactory] = useState(null);
  const [adding, setAdding] = useState(null); // 'one' | 'paste'

  const reload = () => invoke('getSeason').then(setData).catch((e) => setError(String(e && e.message ? e.message : e)));
  useEffect(() => { reload(); }, []);

  const act = async (fn) => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await fn());
      setData(null);
      await reload();
    } catch (e) {
      setNote({ message: String(e && e.message ? e.message : e), failed: true });
    }
    setBusy(false);
  };
  const loadSample = () => act(async () => {
    for (let i = 0; i < 12; i++) {
      const step = /** @type {{ done: boolean, message: string }} */ (await invoke('loadSampleStep'));
      if (step.done) return step;
      setNote(step);
    }
    return { message: 'Still loading. Click "Load sample season" again to continue.', failed: true };
  });
  const publishToGraph = () => act(() => invoke('publishToGraph'));
  const saveRate = () => act(async () => {
    await invoke('saveSettings', { usdPerKg: rate });
    return { message: `Air freight rate set to US$${rate} per kg.` };
  });
  const saveFactory = () => act(async () => {
    await invoke('saveSettings', { factoryName: factory });
    return { message: 'Factory name saved. It signs the requests for your own orders.' };
  });
  const added = (message) => act(async () => {
    setAdding(null);
    return { message };
  });
  const rateOk = Number(rate) > 0 && Number(rate) <= 100;
  const useSource = (source) => act(async () => {
    await invoke('saveSettings', { source });
    return { message: source === 'jira' ? 'Reading orders from this project.' : 'Showing the built-in sample season.' };
  });

  if (error) return <SectionMessage appearance="error" title="Could not load"><Text>{error}</Text></SectionMessage>;
  if (!data) return <Spinner label="Loading orders" />;

  const order = selected && data.orders.find((o) => o.key === selected);
  if (order) {
    return <OrderDetail key={`${order.key} ${order.plannedExFactory}`} order={order} onBack={() => setSelected(null)} onSaved={(message) => { setSelected(null); act(async () => ({ message })); }} />;
  }

  if (adding === 'one') return <NewOrder today={data.today} onAdded={added} onCancel={() => setAdding(null)} />;
  if (adding === 'paste') return <PasteOrders today={data.today} onAdded={added} onCancel={() => setAdding(null)} />;

  const t = data.totals;
  const actNow = data.orders.flatMap((o) => o.alerts.filter((a) => a.severity === 'act-now').map((a) => ({ order: o.key, ...a })));
  const askBuyer = actNow.filter((a) => a.type === 'buyer-overdue');
  const ourSide = actNow.filter((a) => a.type !== 'buyer-overdue');
  const fly = data.freight || { totalUsd: 0 };

  const head = {
    cells: [
      { key: 'po', content: 'Order', isSortable: true }, { key: 'buyer', content: 'Buyer' }, { key: 'style', content: 'Style' },
      { key: 'agreed', content: 'Agreed ex-factory' }, { key: 'forecast', content: 'Forecast' },
      { key: 'slip', content: 'Days late', isSortable: true }, { key: 'whose', content: 'Whose days' },
      { key: 'fly', content: 'If it flies' },
      { key: 'status', content: 'Status' }, { key: 'open', content: '' },
    ],
  };
  const rows = data.orders.map((o) => ({
    key: o.key,
    cells: [
      { key: 'po', content: o.key }, { key: 'buyer', content: o.buyer }, { key: 'style', content: o.style },
      { key: 'agreed', content: fmt(o.plannedExFactory) }, { key: 'forecast', content: fmt(o.forecastExFactory) },
      { key: 'slip', content: String(Math.max(0, o.slipDays)) },
      { key: 'whose', content: whose(o.attribution) },
      { key: 'fly', content: o.freight ? usd(o.freight.totalUsd) : '-' },
      { key: 'status', content: statusLozenge(o.status) },
      { key: 'open', content: <Button appearance="subtle" onClick={() => setSelected(o.key)}>Open</Button> },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Heading size="large">Whose Days</Heading>
        {data.sample ? <Lozenge>{data.allSample ? 'Sample season (fictional)' : 'Includes fictional sample orders'}</Lozenge> : null}
        <Button onClick={() => setAdding('one')} isDisabled={busy || !data.thisProject}>Add your own order</Button>
        <Button onClick={() => setAdding('paste')} isDisabled={busy || !data.thisProject}>Paste orders from Excel</Button>
      </Inline>
      <Text>{`${data.factory} · as of ${fmt(data.asOf)} · A late garment order may have to fly, and the factory can end up paying. This page shows whose days they were.`}</Text>
      <Inline space="space.150" shouldWrap rowSpace="space.150">
        <Figure label="Orders late" value={`${t.late} of ${t.orders}`} detail={`${t.atRisk} at risk, ${t.onTrack} on track`} />
        <Figure tone="buyer" label="Late days that were the buyer's" value={String(t.buyerDays)} detail="approvals beyond the agreed time" />
        <Figure tone="factory" label="Late days that were ours" value={String(t.factoryDays)} detail={t.sharedDays ? `plus ${t.sharedDays} shared` : 'steps beyond plan'} />
        {fly.totalUsd > 0 ? <Figure label="If the late orders have to fly" value={usd(fly.totalUsd)} detail={`${usd(fly.buyerUsd)} of it on the buyer's days (estimate)`} /> : null}
      </Inline>
      {data.loadError ? (
        <SectionMessage appearance="error" title="Could not read the orders from Jira">
          <Text>{data.loadError}</Text>
        </SectionMessage>
      ) : null}
      {data.problems.length ? (
        <SectionMessage appearance="warning" title="Some orders are left out">
          {data.problems.map((p) => <Text key={p.key}><Strong>{p.key}: </Strong>{p.reason}.</Text>)}
        </SectionMessage>
      ) : null}
      {note ? <SectionMessage appearance={note.failed ? 'error' : busy ? 'information' : 'success'}><Text>{note.message}</Text></SectionMessage> : null}
      {askBuyer.map((a, i) => (
        <SectionMessage key={i} appearance="warning" title={`${a.order}: ask the buyer today`}>
          <Text>{a.message}</Text>
          <Button spacing="compact" onClick={() => setSelected(a.order)}>Open the order and draft the request</Button>
        </SectionMessage>
      ))}
      {ourSide.length ? (
        <SectionMessage appearance="information" title="On our side to recover">
          {ourSide.map((a, i) => <Text key={i}><Strong>{a.order}: </Strong>{a.message}</Text>)}
        </SectionMessage>
      ) : null}
      <DynamicTable head={head} rows={rows} emptyView={<Text>No orders in this project yet. Add your own, or load the sample season.</Text>} />
      {data.buyers.length ? <Buyers buyers={data.buyers} /> : null}
      <Box xcss={xcss({ padding: 'space.150', backgroundColor: 'color.background.neutral', borderRadius: 'radius.medium' })}>
        <Stack space="space.100">
          <Text>
            <Strong>Data: </Strong>
            {data.source === 'jira'
              ? `work items in project ${data.sourceProject}, with each step as a subtask`
              : 'built-in sample season (not stored in Jira)'}
          </Text>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Button onClick={loadSample} isDisabled={busy || !data.thisProject}>Load sample season into this project</Button>
            {data.source !== 'jira' || (data.thisProject && data.sourceProject !== data.thisProject)
              ? <Button appearance="subtle" onClick={() => useSource('jira')} isDisabled={busy || !data.thisProject}>Read this project's orders</Button>
              : null}
            {data.source === 'jira' ? <Button appearance="subtle" onClick={() => useSource('sample')} isDisabled={busy}>Show built-in sample</Button> : null}
            {busy ? <Spinner /> : null}
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Text><Strong>Air freight, US$ per kg: </Strong></Text>
            <Box xcss={xcss({ width: '90px' })}>
              <Textfield type="number" aria-label="Air freight rate in US dollars per kilogram" defaultValue={String(data.usdPerKg)} onChange={(e) => setRate(e.target.value)} />
            </Box>
            <Button onClick={saveRate} isDisabled={busy || !rateOk}>Save rate</Button>
          </Inline>
          <Inline space="space.100" alignBlock="center">
            <Text><Strong>Your factory's name: </Strong></Text>
            <Box xcss={xcss({ width: '240px' })}>
              <Textfield aria-label="Factory name used to sign requests" defaultValue={data.factoryName || ''} onChange={(e) => setFactory(e.target.value)} />
            </Box>
            <Button onClick={saveFactory} isDisabled={busy || factory === null}>Save name</Button>
          </Inline>
          {data.source === 'jira' ? (
            <Inline space="space.100" alignBlock="center">
              <Text>
                <Strong>Teamwork Graph: </Strong>
                {data.graphConnected
                  ? 'connected. Delay records are published daily, so Rovo Search and other agents can find them.'
                  : 'not connected. A site admin can connect "Whose Days delay records" in Atlassian Administration > Connectors > Add connector.'}
              </Text>
              {data.graphConnected ? <Button onClick={publishToGraph} isDisabled={busy}>Publish now</Button> : null}
            </Inline>
          ) : null}
        </Stack>
      </Box>
      <Text>Whose Days records who had each step and for how long. It is a record for agreeing a new date early, not a legal finding.</Text>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
