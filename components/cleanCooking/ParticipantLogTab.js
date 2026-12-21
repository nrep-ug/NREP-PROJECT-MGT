'use client';

/**
 * Projects → [project] → People reached: the participant log and its
 * dashboard on their own, for projects that log the people they reach but
 * don't run the rest of Clean Cooking (e.g. Power for Food). Same form,
 * categories, district map and period/calendar filter as Clean Cooking;
 * each project's events stay its own.
 * ?section=dashboard|log, ?period=..., ?activity=<id> (start an entry for it).
 */
import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Spinner } from 'react-bootstrap';
import { useCleanCookingStatus } from '@/hooks/useCleanCooking';
import { parsePeriod } from '@/lib/cleanCooking/period';
import ParticipantsPanel from './ParticipantsPanel';
import PeopleReached from './PeopleReached';
import PeriodPicker from './PeriodPicker';
import styles from './CleanCooking.module.css';

const SECTIONS = [
  { key: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
  { key: 'log', label: 'Participant log', icon: 'bi-person-lines-fill' },
];

export default function ParticipantLogTab({ project, user, showToast }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const wanted = searchParams.get('section');
  const section = SECTIONS.some((s) => s.key === wanted) ? wanted : 'dashboard';
  const period = useMemo(() => parsePeriod(searchParams.get('period')), [searchParams]);
  const hrefFor = (key, p) => `/projects/${project.$id}?tab=people-reached&section=${key}${p ? `&period=${p.value}` : ''}`;
  const setSection = (key) => router.push(hrefFor(key === 'participants' ? 'log' : key, period), { scroll: false });
  const setPeriod = (p) => router.replace(hrefFor(section, p), { scroll: false });
  const status = useCleanCookingStatus(project.$id);

  if (status.isLoading) return <div className="text-center py-5"><Spinner animation="border" /></div>;
  if (status.error) return <Alert variant="warning">{status.error.message}</Alert>;
  if (!status.data?.participantLog) return <Alert variant="secondary">The participant log is not switched on for this project.</Alert>;

  // The log itself opens only for people given the participant log (lib/cleanCooking/sectionAccess.js).
  const access = status.data.access || {};
  const canLog = (access.sections || []).includes('participants');
  const shown = section === 'log' && canLog ? 'log' : 'dashboard';

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}><i className="bi bi-people" />{project.code || project.name}</span>
          <h2 className={styles.title}>People reached</h2>
          <p className={styles.subtitle}>Every event the project runs or takes part in, who was there, and where.</p>
        </div>
        <nav className={styles.subnav} aria-label="People reached sections">
          {SECTIONS.filter((s) => s.key === 'dashboard' || canLog).map((s) => (
            <button
              key={s.key}
              type="button"
              className={`${styles.subnavButton} ${shown === s.key ? styles.subnavActive : ''}`}
              aria-current={shown === s.key ? 'page' : undefined}
              onClick={() => setSection(s.key)}
            >
              <i className={`bi ${s.icon}`} />{s.label}
            </button>
          ))}
        </nav>
      </div>
      <div className={styles.topBar}><PeriodPicker period={period} onChange={setPeriod} projectStart={project.startDate} /></div>
      {shown === 'dashboard' && <PeopleReached projectId={project.$id} period={period} onNavigate={setSection} />}
      {shown === 'log' && (
        <ParticipantsPanel
          projectId={project.$id}
          period={period}
          userId={user?.authUser?.$id}
          access={{ ...access, canWrite: Boolean(access.canWrite || access.canContribute) }}
          showToast={showToast}
          initialActivity={searchParams.get('activity')}
        />
      )}
    </div>
  );
}
