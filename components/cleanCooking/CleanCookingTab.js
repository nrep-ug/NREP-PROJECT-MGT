'use client';

import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Alert, Button, Spinner } from 'react-bootstrap';
import { useCleanCookingMutation, useCleanCookingStatus } from '@/hooks/useCleanCooking';
import { parsePeriod } from '@/lib/cleanCooking/period';
import SectionCard from '@/components/ui/SectionCard';
import CleanCookingDashboard from './CleanCookingDashboard';
import CompanySalesPanel from './CompanySalesPanel';
import CompaniesPanel from './CompaniesPanel';
import ChampionsPanel from './ChampionsPanel';
import FieldReportsPanel from './FieldReportsPanel';
import HubsPanel from './HubsPanel';
import MarketFiguresPanel from './MarketFiguresPanel';
import ParticipantsPanel from './ParticipantsPanel';
import PeriodPicker from './PeriodPicker';
import styles from './CleanCooking.module.css';

const SECTIONS = [
  { key: 'dashboard', label: 'Dashboard', icon: 'bi-speedometer2' },
  { key: 'participants', label: 'Participant log', icon: 'bi-person-lines-fill' },
  { key: 'field', label: 'Field reports', icon: 'bi-clipboard-data' },
  { key: 'figures', label: 'Sales figures', icon: 'bi-bar-chart-line' },
  { key: 'sales', label: 'Company sales', icon: 'bi-receipt' },
  { key: 'companies', label: 'Companies', icon: 'bi-building' },
  { key: 'champions', label: 'Champions', icon: 'bi-people' },
  { key: 'hubs', label: 'Hubs', icon: 'bi-house-gear' },
];

// Sections whose records have no dates: the period can't change them.
const UNDATED = ['companies', 'champions', 'hubs'];

/**
 * Projects → [project] → Clean Cooking.
 * Shown by the project page only when the module is enabled (or to admins,
 * who see the "enable" card).
 * ?section=<key> opens a section; ?period=2025-06..2025-08 limits every
 * section with dates and stays when moving between them; ?activity=<id> (with section=participants)
 * starts a participant entry for that activity (link from an activity page).
 */
export default function CleanCookingTab({ project, user, showToast }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const wanted = searchParams.get('section');
  const section = SECTIONS.some((s) => s.key === wanted) ? wanted : 'dashboard';
  const period = useMemo(() => parsePeriod(searchParams.get('period')), [searchParams]);
  const hrefFor = (key, p) => `/projects/${project.$id}?tab=clean-cooking&section=${key}${p ? `&period=${p.value}` : ''}`;
  const setSection = (key) => router.push(hrefFor(key, period), { scroll: false });
  const setPeriod = (p) => router.replace(hrefFor(section, p), { scroll: false });
  const initialActivity = searchParams.get('activity');
  const status = useCleanCookingStatus(project.$id);
  const mutation = useCleanCookingMutation(project.$id);

  if (status.isLoading) return <div className="text-center py-5"><Spinner animation="border" /></div>;
  if (status.error) return <Alert variant="warning">{status.error.message}</Alert>;

  if (!status.data?.enabled) {
    return (
      <div className={styles.root}>
        <SectionCard>
          <div className={styles.enableCard}>
            <span className={styles.enableIcon}><i className="bi bi-fire" /></span>
            <h2 className="h5 fw-bold">Clean Cooking is not enabled for this project</h2>
            <p className="text-muted mb-3">
              Enabling it adds EPC company sales, champions by district and a dashboard to {project.code}.
            </p>
            {user?.isAdmin ? (
              <Button
                className={styles.primaryButton}
                disabled={mutation.isPending}
                onClick={() => mutation.mutate({ method: 'POST' }, {
                  onSuccess: () => showToast?.('Clean Cooking enabled for this project.', 'success'),
                  onError: (error) => showToast?.(error.message, 'danger'),
                })}
              >
                {mutation.isPending ? 'Enabling…' : 'Enable Clean Cooking'}
              </Button>
            ) : null}
            {user?.isAdmin ? (
              <div className="mt-3 pt-3 border-top">
                <p className="small text-muted mb-2">
                  Only need to log events and the people reached (for example Power for Food)? Switch on just the participant log: the project gets its own <b>People reached</b> tab, with the same form, map and period filter.
                </p>
                <Button
                  variant="outline-secondary"
                  size="sm"
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ method: 'POST', body: { module: 'participant_log' } }, {
                    onSuccess: () => {
                      showToast?.('Participant log switched on. Open the People reached tab.', 'success');
                      router.push(`/projects/${project.$id}?tab=people-reached`);
                    },
                    onError: (error) => showToast?.(error.message, 'danger'),
                  })}
                >
                  <i className="bi bi-person-lines-fill me-1" />Switch on only the participant log
                </Button>
              </div>
            ) : (
              <p className="small text-muted mb-0">Ask an administrator to enable it.</p>
            )}
          </div>
        </SectionCard>
      </div>
    );
  }

  const access = status.data.access || {};
  // Everyone sees the dashboard; other sections only when assigned (lib/cleanCooking/sectionAccess.js).
  const allowed = ['dashboard', ...(access.sections || [])];
  const shown = allowed.includes(section) ? section : 'dashboard';
  // Someone given a section may add and edit in it; deleting stays with owners/managers.
  const panelAccess = { ...access, canWrite: Boolean(access.canWrite || access.canContribute) };

  const picker = <PeriodPicker period={period} onChange={setPeriod} projectStart={project.startDate} undated={UNDATED.includes(shown)} />;

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <span className={styles.eyebrow}><i className="bi bi-fire" />Clean Cooking</span>
          <h2 className={styles.title}>EPC sales, champions &amp; hubs</h2>
          <p className={styles.subtitle}>Electric pressure cooker sales, the champions working in each district, and clean cooking hubs around the country.</p>
        </div>
        <nav className={styles.subnav} aria-label="Clean Cooking sections">
          {SECTIONS.filter((s) => allowed.includes(s.key)).map((s) => (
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

      {shown !== 'dashboard' && <div className={styles.topBar}>{picker}</div>}
      {shown === 'dashboard' && <CleanCookingDashboard projectId={project.$id} projectCode={project.code} period={period} periodPicker={picker} onNavigate={setSection} />}
      {shown === 'participants' && <ParticipantsPanel projectId={project.$id} period={period} userId={user?.authUser?.$id} access={panelAccess} showToast={showToast} initialActivity={initialActivity} />}
      {shown === 'field' && <FieldReportsPanel projectId={project.$id} period={period} access={panelAccess} showToast={showToast} />}
      {shown === 'figures' && <MarketFiguresPanel projectId={project.$id} period={period} />}
      {shown === 'sales' && <CompanySalesPanel projectId={project.$id} period={period} access={panelAccess} showToast={showToast} />}
      {shown === 'companies' && <CompaniesPanel projectId={project.$id} access={panelAccess} showToast={showToast} />}
      {shown === 'champions' && <ChampionsPanel projectId={project.$id} access={panelAccess} showToast={showToast} />}
      {shown === 'hubs' && <HubsPanel projectId={project.$id} access={panelAccess} showToast={showToast} />}
    </div>
  );
}
