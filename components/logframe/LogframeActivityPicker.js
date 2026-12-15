'use client';

import { useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { activityChoices, placeOf } from '@/lib/logframe/activityChoices';

const name = (g) => (g.code ? `${g.code} ${g.title}` : g.title);

/**
 * Choose a logframe activity in three steps: outcome → output → activity
 * (e.g. 2.4 → 2.4.1 → 2.4.1.1). value / onChange carry the activity code.
 */
export default function LogframeActivityPicker({ items, value, onChange, required = false, idPrefix = 'lf' }) {
  const choices = useMemo(() => activityChoices(items), [items]);
  const place = useMemo(() => (value ? placeOf(choices, value) : null), [choices, value]);
  // While no activity is chosen, the outcome and output picked so far; once one
  // is chosen, they follow from its code.
  const [picked, setPicked] = useState({ outcome: null, output: null });
  const outcome = place ? place.outcome : picked.outcome;
  const output = place ? place.output : picked.output;

  const outcomeGroup = choices.find((o) => o.code === outcome);
  const outputs = outcomeGroup?.outputs || [];
  const outputGroup = outputs.find((p) => p.code === output);
  // One choice only: pick it so nobody has to.
  const outputValue = outputGroup ? output : outputs.length === 1 ? outputs[0].code : null;
  const activities = (outputs.find((p) => p.code === outputValue) || {}).activities || [];

  return (
    <div className="row g-2">
      <Form.Group className="col-md-4" controlId={`${idPrefix}-outcome`}>
        <Form.Label className="small mb-0">Outcome</Form.Label>
        <Form.Select size="sm" value={outcome ?? ''} onChange={(e) => { setPicked({ outcome: e.target.value === '' ? null : e.target.value, output: null }); onChange(''); }}>
          <option value="">Choose…</option>
          {choices.map((o) => <option key={o.code || 'none'} value={o.code}>{name(o)}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group className="col-md-4" controlId={`${idPrefix}-output`}>
        <Form.Label className="small mb-0">Output</Form.Label>
        <Form.Select size="sm" value={outputValue ?? ''} disabled={!outcomeGroup} onChange={(e) => { setPicked({ outcome, output: e.target.value }); onChange(''); }}>
          {outputs.length !== 1 && <option value="">Choose…</option>}
          {outputs.map((p) => <option key={p.code || 'none'} value={p.code}>{name(p)}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group className="col-md-4" controlId={`${idPrefix}-activity`}>
        <Form.Label className="small mb-0">Activity</Form.Label>
        <Form.Select size="sm" value={value || ''} disabled={!activities.length} required={required} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose…</option>
          {activities.map((a) => <option key={a.code} value={a.code}>{a.code} {a.title}</option>)}
        </Form.Select>
      </Form.Group>
    </div>
  );
}
