'use client';

/**
 * Logframe → Set up activities: turn logframe activities into project
 * activities the team can work on, each with a responsible person and dates.
 */
import { useMemo, useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';
import { useCreateActivities } from '@/hooks/useLogframe';
import { activityFromItem, compareCodes } from '@/lib/logframe/logframeDomain';
import styles from './SetUpActivities.module.css';

const plural = (n, word) => `${n} ${word.replace(/y$/, n === 1 ? 'y' : 'ies')}`;

export default function SetUpActivities({ show, onHide, projectId, items, team, showToast }) {
  const create = useCreateActivities(projectId);
  // Only what was changed here; the rest comes from the logframe.
  const [edits, setEdits] = useState({});
  const [chosen, setChosen] = useState(() => new Set());
  const [search, setSearch] = useState('');
  const [bulkPerson, setBulkPerson] = useState('');
  const [error, setError] = useState('');

  const waiting = useMemo(() => items
    .filter((i) => i.level === 'activity' && !i.activityId)
    .sort((a, b) => compareCodes(a.code, b.code))
    .map((i) => {
      const { startDate, dueDate } = activityFromItem(i);
      return { id: i.$id, code: i.code, title: i.title, role: i.responsible, startDate: startDate || '', dueDate: dueDate || '', person: '' };
    }), [items]);
  const done = items.filter((i) => i.activityId).length;
  const rows = waiting.map((r) => ({ ...r, ...edits[r.id] }));
  const q = search.trim().toLowerCase();
  const shown = q ? rows.filter((r) => `${r.code} ${r.title} ${r.role || ''}`.toLowerCase().includes(q)) : rows;
  const picked = rows.filter((r) => chosen.has(r.id));
  const allShown = shown.length > 0 && shown.every((r) => chosen.has(r.id));
  const unassigned = picked.filter((r) => !r.person).length;

  const edit = (ids, change) => setEdits((prev) => {
    const next = { ...prev };
    for (const id of ids) next[id] = { ...next[id], ...change };
    return next;
  });
  const choose = (ids, on) => setChosen((prev) => {
    const next = new Set(prev);
    for (const id of ids) { if (on) next.add(id); else next.delete(id); }
    return next;
  });
  const close = () => { setEdits({}); setChosen(new Set()); setSearch(''); setBulkPerson(''); setError(''); onHide(); };

  const save = async () => {
    setError('');
    try {
      const { created } = await create.mutateAsync({
        items: picked.map((r) => ({ itemId: r.id, assignedTo: r.person ? [r.person] : [], startDate: r.startDate, dueDate: r.dueDate })),
      });
      showToast?.(`${plural(created, 'activity')} created.`, 'success');
      close();
    } catch (e) {
      setError(e.message);
    }
  };

  const people = team.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>);

  return (
    <Modal show={show} onHide={close} centered size="xl" scrollable>
      <Modal.Header closeButton><Modal.Title as="h2" className="h5">Set up activities</Modal.Title></Modal.Header>
      <Modal.Body>
        <p className="small text-muted mb-3">
          Tick the logframe activities the team is ready to work on and choose who is responsible. They appear in the project’s Activities tab and on that person’s dashboard.
          {done > 0 && ` ${plural(done, 'activity')} already set up.`}
        </p>
        {error && <Alert variant="danger">{error}</Alert>}
        {team.length === 0 && <Alert variant="warning">Nobody is on this project’s team yet. Add people in the Team tab first, so activities can be given to them.</Alert>}
        {rows.length === 0 ? <p className="mb-0">Every logframe activity is already set up.</p> : (
          <>
            <div className={styles.tools}>
              <Form.Control size="sm" type="search" placeholder="Search code, activity or role…" aria-label="Search activities" value={search} onChange={(e) => setSearch(e.target.value)} />
              <div className={styles.bulk}>
                <Form.Select size="sm" aria-label="Person for all ticked activities" value={bulkPerson} onChange={(e) => setBulkPerson(e.target.value)}>
                  <option value="">Choose a person…</option>{people}
                </Form.Select>
                <Button size="sm" className={styles.secondary} disabled={!bulkPerson || !picked.length} onClick={() => edit(picked.map((r) => r.id), { person: bulkPerson })}>Give to ticked</Button>
              </div>
            </div>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th className={styles.tick}><input type="checkbox" aria-label="Tick all shown" checked={allShown} onChange={(e) => choose(shown.map((r) => r.id), e.target.checked)} /></th>
                  <th className={styles.code}>Code</th><th>Activity</th><th className={styles.person}>Responsible person</th><th className={styles.date}>Start</th><th className={styles.date}>End</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} data-on={chosen.has(r.id) || undefined}>
                    <td className={styles.tick}><input type="checkbox" id={`act-${r.id}`} aria-label={`Set up activity ${r.code}`} checked={chosen.has(r.id)} onChange={(e) => choose([r.id], e.target.checked)} /></td>
                    <td className={styles.code}>{r.code}</td>
                    <td><label htmlFor={`act-${r.id}`}>{r.title}</label></td>
                    <td className={styles.person}>
                      <Form.Select size="sm" aria-label={`Responsible person for ${r.code}`} value={r.person} onChange={(e) => { edit([r.id], { person: e.target.value }); if (e.target.value) choose([r.id], true); }}>
                        <option value="">Choose…</option>{people}
                      </Form.Select>
                      {r.role && <span className={styles.role}>Logframe: {r.role}</span>}
                    </td>
                    <td className={styles.date}><Form.Control size="sm" type="date" aria-label={`Start of ${r.code}`} value={r.startDate} onChange={(e) => edit([r.id], { startDate: e.target.value })} /></td>
                    <td className={styles.date}><Form.Control size="sm" type="date" aria-label={`End of ${r.code}`} min={r.startDate || undefined} value={r.dueDate} onChange={(e) => edit([r.id], { dueDate: e.target.value })} /></td>
                  </tr>
                ))}
                {shown.length === 0 && <tr><td colSpan={6}>Nothing matches the search.</td></tr>}
              </tbody>
            </table>
          </>
        )}
      </Modal.Body>
      <Modal.Footer>
        {unassigned > 0 && <span className="small text-muted me-auto">{unassigned} of the ticked {unassigned === 1 ? 'has' : 'have'} no responsible person yet. You can add one later.</span>}
        <Button variant="light" onClick={close}>{rows.length ? 'Cancel' : 'Close'}</Button>
        {rows.length > 0 && (
          <Button className={styles.primary} disabled={!picked.length || create.isPending} onClick={save}>
            {create.isPending ? 'Creating…' : picked.length ? `Create ${plural(picked.length, 'activity')}` : 'Create activities'}
          </Button>
        )}
      </Modal.Footer>
    </Modal>
  );
}
