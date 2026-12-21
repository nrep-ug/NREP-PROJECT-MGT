'use client';

/**
 * Activity page → "People reached": the participant-log events linked to
 * this activity, with a button to log another. Shown on projects with Clean
 * Cooking or only the participant log switched on; renders nothing otherwise.
 */
import { useMemo } from 'react';
import Link from 'next/link';
import { Card } from 'react-bootstrap';
import { useCleanCookingParticipants, useCleanCookingStatus } from '@/hooks/useCleanCooking';
import { participantLabel, peopleReached, summarizeParticipants } from '@/lib/cleanCooking/participantDomain';
import { enteredByText, eventDates } from './ParticipantsPanel';
import styles from './CleanCooking.module.css';

const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

// Events count here when they name this activity, or (for activities set up
// from the logframe) its logframe code.
export default function ActivityPeopleReached({ projectId, activityId, logframeCode = null }) {
  const status = useCleanCookingStatus(projectId);
  const enabled = Boolean(status.data?.enabled || status.data?.participantLog);
  const query = useCleanCookingParticipants(projectId, { enabled });
  const events = useMemo(() => (query.data?.events || []).filter((e) => e.activityId === activityId || (logframeCode && e.logframeCode === logframeCode)), [query.data, activityId, logframeCode]);
  const s = useMemo(() => summarizeParticipants(events), [events]);
  if (!enabled || !query.data || query.data.notDeployed) return null;

  const canLog = query.data.canAdd?.humanitarian || query.data.canAdd?.development;
  const logHref = status.data?.enabled
    ? `/projects/${projectId}?tab=clean-cooking&section=participants&activity=${activityId}`
    : `/projects/${projectId}?tab=people-reached&section=log&activity=${activityId}`;
  const recordedSex = s.sex.female + s.sex.male;

  return (
    <Card className="border-0 shadow-sm mb-4">
      <Card.Body>
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2">
          <h6 className="mb-0"><i className="bi bi-people me-2" />People reached</h6>
          {canLog && (
            <Link href={logHref} className={`btn btn-sm ${styles.primaryButton}`}><i className="bi bi-plus-lg me-1" />Log participants</Link>
          )}
        </div>
        {events.length === 0 ? (
          <div className="small text-muted">No participants logged for this activity yet. Everyone on the project team will see entries here once they are added.</div>
        ) : (
          <>
            <div className="d-flex flex-wrap gap-4 mb-2">
              <div><div className="h4 mb-0">{fmt(s.total)}</div><div className="small text-muted">people · {fmt(s.events)} event{s.events === 1 ? '' : 's'}</div></div>
              <div><div className="h4 mb-0">{pct(s.sex.female, recordedSex)}</div><div className="small text-muted">women</div></div>
              <div><div className="h4 mb-0">{fmt(s.nationality.refugee)}</div><div className="small text-muted">refugees</div></div>
              <div><div className="h4 mb-0">{fmt(s.byDistrict.length)}</div><div className="small text-muted">district{s.byDistrict.length === 1 ? '' : 's'}</div></div>
            </div>
            <div className={styles.tableWrap}>
              <table className={`table ${styles.table}`}>
                <thead><tr><th>Date</th><th>Event</th><th>Where</th><th>Entered by</th><th className={styles.num}>People</th></tr></thead>
                <tbody>
                  {events.map((e) => (
                    <tr key={e.$id}>
                      <td className="text-nowrap">{eventDates(e)}</td>
                      <td>{e.eventName || (e.engagementType === 'other' ? e.engagementOther : participantLabel('engagementType', e.engagementType))}</td>
                      <td>{e.district}{e.venue ? ` · ${e.venue}` : ''}</td>
                      <td>{enteredByText(e)}</td>
                      <td className={styles.num}>{fmt(e.total)}{e.isExhibition && <div className="small text-muted">≈ {fmt(peopleReached(e))} est.</div>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card.Body>
    </Card>
  );
}
