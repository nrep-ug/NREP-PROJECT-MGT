'use client';

/**
 * Clean Cooking → Participants: the participant log (one row per event).
 * Every breakdown must add up to the total before it can be saved, unless it
 * is ticked "not recorded". Imported rows that didn't add up are flagged
 * "Needs review" until someone fixes and saves them.
 *
 * New events must name the activity they delivered: in a project with a
 * logframe, the logframe activity (outcome → output → activity, stored as its
 * code); otherwise the project activity. Imported history may be unlinked.
 * Opening this panel with `initialActivity` (from an activity page) starts a
 * new event for it.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Alert, Badge, Button, Form, Modal, Spinner } from 'react-bootstrap';
import {
  useCleanCookingDataOwners,
  useCleanCookingMutation,
  useCleanCookingParticipants,
} from '@/hooks/useCleanCooking';
import { useProjectMilestones } from '@/hooks/useProjects';
import { useLogframe } from '@/hooks/useLogframe';
import LogframeActivityPicker from '@/components/logframe/LogframeActivityPicker';
import DownloadExcelButton, { excelFileName } from '@/components/ui/DownloadExcelButton';
import MetricCard from '@/components/ui/MetricCard';
import SectionCard from '@/components/ui/SectionCard';
import EmptyState from '@/components/ui/EmptyState';
import { EXHIBITION_FACTOR, EXHIBITION_MAX_DAYS, EXHIBITION_MIN_DAYS, PARTICIPANT_OPTIONS, exhibitionDays, participantLabel, peopleReached, summarizeParticipantLog } from '@/lib/cleanCooking/participantDomain';
import { inPeriod } from '@/lib/cleanCooking/period';
import { placeOf } from '@/lib/cleanCooking/adminUnits';
import PlaceSelect from './PlaceSelect';
import styles from './CleanCooking.module.css';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const CONTEXT_SHORT = { humanitarian: 'Humanitarian', development: 'Development' };

const NUMBER_KEYS = ['exhibitionDays', 'total', 'male', 'female', 'age18to24', 'age25to35', 'age36plus', 'ugandan', 'refugee', 'foreigner', 'maleRefugee', 'femaleRefugee', 'disabilityYes'];
const EMPTY = {
  source: 'nrep', engagementType: 'awareness_outreach', engagementOther: '', eventName: '', description: '',
  activityDate: '', startDate: '', endDate: '', activityId: '', logframeCode: '', district: '', subcountyCode: '', placeOther: '', venue: '', context: 'development', audience: '', responsiblePerson: '',
  ageSplitEstimated: false, isExhibition: false, notRecorded: [],
  exhibitionDays: '',
  ...Object.fromEntries(NUMBER_KEYS.map((k) => [k, ''])),
};

function toForm(event, preset) {
  if (!event) return { ...EMPTY, ...preset };
  const form = { ...EMPTY };
  for (const key of Object.keys(EMPTY)) if (event[key] !== null && event[key] !== undefined) form[key] = event[key];
  for (const key of NUMBER_KEYS) form[key] = event[key] === null || event[key] === undefined ? '' : String(event[key]);
  form.notRecorded = event.notRecorded || [];
  return form;
}

const shortDate = (d) => (d ? new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
/** The day the activity was held, e.g. "12 Mar 2025". */
export const eventDates = (e) => shortDate(e.activityDate);
/** The event span when it ran over several days, e.g. "11 Mar 2025 – 14 Mar 2025". */
export const eventSpan = (e) => (e.startDate && e.endDate ? `${shortDate(e.startDate)} – ${shortDate(e.endDate)}` : '');
/** Who typed the event in; imported history has no person. */
export const enteredByText = (e) => (e.isMine ? 'You' : e.enteredBy || (e.importKey ? 'Imported' : 'Unknown'));
const recordedOn = (e) => e.recordedOn || e.$createdAt?.slice(0, 10) || '';
const activityLabel = (a) => `${a.activityCode ? `${a.activityCode} ` : ''}${a.name}${a.startDate ? ` (${shortDate(a.startDate)} – ${shortDate(a.dueDate)})` : ''}`;

const n = (v) => (v === '' || v === null || v === undefined ? 0 : Number(v));

const EXHIBITION_DAY_CHOICES = Array.from({ length: EXHIBITION_MAX_DAYS - EXHIBITION_MIN_DAYS + 1 }, (_, i) => EXHIBITION_MIN_DAYS + i);

/** Days between the event dates, when that is one of the choices; otherwise blank. */
function daysFromDates(f) {
  if (!f.startDate || !f.endDate || f.endDate < f.startDate) return '';
  const days = exhibitionDays({ startDate: f.startDate, endDate: f.endDate });
  return EXHIBITION_DAY_CHOICES.includes(days) ? String(days) : '';
}

