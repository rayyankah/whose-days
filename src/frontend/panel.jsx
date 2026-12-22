// Panel on a Jira work item: the order's whose-days view, right where the merchandiser works.
// Works on the order and on any of its T&A steps (it shows the parent order).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Text, SectionMessage, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';
import { OrderDetail } from './shared.jsx';

function Panel() {
  const [state, setState] = useState(null);

  const [saved, setSaved] = useState(null);

  const load = () => invoke('getOrderForIssue')
    .then(setState)
    .catch((e) => setState({ error: String(e && e.message ? e.message : e) }));
  useEffect(() => { load(); }, []);

  if (!state) return <Spinner label="Loading order" />;
  if (state.error) return <SectionMessage appearance="error" title="Could not load"><Text>{state.error}</Text></SectionMessage>;
  if (!state.order) {
    return <Text>This work item is not a Whose Days order or step. Add an order, or load the sample season, on the Whose Days page of this project.</Text>;
  }
  return (
    <Stack space="space.150">
      {saved ? <SectionMessage appearance="success"><Text>{saved}</Text></SectionMessage> : null}
      <OrderDetail
        key={state.order.plannedExFactory}
        order={state.order}
        onSaved={(message) => { setSaved(message); setState(null); load(); }}
      />
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
