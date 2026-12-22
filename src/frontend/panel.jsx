// Panel on a Jira work item: the order's whose-days view, right where the merchandiser works.
// Works on the order and on any of its T&A steps (it shows the parent order).
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Text, SectionMessage, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';
import { OrderDetail } from './shared.jsx';

function Panel() {
  const [state, setState] = useState(null);

  useEffect(() => {
    invoke('getOrderForIssue')
      .then(setState)
      .catch((e) => setState({ error: String(e && e.message ? e.message : e) }));
  }, []);

  if (!state) return <Spinner label="Loading order" />;
  if (state.error) return <SectionMessage appearance="error" title="Could not load"><Text>{state.error}</Text></SectionMessage>;
  if (!state.order) {
    return <Text>This work item is not a Whose Days order or step. Orders carry the label whose-days-order; open the Whose Days project page to load the sample season.</Text>;
  }
  return <OrderDetail order={state.order} />;
}

ForgeReconciler.render(
  <React.StrictMode>
    <Panel />
  </React.StrictMode>,
);