/** Live "people reached" for an exhibition: counted × 0.8 × days. */
function ExhibitionEstimate({ form }) {
  const days = n(form.exhibitionDays);
  // Only a valid choice (2–9 days) gives a sum; anything else waits for one.
  if (!n(form.total) || !EXHIBITION_DAY_CHOICES.includes(days)) return null;
  return (
    <Form.Text>
      People reached: {fmt(form.total)} × {EXHIBITION_FACTOR} × {fmt(days)} day{days === 1 ? '' : 's'} = <strong>{fmt(peopleReached({ total: n(form.total), isExhibition: true, exhibitionDays: days }))}</strong>
    </Form.Text>
  );
}

/** One breakdown (sex / age / nationality): inputs + live "adds up" check + "not recorded". */
function Breakdown({ title, group, parts, form, set, toggleNotRecorded, children }) {
  const off = form.notRecorded.includes(group);
  const sum = parts.reduce((s, [key]) => s + n(form[key]), 0);
  const total = n(form.total);
  const ok = total > 0 && sum === total;
  return (
    <fieldset className={styles.breakdown}>
      <div className="d-flex justify-content-between align-items-center mb-1">
        <legend className="h6 fw-bold mb-0 w-auto">{title}</legend>
        <span className="small">
          {off ? <span className="text-muted">Not recorded</span>
            : ok ? <span className="text-success"><i className="bi bi-check-circle me-1" />Adds up</span>
              : <span className="text-danger"><i className="bi bi-exclamation-circle me-1" />{fmt(sum)} of {fmt(total)}</span>}
        </span>
      </div>
      <div className="row g-2">
        {parts.map(([key, label]) => (
          <Form.Group key={key} className="col">
            <Form.Label className="small mb-0">{label}</Form.Label>
            <Form.Control type="number" min="0" step="1" inputMode="numeric" value={form[key]} onChange={set(key)} disabled={off} />
          </Form.Group>
        ))}
      </div>
      {children}
      <Form.Check
        className="small mt-1"
        id={`nr-${group}`}
        label="Not recorded at this event"
        checked={off}
        onChange={() => toggleNotRecorded(group)}
      />
    </fieldset>
  );
}

/** The activities to choose from, with the person's own ones first. */
function ActivityOptions({ activities, userId }) {
  const option = (a) => <option key={a.$id} value={a.$id}>{activityLabel(a)}</option>;
  const mine = activities.filter((a) => a.assignedTo?.includes(userId));
  if (!mine.length) return activities.map(option);
  return (
    <>
      <optgroup label="My activities">{mine.map(option)}</optgroup>
      <optgroup label="Other activities">{activities.filter((a) => !mine.includes(a)).map(option)}</optgroup>
    </>
  );
}

