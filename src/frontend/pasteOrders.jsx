import React, { useState } from 'react';
import { Inline, Stack, Heading, Text, Button, DynamicTable, SectionMessage, Spinner, TextArea } from '@forge/react';
import { invoke } from '@forge/bridge';
import { fmt } from './shared.jsx';
import { PASTE_COLUMNS, readPastedOrders } from '../jira/paste.js';

/** Rows copied from a sheet become orders, one after another, after a check of every row. */
export function PasteOrders({ today, onAdded, onCancel }) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState(null);
  const [progress, setProgress] = useState(null);
  const [failed, setFailed] = useState([]);
  const [added, setAdded] = useState(0);

  const good = checked ? checked.rows.filter((r) => !r.errors.length) : [];

  const addAll = async () => {
    const problems = [];
    let count = 0;
    for (const row of good) {
      setProgress(`Adding ${row.key} (${count + problems.length + 1} of ${good.length})`);
      try {
        const result = /** @type {{ ok: boolean, errors?: string[] }} */ (await invoke('addOrder', row.input));
        if (result.ok) count += 1;
        else problems.push(result.errors.join(' '));
      } catch (e) {
        problems.push(`${row.key}: ${String(e && e.message ? e.message : e)}`);
      }
    }
    setProgress(null);
    setAdded(count);
    if (!problems.length) onAdded(count === 1 ? `${good[0].key} added with its 13 steps.` : `${count} orders added, each with its 13 steps.`);
    else setFailed([...(count ? [`${count} added.`] : []), ...problems]);
  };

  const head = { cells: [{ key: 'line', content: 'Row' }, { key: 'po', content: 'Order' }, { key: 'buyer', content: 'Buyer' }, { key: 'pcs', content: 'Pieces' }, { key: 'exf', content: 'Ex-factory' }, { key: 'check', content: 'Check' }] };
  const rows = (checked ? checked.rows : []).map((r) => ({
    key: String(r.line),
    cells: [
      { key: 'line', content: String(r.line) }, { key: 'po', content: r.key || '-' }, { key: 'buyer', content: r.input.buyer || '-' },
      { key: 'pcs', content: r.input.quantity || '-' }, { key: 'exf', content: r.input.plannedExFactory ? fmt(r.input.plannedExFactory) : '-' },
      { key: 'check', content: r.errors.length ? <Text color="color.text.danger">{r.errors.join(' ')}</Text> : 'Ready' },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Button appearance="subtle" onClick={() => (added ? onAdded(`${added} order${added === 1 ? '' : 's'} added.`) : onCancel())} isDisabled={Boolean(progress)}>All orders</Button>
        <Heading size="medium">Paste orders from Excel</Heading>
      </Inline>
      <Text>{`Copy the rows from your sheet and paste them here. Columns: ${PASTE_COLUMNS.join(', ')}. The last two can be left out. Each order starts with the usual 13 steps.`}</Text>
      <TextArea aria-label="Rows copied from Excel" minimumRows={7} onChange={(e) => { setText(e.target.value); setChecked(null); }} />
      <Inline space="space.100" alignBlock="center">
        <Button onClick={() => { setFailed([]); setChecked(readPastedOrders(text, today)); }} isDisabled={!text.trim() || Boolean(progress)}>Check rows</Button>
        {good.length ? <Button appearance="primary" onClick={addAll} isDisabled={Boolean(progress) || failed.length > 0}>{`Add ${good.length} order${good.length === 1 ? '' : 's'}`}</Button> : null}
        {progress ? <Spinner label={progress} /> : null}
        {progress ? <Text>{progress}</Text> : null}
      </Inline>
      {checked && checked.error ? <SectionMessage appearance="error"><Text>{checked.error}</Text></SectionMessage> : null}
      {failed.length ? <SectionMessage appearance="error" title="Not every order was added">{failed.map((f, i) => <Text key={i}>{f}</Text>)}</SectionMessage> : null}
      {rows.length ? <DynamicTable head={head} rows={rows} /> : null}
    </Stack>
  );
}
