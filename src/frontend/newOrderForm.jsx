import React, { useState } from 'react';
import {
  Box, Inline, Stack, Heading, Text, Strong, Button, DynamicTable, SectionMessage, Spinner,
  Textfield, DatePicker, Label, xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { fmt } from './shared.jsx';
import { PLAN_STEPS, buildNewOrder, earliestExFactory, planLength } from '../jira/newOrder.js';

function Field({ id, label, width = '240px', children }) {
  return (
    <Box xcss={xcss({ width })}>
      <Label labelFor={id}>{label}</Label>
      {children}
    </Box>
  );
}

/** Form for one order of the factory's own. It becomes a Jira work item with 13 step subtasks. */
export function NewOrder({ today, onAdded, onCancel }) {
  const [values, setValues] = useState({ start: today, plannedExFactory: earliestExFactory(today) });
  const [stepDays, setStepDays] = useState({});
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);

  const set = (name) => (e) => setValues((v) => ({ ...v, [name]: e.target.value }));
  const setDate = (name) => (value) => setValues((v) => ({ ...v, [name]: value }));
  const length = planLength(stepDays);
  const earliest = earliestExFactory(values.start, stepDays);

  const save = async () => {
    const input = { ...values, stepDays };
    const check = buildNewOrder(input, today);
    setErrors(check.errors);
    if (check.errors.length) return;
    setSaving(true);
    try {
      const result = /** @type {{ ok: boolean, message?: string, errors?: string[] }} */ (await invoke('addOrder', input));
      if (result.ok) {
        onAdded(result.message);
        return;
      }
      setErrors(result.errors);
    } catch (e) {
      setErrors([String(e && e.message ? e.message : e)]);
    }
    setSaving(false);
  };

  const head = { cells: [{ key: 'step', content: 'Step' }, { key: 'who', content: 'Who acts' }, { key: 'days', content: 'Agreed days' }] };
  const rows = PLAN_STEPS.map((s) => ({
    key: s.key,
    cells: [
      { key: 'step', content: s.name },
      { key: 'who', content: s.owner },
      {
        key: 'days',
        content: (
          <Box xcss={xcss({ width: '80px' })}>
            <Textfield type="number" aria-label={`Agreed days for ${s.name}`} defaultValue={String(s.days)} onChange={(e) => setStepDays({ ...stepDays, [s.key]: e.target.value })} />
          </Box>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center">
        <Button appearance="subtle" onClick={onCancel} isDisabled={saving}>All orders</Button>
        <Heading size="medium">Add your own order</Heading>
      </Inline>
      <Text>The order becomes a Jira work item and each step a subtask. After that, mark a step Done when it is finished and Whose Days keeps the count.</Text>
      <Inline space="space.200" rowSpace="space.150" shouldWrap>
        <Field id="po" label="Order number"><Textfield id="po" placeholder="PO-1001" onChange={set('po')} /></Field>
        <Field id="buyer" label="Buyer"><Textfield id="buyer" onChange={set('buyer')} /></Field>
        <Field id="contact" label="Buyer's contact (optional)"><Textfield id="contact" onChange={set('contact')} /></Field>
        <Field id="style" label="Style"><Textfield id="style" onChange={set('style')} /></Field>
        <Field id="quantity" label="Pieces"><Textfield id="quantity" type="number" onChange={set('quantity')} /></Field>
        <Field id="kg" label="Weight per piece, kg (optional)"><Textfield id="kg" type="number" onChange={set('kgPerPiece')} /></Field>
        <Field id="start" label="Start date"><DatePicker id="start" name="start" defaultValue={values.start} onChange={setDate('start')} /></Field>
        <Field id="exf" label="Agreed ex-factory date"><DatePicker id="exf" name="exf" defaultValue={values.plannedExFactory} onChange={setDate('plannedExFactory')} /></Field>
      </Inline>
      <Text>
        <Strong>{length === null ? 'Check the agreed days below.' : `These steps take ${length} days. `}</Strong>
        {earliest ? `The earliest ex-factory date from this start is ${fmt(earliest)}.` : ''}
      </Text>
      <DynamicTable caption="Agreed days per step. Change them to match your Time & Action plan." head={head} rows={rows} />
      {errors.length ? (
        <SectionMessage appearance="error" title="Please check the form">
          {errors.map((e, i) => <Text key={i}>{e}</Text>)}
        </SectionMessage>
      ) : null}
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" onClick={save} isDisabled={saving}>Add order</Button>
        <Button appearance="subtle" onClick={onCancel} isDisabled={saving}>Cancel</Button>
        {saving ? <Spinner label="Adding the order" /> : null}
      </Inline>
    </Stack>
  );
}