function EventModal({ show, onHide, projectId, userId, event, preset, activities, logframeItems, codeOf, canAdd, canPublish = false, showToast }) {
  const mutation = useCleanCookingMutation(projectId);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState(0); // remounts the place picker each time the form opens
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const toggleNotRecorded = (group) => setForm((f) => ({
    ...f, notRecorded: f.notRecorded.includes(group) ? f.notRecorded.filter((g) => g !== group) : [...f.notRecorded, group],
  }));
  const blocked = !canAdd?.[form.context];
  const today = new Date().toISOString().slice(0, 10);
  // Imported history may stay unlinked; everything else needs an activity.
  const activityRequired = !event || Boolean(event.activityId || event.logframeCode) || !event.importKey;
  const useLogframeCodes = logframeItems.some((i) => i.level === 'activity');

  // Quality assurance saves and publishes in one go; the map needs an official sub-county.
  const [publishing, setPublishing] = useState(null); // null | true (publish) | false (take off the map)
  const placed = Boolean(placeOf(form.subcountyCode));
  const submit = (e) => {
    e.preventDefault();
    setError('');
    const publishTo = e.nativeEvent?.submitter?.dataset?.publish;
    const wantPublic = publishTo === 'yes' ? true : publishTo === 'no' ? false : null;
    const body = { ...form };
    for (const key of NUMBER_KEYS) body[key] = form[key] === '' ? null : Number(form[key]);
    setPublishing(wantPublic);
    mutation.mutateAsync(event ? { path: `/participants/${event.$id}`, method: 'PATCH', body } : { path: '/participants', method: 'POST', body })
      .then(async (saved) => {
        const id = saved?.event?.$id || event?.$id;
        if (wantPublic !== null && id) {
          await mutation.mutateAsync({ path: `/participants/${id}/publish`, method: 'PATCH', body: { publicMap: wantPublic } });
          showToast?.(wantPublic ? 'Saved and published to the public map.' : 'Saved and taken off the public map.', 'success');
        } else {
          showToast?.(event ? 'Event updated.' : 'Event added.', 'success');
        }
        onHide();
      })
      .catch((err) => setError(err.message))
      .finally(() => setPublishing(null));
  };

  return (
    <Modal
      show={show}
      onHide={onHide}
      onEnter={() => {
        setError('');
        const next = toForm(event, preset);
        // Events linked to a project activity set up from the logframe show its code.
        if (!next.logframeCode && next.activityId) next.logframeCode = codeOf(next.activityId) || '';
        setForm(next);
        setOpened((n) => n + 1);
      }}
      centered
      size="xl"
      scrollable
    >
      {/* The form sits between .modal-content and .modal-body, so it must pass on
          the flex column and height limit, or the scrollable body can't scroll. */}
      <Form onSubmit={submit} className={styles.modalForm}>
        <Modal.Header closeButton><Modal.Title as="h2" className="h5">{event ? 'Edit event' : 'Add an event'}</Modal.Title></Modal.Header>
        <Modal.Body>
          {event?.reviewStatus === 'needs_review' && (
            <Alert variant="warning" className="small">
              <strong>Needs review.</strong> {event.reviewNotes} Fix the numbers (or tick “Not recorded”) and save to mark it checked.
            </Alert>
          )}
          {error && <Alert variant="danger">{error}</Alert>}
          {blocked && <Alert variant="secondary" className="small">Only the {CONTEXT_SHORT[form.context].toLowerCase()} data owners can save this record.</Alert>}

          <div className="row g-4">
          <div className="col-lg-6">
          <h3 className="h6 fw-bold mb-2">The event</h3>
          <div className="row g-2">
            {useLogframeCodes ? (
              <Form.Group className="col-12 mb-2">
                <Form.Label>Logframe activity {!activityRequired && <span className="text-muted small">(optional for imported events)</span>}</Form.Label>
                <LogframeActivityPicker
                  items={logframeItems}
                  value={form.logframeCode}
                  required={activityRequired}
                  onChange={(code) => setForm((f) => ({ ...f, logframeCode: code }))}
                />
              </Form.Group>
            ) : (
            <Form.Group className="col-12 mb-2">
              <Form.Label>Project activity {!activityRequired && <span className="text-muted small">(optional for imported events)</span>}</Form.Label>
              {activities.length === 0 ? (
                <Alert variant="secondary" className="small mb-0">
                  This project has no activities yet. <Link href={`/projects/${projectId}/milestones/new`}>Create the activity</Link> first, then log its participants.
                </Alert>
              ) : (
                <Form.Select value={form.activityId} onChange={set('activityId')} required={activityRequired}>
                  <option value="">{activityRequired ? 'Choose the activity…' : 'Not linked'}</option>
                  <ActivityOptions activities={activities} userId={userId} />
                </Form.Select>
              )}
            </Form.Group>
            )}
            <Form.Group className="col-sm-6 mb-2">
              <Form.Label>Who ran it?</Form.Label>
              <div>
                {PARTICIPANT_OPTIONS.source.map((o) => (
                  <Form.Check inline type="radio" key={o.value} id={`src-${o.value}`} name="source" label={o.label} checked={form.source === o.value} onChange={() => setForm((f) => ({ ...f, source: o.value, isExhibition: o.value === 'nrep' && f.isExhibition }))} />
                ))}
              </div>
            </Form.Group>
            <Form.Group className="col-sm-6 mb-2">
              <Form.Label>Setting</Form.Label>
              <div>
                {PARTICIPANT_OPTIONS.context.map((o) => (
                  <Form.Check inline type="radio" key={o.value} id={`ctx-${o.value}`} name="context" label={o.short} checked={form.context === o.value} onChange={() => setForm((f) => ({ ...f, context: o.value }))} />
                ))}
              </div>
            </Form.Group>
            <Form.Group className="col-sm-6 mb-2" controlId="pl-audience">
              <Form.Label>Category</Form.Label>
              <Form.Select value={form.audience} onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))}>
                <option value="">Choose who it mainly reached…</option>
                {PARTICIPANT_OPTIONS.audience.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Form.Select>
            </Form.Group>
            {form.source === 'nrep' && (
              <Form.Group className="col-sm-6 mb-2">
                <Form.Label htmlFor="is-exhibition">Exhibition</Form.Label>
                <Form.Check
                  type="switch"
                  id="is-exhibition"
                  label={form.isExhibition ? 'Yes' : 'No'}
                  checked={form.isExhibition}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setForm((f) => ({
                      ...f,
                      isExhibition: on,
                      // Start from the event dates when they are already filled in.
                      exhibitionDays: on && f.exhibitionDays === '' ? daysFromDates(f) : f.exhibitionDays,
                    }));
                  }}
                />
              </Form.Group>
            )}
            {form.source === 'nrep' && form.isExhibition && (
              <Form.Group className="col-sm-6 mb-2">
                <Form.Label>Days of the exhibition</Form.Label>
                <Form.Select value={form.exhibitionDays} onChange={set('exhibitionDays')} required>
                  <option value="">Choose…</option>
                  {EXHIBITION_DAY_CHOICES.map((d) => <option key={d} value={String(d)}>{d} days</option>)}
                </Form.Select>
              </Form.Group>
            )}
            {form.source === 'third_party' && (
              <Form.Group className="col-12 mb-2">
                <Form.Label>Partner event name</Form.Label>
                <Form.Control value={form.eventName} onChange={set('eventName')} maxLength={200} required placeholder="e.g. World Refugee Day, Kiryandongo" />
              </Form.Group>
            )}
            <Form.Group className="col-sm-6 mb-2">
              <Form.Label>Type of engagement</Form.Label>
              <Form.Select value={form.engagementType} onChange={set('engagementType')}>
                {PARTICIPANT_OPTIONS.engagementType.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Form.Select>
            </Form.Group>
            {form.engagementType === 'other' && (
              <Form.Group className="col-sm-6 mb-2">
                <Form.Label>Which type?</Form.Label>
                <Form.Control value={form.engagementOther} onChange={set('engagementOther')} maxLength={120} required />
              </Form.Group>
            )}
            <Form.Group className="col-sm-4 mb-2">
              <Form.Label>Activity date</Form.Label>
              <Form.Control type="date" value={form.activityDate} onChange={set('activityDate')} required max={today} />
              <Form.Text>The day it was held</Form.Text>
            </Form.Group>
            <Form.Group className="col-6 col-sm-4 mb-2">
              <Form.Label>Event start</Form.Label>
              <Form.Control type="date" value={form.startDate} onChange={set('startDate')} max={form.activityDate || today} />
              <Form.Text>If it ran several days</Form.Text>
            </Form.Group>
            <Form.Group className="col-6 col-sm-4 mb-2">
              <Form.Label>Event end</Form.Label>
              <Form.Control type="date" value={form.endDate} onChange={set('endDate')} min={form.activityDate || undefined} />
            </Form.Group>
            <div className="col-12 mb-2">
              <PlaceSelect
                key={opened}
                idPrefix="event-place"
                value={form}
                onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
                requirePlace={!event}
              />
            </div>
            <Form.Group className="col-sm-6 mb-2">
              <Form.Label>Venue / settlement <span className="text-muted small">(optional)</span></Form.Label>
              <Form.Control value={form.venue} onChange={set('venue')} maxLength={160} placeholder="e.g. Nakivale, Bombo Barracks" />
            </Form.Group>
            <Form.Group className="col-sm-6 mb-2">
              <Form.Label>Responsible person</Form.Label>
              <Form.Control value={form.responsiblePerson} onChange={set('responsiblePerson')} maxLength={120} />
            </Form.Group>
            <Form.Group className="col-12 mb-3">
              <Form.Label>What happened / NREP’s role <span className="text-muted small">(optional)</span></Form.Label>
              <Form.Control as="textarea" rows={2} value={form.description} onChange={set('description')} maxLength={1000} />
            </Form.Group>
            {event && (
              <div className="col-12 small text-muted">
                Entered by {event.isMine ? 'you' : enteredByText(event)} on {shortDate(recordedOn(event))}{event.importKey ? ' (KoBo submission)' : ''}
              </div>
            )}
          </div>
          </div>

          <div className="col-lg-6">
          <div className={styles.participantsSide}>
          <h3 className="h6 fw-bold mb-2">Participants</h3>
          <Form.Group className="mb-2" style={{ maxWidth: 220 }}>
            <Form.Label>{form.isExhibition ? 'Participants counted' : 'Total participants'}</Form.Label>
            <Form.Control type="number" min="1" step="1" inputMode="numeric" value={form.total} onChange={set('total')} required />
            {form.isExhibition && <ExhibitionEstimate form={form} />}
          </Form.Group>

          <Breakdown title="Sex" group="sex" parts={[['male', 'Male'], ['female', 'Female']]} form={form} set={set} toggleNotRecorded={toggleNotRecorded} />
          <Breakdown title="Age" group="age" parts={[['age18to24', '18–24'], ['age25to35', '25–35'], ['age36plus', '36+']]} form={form} set={set} toggleNotRecorded={toggleNotRecorded}>
            {form.ageSplitEstimated && <div className="small text-muted mt-1">18–24 / 25–35 split is an estimate (the form recorded “below 35”).</div>}
          </Breakdown>
          <Breakdown title="Nationality" group="nationality" parts={[['ugandan', 'Ugandans'], ['refugee', 'Refugees'], ['foreigner', 'Foreigners']]} form={form} set={set} toggleNotRecorded={toggleNotRecorded}>
            {n(form.refugee) > 0 && !form.notRecorded.includes('nationality') && (
              <div className="row g-2 mt-1">
                <Form.Group className="col-6 col-sm-4">
                  <Form.Label className="small mb-0">Refugee men <span className="text-muted">(optional)</span></Form.Label>
                  <Form.Control type="number" min="0" step="1" value={form.maleRefugee} onChange={set('maleRefugee')} />
                </Form.Group>
                <Form.Group className="col-6 col-sm-4">
                  <Form.Label className="small mb-0">Refugee women <span className="text-muted">(optional)</span></Form.Label>
                  <Form.Control type="number" min="0" step="1" value={form.femaleRefugee} onChange={set('femaleRefugee')} />
                </Form.Group>
              </div>
            )}
          </Breakdown>
          <fieldset className={styles.breakdown}>
            <legend className="h6 fw-bold mb-1 w-auto">Disability</legend>
            <Form.Group style={{ maxWidth: 220 }}>
              <Form.Label className="small mb-0">People with a disability</Form.Label>
              <Form.Control type="number" min="0" step="1" value={form.disabilityYes} onChange={set('disabilityYes')} disabled={form.notRecorded.includes('disability')} />
            </Form.Group>
            <Form.Check className="small mt-1" id="nr-disability" label="Not recorded at this event" checked={form.notRecorded.includes('disability')} onChange={() => toggleNotRecorded('disability')} />
          </fieldset>
          </div>
          </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          {canPublish && (
            <span className="small text-muted me-auto">
              {event?.publicMap
                ? <><i className="bi bi-globe-americas me-1" />On the public map. Saving keeps it there.</>
                : placed ? 'Quality assurance: check the figures, then publish.' : 'Choose the sub-county from the list to publish this event.'}
            </span>
          )}
          <Button variant="light" onClick={onHide}>Cancel</Button>
          {canPublish && event?.publicMap && (
            <Button type="submit" variant="outline-secondary" data-publish="no" disabled={mutation.isPending || blocked}>
              {publishing === false ? 'Saving…' : 'Save and take off the map'}
            </Button>
          )}
          <Button type="submit" className={canPublish && !event?.publicMap ? styles.secondaryButton : styles.primaryButton} disabled={mutation.isPending || blocked}>
            {mutation.isPending && publishing === null ? 'Saving…' : 'Save event'}
          </Button>
          {canPublish && !event?.publicMap && (
            <Button type="submit" className={styles.primaryButton} data-publish="yes" disabled={mutation.isPending || blocked || !placed} title={placed ? 'Save, then show this event on the public map' : 'Choose the sub-county from the list first'}>
              <i className="bi bi-globe-americas me-1" />{publishing ? 'Publishing…' : 'Save and publish'}
            </Button>
          )}
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

/** Managers choose who may edit humanitarian and development records. */
function DataOwners({ projectId, showToast }) {
  const query = useCleanCookingDataOwners(projectId);
  const mutation = useCleanCookingMutation(projectId);
  const [open, setOpen] = useState(false);
  if (!query.data) return null;
  const { owners, members, canManage } = query.data;
  const nameOf = (id) => members.find((m) => m.userId === id)?.name || 'Former member';
  const toggle = (context, userId) => {
    const current = owners[context] || [];
    const userIds = current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId];
    mutation.mutate({ path: '/data-owners', method: 'PUT', body: { context, userIds } }, {
      onSuccess: () => showToast?.('Data owners updated.', 'success'),
      onError: (err) => showToast?.(err.message, 'danger'),
    });
  };

  return (
    <div className={`${styles.ownersBar} mb-3`}>
      <div className="small">
        <i className="bi bi-shield-lock me-1" />
        <strong>Data owners:</strong>{' '}
        {['humanitarian', 'development'].map((c, i) => (
          <span key={c}>{i ? ' · ' : ''}{CONTEXT_SHORT[c]}: {owners[c]?.length ? owners[c].map(nameOf).join(', ') : 'anyone on the team'}</span>
        ))}
        {canManage && <Button size="sm" variant="link" className="p-0 ms-2 align-baseline" onClick={() => setOpen((o) => !o)}>{open ? 'Done' : 'Change'}</Button>}
      </div>
      {open && (
        <div className="row g-3 mt-1">
          {['humanitarian', 'development'].map((c) => (
            <div key={c} className="col-sm-6">
              <div className="small fw-bold mb-1">{CONTEXT_SHORT[c]} records</div>
              {members.length === 0 && <div className="small text-muted">Nobody is on this project’s team yet.</div>}
              {members.map((m) => (
                <Form.Check key={m.userId} id={`own-${c}-${m.userId}`} className="small" label={m.name}
                  checked={(owners[c] || []).includes(m.userId)} disabled={mutation.isPending} onChange={() => toggle(c, m.userId)} />
              ))}
            </div>
          ))}
          <div className="col-12 small text-muted">Tick the people who may add and change these records. If nobody is ticked, everyone on the team can add events and change their own; Team Leads can change any. Project managers can always edit.</div>
        </div>
      )}
    </div>
  );
}

/** The events on screen as a spreadsheet: one row per event, every breakdown. */
function eventSheet(events, { eventCode, logframeTitle, activityName }) {
  const off = (e, group, v) => (e.notRecorded?.includes(group) ? '' : v ?? '');
  return {
    name: 'Participant log',
    widths: [12, 12, 12, 12, 34, 30, 12, 34, 12, 16, 18, 20, 20, 14, 16, 22, 18, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 12, 14, 12, 12],
    rows: [
      ['Date held', 'Start', 'End', 'Activity code', 'Activity', 'Event', 'Who ran it', 'Type', 'Region', 'District', 'County', 'Sub-county / place', 'Venue', 'Context', 'Category', 'Responsible', 'Entered by',
        'Total', 'Male', 'Female', 'Age 18–24', 'Age 25–35', 'Age 36+', 'Ugandans', 'Refugees', 'Foreigners', 'Refugee men', 'Refugee women', 'With a disability',
        'Exhibition days', 'People reached', 'Review', 'On public map'],
      ...events.map((e) => [
        e.activityDate || '', e.startDate || '', e.endDate || '', eventCode(e) || '', logframeTitle[eventCode(e)] || activityName[e.activityId] || '',
        e.eventName || '', e.source === 'third_party' ? 'Partner' : 'NREP',
        e.engagementType === 'other' ? e.engagementOther || 'Other' : participantLabel('engagementType', e.engagementType),
        placeOf(e.subcountyCode)?.region || '', e.district || '', placeOf(e.subcountyCode)?.county || '', placeOf(e.subcountyCode)?.subcounty || e.placeOther || '', e.venue || '', participantLabel('context', e.context), e.audience ? participantLabel('audience', e.audience).split(' (')[0] : '', e.responsiblePerson || '', enteredByText(e),
        e.total ?? '', off(e, 'sex', e.male), off(e, 'sex', e.female), off(e, 'age', e.age18to24), off(e, 'age', e.age25to35), off(e, 'age', e.age36plus),
        off(e, 'nationality', e.ugandan), off(e, 'nationality', e.refugee), off(e, 'nationality', e.foreigner), e.maleRefugee ?? '', e.femaleRefugee ?? '',
        off(e, 'disability', e.disabilityYes), e.exhibitionDays ?? '', peopleReached(e), e.reviewStatus === 'needs_review' ? 'Needs review' : 'Checked', e.publicMap ? 'Yes' : '',
      ]),
    ],
  };
}

export default function ParticipantsPanel({ projectId, period, userId, access, showToast, initialActivity = null }) {
  const query = useCleanCookingParticipants(projectId);
  const activitiesQuery = useProjectMilestones(projectId);
  const activities = useMemo(() => activitiesQuery.data || [], [activitiesQuery.data]);
  const activityName = useMemo(() => Object.fromEntries(activities.map((a) => [a.$id, a.name])), [activities]);
  const logframeQuery = useLogframe(projectId);
  const logframeItems = useMemo(() => logframeQuery.data?.items || [], [logframeQuery.data]);
  const useLogframeCodes = logframeItems.some((i) => i.level === 'activity');
  const logframeTitle = useMemo(() => Object.fromEntries(logframeItems.map((i) => [i.code, i.title])), [logframeItems]);
  // Project activities set up from the logframe carry its code.
  const codeOf = useMemo(() => {
    const byId = Object.fromEntries(activities.filter((a) => a.logframeItemId && a.activityCode).map((a) => [a.$id, a.activityCode]));
    return (activityId) => byId[activityId] || null;
  }, [activities]);
  const eventCode = (e) => e.logframeCode || codeOf(e.activityId);
  const mutation = useCleanCookingMutation(projectId);
  const [editing, setEditing] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [source, setSource] = useState('nrep');
  const [onlyReview, setOnlyReview] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [search, setSearch] = useState('');
  const [activityFilter, setActivityFilter] = useState(initialActivity || '');
  const [preset, setPreset] = useState(null);

  // Arriving from an activity page: show its events and start a new one for it.
  useEffect(() => {
    if (!initialActivity) return;
    setActivityFilter(initialActivity);
    setSource('all');
    setPreset({ activityId: initialActivity, logframeCode: '' });
    setShowAdd(true);
  }, [initialActivity]);

  const events = useMemo(() => (query.data?.events || []).filter((e) => inPeriod(e.activityDate, period)), [query.data, period]);
  const summary = useMemo(() => summarizeParticipantLog(events), [events]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => (source === 'all' || e.source === source)
      && (!activityFilter || (activityFilter === 'none' ? !e.activityId && !e.logframeCode
        : activityFilter.startsWith('code:') ? (e.logframeCode || codeOf(e.activityId)) === activityFilter.slice(5)
          : e.activityId === activityFilter))
      && (!onlyMine || e.isMine)
      && (!onlyReview || e.reviewStatus === 'needs_review')
      && (!q || `${e.district} ${e.venue || ''} ${e.eventName || ''} ${e.engagementOther || ''} ${e.responsiblePerson || ''} ${e.enteredBy || ''}`.toLowerCase().includes(q)));
  }, [events, source, onlyReview, onlyMine, search, activityFilter, codeOf]);
  // Logframe activities that have events, for the filter.
  const linkedCodes = useMemo(() => [...new Set(events.map((e) => e.logframeCode || codeOf(e.activityId)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [events, codeOf]);

  if (query.isLoading) return <div className="text-center py-5"><Spinner animation="border" /></div>;
  if (query.error) return <Alert variant="warning">{query.error.message}</Alert>;
  const { canAdd, notDeployed } = query.data;
  if (notDeployed) {
    return <Alert variant="info">The participant log table isn’t set up yet. An administrator needs to run <code>npm run schema:clean-cooking -- --apply</code>.</Alert>;
  }
  const { nrep, thirdParty } = summary;
  const anyAdd = canAdd.humanitarian || canAdd.development;
  const mineCount = events.filter((e) => e.isMine).length;
  const needsReview = nrep.needsReview + thirdParty.needsReview;

  const publish = (event) => {
    const publicMap = !event.publicMap;
    mutation.mutate({ path: `/participants/${event.$id}/publish`, method: 'PATCH', body: { publicMap } }, {
      onSuccess: () => showToast?.(publicMap ? 'Shown on the public map.' : 'Removed from the public map.', 'success'),
      onError: (err) => showToast?.(err.message, 'danger'),
    });
  };

  const remove = (event) => {
    if (!window.confirm(`Delete the ${event.district} event of ${eventDates(event)}? This can't be undone.`)) return;
    mutation.mutate({ path: `/participants/${event.$id}`, method: 'DELETE' }, {
      onSuccess: () => showToast?.('Event deleted.', 'success'),
      onError: (err) => showToast?.(err.message, 'danger'),
    });
  };

  return (
    <div>
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="teal" label="People reached (NREP)" value={fmt(nrep.total)} hint={`${fmt(nrep.events)} events`} icon="bi-people" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="blue" label="Women" value={pct(nrep.sex.female, nrep.sex.female + nrep.sex.male)} hint={`${fmt(nrep.sex.female)} of ${fmt(nrep.sex.female + nrep.sex.male)} recorded`} icon="bi-gender-female" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="green" label="Refugees reached" value={fmt(nrep.nationality.refugee)} hint={`${fmt(nrep.context.humanitarian)} people at humanitarian events`} icon="bi-shield-plus" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard label="At partner events" value={fmt(thirdParty.total)} hint={`${fmt(thirdParty.events)} events · counted separately`} icon="bi-people-fill" />
        </div>
      </div>

      <DataOwners projectId={projectId} showToast={showToast} />

      <SectionCard
        title="Participant log"
        description="One row per event. The whole project team sees every entry and who made it."
        action={anyAdd && <Button size="sm" className={styles.primaryButton} onClick={() => { setPreset(!activityFilter || activityFilter === 'none' ? null : activityFilter.startsWith('code:') ? { logframeCode: activityFilter.slice(5) } : { activityId: activityFilter }); setShowAdd(true); }}><i className="bi bi-plus-lg me-1" />Add event</Button>}
        flush
      >
        <div className={`${styles.toolbar} px-3 pt-3`}>
          <div className={styles.toolbarGroup}>
            <Form.Select size="sm" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Who ran it" style={{ maxWidth: 220 }}>
              <option value="nrep">NREP activities ({fmt(nrep.events)})</option>
              <option value="third_party">Partner events ({fmt(thirdParty.events)})</option>
              <option value="all">All events</option>
            </Form.Select>
            <Form.Select size="sm" value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)} aria-label="Activity" style={{ maxWidth: 240 }}>
              <option value="">All activities</option>
              {useLogframeCodes
                ? linkedCodes.map((c) => <option key={c} value={`code:${c}`}>{c} {logframeTitle[c] || ''}</option>)
                : activities.map((a) => <option key={a.$id} value={a.$id}>{a.name}</option>)}
              <option value="none">Not linked to an activity</option>
            </Form.Select>
            <Form.Control size="sm" placeholder="Search district, venue, person…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 260 }} />
            {mineCount > 0 && (
              <Form.Check id="only-mine" className="small" label={`My entries only (${fmt(mineCount)})`} checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} />
            )}
            <DownloadExcelButton
              fileName={excelFileName('participant log', period?.label)}
              disabled={!shown.length}
              getSheets={() => [eventSheet(shown, { eventCode, logframeTitle, activityName })]}
            />
            {needsReview > 0 && (
              <Form.Check id="only-review" className="small" label={`Needs review only (${fmt(needsReview)})`} checked={onlyReview} onChange={(e) => setOnlyReview(e.target.checked)} />
            )}
          </div>
        </div>
        {shown.length === 0 ? (
          <EmptyState icon="bi-clipboard-data" title="No events" text={events.length ? 'Nothing matches the filters.' : period && query.data.events.length ? `No events were held in ${period.label}. Clear the period to see the whole log.` : 'Add the first event, or import the participant log.'} />
        ) : (
          <div className={styles.tableWrap}>
            <table className={`table ${styles.table}`}>
              <thead>
                <tr>
                  <th>Date</th><th>Event</th><th>Where</th><th>Entered by</th>
                  <th className={styles.num}>People</th><th className={styles.num}>Women</th><th className={styles.num}>Refugees</th><th />
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.$id}>
                    <td className="text-nowrap">
                      {eventDates(e)}
                      {eventSpan(e) && <div className="small text-muted">Event {eventSpan(e)}</div>}
                    </td>
                    <td>
                      <div className={styles.strong}>{e.eventName || (e.engagementType === 'other' ? e.engagementOther : participantLabel('engagementType', e.engagementType))}</div>
                      <div className="small text-muted">
                        {e.source === 'third_party' ? 'Partner event' : 'NREP'}{e.responsiblePerson ? ` · ${e.responsiblePerson}` : ''}
                        {e.isExhibition && <span className={`${styles.pill} ms-1`}>Exhibition</span>}
                        {e.context === 'humanitarian' && <span className={`${styles.pill} ms-1`}>Humanitarian</span>}
                        {e.audience && <span className={`${styles.pill} ${styles.pillMuted} ms-1`}>{participantLabel('audience', e.audience).split(' (')[0]}</span>}
                      </div>
                      <div className="small">
                        {eventCode(e) ? (
                          <span>
                            <i className="bi bi-diagram-3 me-1" aria-hidden="true" /><b>{eventCode(e)}</b> {logframeTitle[eventCode(e)] || activityName[e.activityId] || ''}
                            {e.activityId && <Link className="ms-2" href={`/projects/${projectId}/milestones/${e.activityId}`}>Open activity</Link>}
                          </span>
                        ) : e.activityId
                          ? <Link href={`/projects/${projectId}/milestones/${e.activityId}`}><i className="bi bi-flag me-1" />{activityName[e.activityId] || 'Activity'}</Link>
                          : <span className="text-muted">Not linked to an activity</span>}
                      </div>
                    </td>
                    <td>
                      {placeOf(e.subcountyCode) ? <>{placeOf(e.subcountyCode).subcounty}<div className="small text-muted">{e.district}</div></> : <>{e.district}{e.placeOther ? <div className="small text-muted">{e.placeOther}</div> : null}</>}
                      {e.venue ? <div className="small text-muted">{e.venue}</div> : null}
                    </td>
                    <td>
                      {enteredByText(e)}
                      <div className="small text-muted text-nowrap">{shortDate(recordedOn(e))}</div>
                    </td>
                    <td className={styles.num}>{fmt(e.total)}{e.isExhibition && <div className="small text-muted">≈ {fmt(peopleReached(e))} est.</div>}</td>
                    <td className={styles.num}>{e.notRecorded?.includes('sex') ? '—' : fmt(e.female)}</td>
                    <td className={styles.num}>{e.notRecorded?.includes('nationality') ? '—' : fmt(e.refugee)}</td>
                    <td className="text-end text-nowrap">
                      {e.reviewStatus === 'needs_review' && <Badge bg="warning" text="dark" className="me-2" title={e.reviewNotes || ''}>Needs review</Badge>}
                      {e.canEdit && (
                        <Button size="sm" variant="light" onClick={() => setEditing(e)} aria-label="Edit event"><i className="bi bi-pencil" /></Button>
                      )}
                      {!access.canPublish && e.publicMap && (
                        <i className="bi bi-globe-americas ms-2 text-success" title="On the public map. Editing it takes it off until quality assurance publishes it again." aria-label="On the public map" />
                      )}
                      {access.canPublish && (
                        <Button
                          size="sm"
                          variant="light"
                          className={`ms-1 ${e.publicMap ? styles.publishedButton : ''}`}
                          disabled={!placeOf(e.subcountyCode) || mutation.isPending}
                          onClick={() => publish(e)}
                          aria-pressed={Boolean(e.publicMap)}
                          aria-label={e.publicMap ? 'Remove from the public map' : 'Show on the public map'}
                          title={!placeOf(e.subcountyCode) ? 'Add the sub-county to show it on the public map' : e.publicMap ? 'On the public map — click to remove' : 'Show on the public map'}
                        >
                          <i className={`bi ${e.publicMap ? 'bi-globe-americas' : 'bi-globe'}`} />
                        </Button>
                      )}
                      {access.canManage && (
                        <Button size="sm" variant="light" className="ms-1" onClick={() => remove(e)} aria-label="Delete event"><i className="bi bi-trash" /></Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <EventModal
        show={showAdd || Boolean(editing)}
        onHide={() => { setShowAdd(false); setEditing(null); setPreset(null); }}
        projectId={projectId}
        userId={userId}
        event={editing}
        preset={preset}
        activities={activities}
        logframeItems={logframeItems}
        codeOf={codeOf}
        canAdd={canAdd}
        canPublish={Boolean(access.canPublish)}
        showToast={showToast}
      />
    </div>
  );
}
