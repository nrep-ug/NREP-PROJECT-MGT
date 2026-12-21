'use client';

/**
 * Dashboard: people reached, from the participant log. Recalculated from the
 * saved events every time the page loads, so new entries show up straight away.
 *
 * One "Show" choice drives the whole section: NREP activities (default),
 * partner events, or both combined (only when asked for; never the default).
 * Each chart sits in its own panel that can be collapsed; collapsed panels
 * are left out of the printout.
 */
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Button, Form } from 'react-bootstrap';
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCleanCookingParticipants } from '@/hooks/useCleanCooking';
import { EXHIBITION_FACTOR, summarizeParticipantLog, summarizeParticipants } from '@/lib/cleanCooking/participantDomain';
import { inPeriod } from '@/lib/cleanCooking/period';
import MetricCard from '@/components/ui/MetricCard';
import { stackTotal } from '@/components/ui/stackTotal';
import SectionCard from '@/components/ui/SectionCard';
import EmptyState from '@/components/ui/EmptyState';
import { CollapseToggle, useCollapse } from '@/components/ui/Collapsible';
import styles from './CleanCooking.module.css';

const ReachMap = dynamic(() => import('./ReachMap'), {
  ssr: false,
  loading: () => <div className={styles.mapBox} />,
});
const SOURCES = [
  { value: 'nrep', label: 'NREP activities', noun: 'NREP events' },
  { value: 'exhibitions', label: 'Exhibitions (estimates)', noun: 'exhibitions' },
  { value: 'third_party', label: 'Partner events', noun: 'partner events' },
  { value: 'all', label: 'NREP + partner (combined)', noun: 'events' },
];

const PRIMARY = '#054653';
const SECONDARY = '#14B8A6';
const GREY = '#C9D6DB';
const WOMEN = SECONDARY;
const MEN = PRIMARY;
const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const pct = (part, whole) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');
const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-UG', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const TIP = { background: '#fff', border: '1px solid #DBE7EC', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: 13, lineHeight: 1.5 };
const AXIS = { fontSize: 12, fill: '#667982' };

/** A titled chart panel with a divider under its header; collapsible inside the dashboard. */
function ChartPanel({ id, title, note, control, wide = false, children }) {
  const collapse = useCollapse(`people-${id}`);
  const collapsed = Boolean(collapse?.collapsed);
  return (
    <div className={`${styles.chartPanel} ${wide ? styles.chartPanelWide : ''} print-block`} data-collapsed={collapsed || undefined}>
      <div className={styles.chartPanelHead}>
        <div>
          <h3 className={styles.chartPanelTitle}>{title}</h3>
          {note && !collapsed && <div className="small text-muted">{note}</div>}
        </div>
        <div className="d-flex align-items-center gap-2">
          {!collapsed && control}
          <CollapseToggle state={collapse} label={title} />
        </div>
      </div>
      {!collapsed && <div className={styles.chartPanelBody}>{children}</div>}
    </div>
  );
}

/** One stacked bar for a breakdown, with "not recorded" in grey so it always adds up to the total. */
function SplitBar({ title, parts }) {
  const total = parts.reduce((n, p) => n + p.value, 0);
  if (!total) return null;
  return (
    <div className={styles.splitBlock}>
      <div className="small fw-bold text-muted text-uppercase mb-1">{title}</div>
      <div className={styles.splitBar}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${fmt(p.value)}`} />
        ))}
      </div>
      <div className={styles.mapKey}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label}><span className={styles.keyDot} style={{ background: p.color }} />{p.label} {fmt(p.value)} ({pct(p.value, total)})</span>
        ))}
      </div>
    </div>
  );
}

/** Tooltip for women / men stacked bars: each part and the sum. */
function SexTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div style={TIP}>
      <div style={{ fontWeight: 700 }}>{r.district || label}</div>
      <div><span style={{ color: WOMEN }}>■</span> Women: <strong>{fmt(r.female)}</strong></div>
      <div><span style={{ color: MEN }}>■</span> Men: <strong>{fmt(r.male)}</strong></div>
      {r.sexNotRecorded > 0 && <div><span style={{ color: GREY }}>■</span> Not recorded: {fmt(r.sexNotRecorded)}</div>}
      <div style={{ borderTop: '1px solid #E6EEF1', marginTop: 4, paddingTop: 4 }}>
        Total: <strong>{fmt(r.people)}</strong> people · {fmt(r.events)} event{r.events === 1 ? '' : 's'}
      </div>
    </div>
  );
}

function SizeTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div style={TIP}>
      <div style={{ fontWeight: 700 }}>{label} people per event</div>
      <div>{fmt(row.events)} event{row.events === 1 ? '' : 's'} · {fmt(row.people)} people in total</div>
    </div>
  );
}

/** Women + men (+ not recorded) as one stacked bar per row, with the total at the end. */
function SexBars({ data, category, vertical }) {
  const legend = <Legend verticalAlign="top" align="left" iconType="square" wrapperStyle={{ fontSize: 13, paddingBottom: 8 }} />;
  const anyNotRecorded = data.some((r) => r.sexNotRecorded > 0);
  const keys = ['female', 'male', 'sexNotRecorded'];
  const total = (key) => <LabelList valueAccessor={stackTotal(keys, key, 'people')} position={vertical ? 'right' : 'top'} style={{ fontSize: 11, fill: '#17262D', fontWeight: 600 }} />;
  const bars = [
    <Bar key="f" dataKey="female" name="Women" stackId="s" isAnimationActive={false} fill={WOMEN} maxBarSize={vertical ? 22 : 40}>{total('female')}</Bar>,
    <Bar key="m" dataKey="male" name="Men" stackId="s" isAnimationActive={false} fill={MEN} maxBarSize={vertical ? 22 : 40}>{total('male')}</Bar>,
    <Bar key="n" dataKey="sexNotRecorded" name="Not recorded" stackId="s" isAnimationActive={false} fill={GREY} maxBarSize={vertical ? 22 : 40} legendType={anyNotRecorded ? 'square' : 'none'}>
      {total('sexNotRecorded')}
    </Bar>,
  ];
  return vertical ? (
    <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 4, left: 8 }}>
      <CartesianGrid horizontal={false} stroke="#E6EEF1" />
      <XAxis type="number" tickFormatter={fmt} tick={AXIS} axisLine={false} tickLine={false} />
      <YAxis type="category" dataKey={category} width={110} tick={{ fontSize: 12, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
      <Tooltip content={<SexTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
      {legend}
      {bars}
    </BarChart>
  ) : (
    <BarChart data={data} margin={{ top: 18, right: 8, bottom: 4, left: 0 }}>
      <CartesianGrid vertical={false} stroke="#E6EEF1" />
      <XAxis dataKey={category} tick={{ fontSize: 11, fill: '#17262D' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
      <YAxis tickFormatter={fmt} tick={AXIS} axisLine={false} tickLine={false} width={52} />
      <Tooltip content={<SexTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
      {legend}
      {bars}
    </BarChart>
  );
}

export default function PeopleReached({ projectId, period, onNavigate }) {
  const { data } = useCleanCookingParticipants(projectId);
  const [source, setSource] = useState('nrep');
  const events = useMemo(() => (data?.events || []).filter((e) => inPeriod(e.activityDate, period)), [data, period]);
  const log = useMemo(() => summarizeParticipantLog(events), [events]);
  const s = useMemo(() => {
    // Every view uses the numbers actually recorded, except "Exhibitions
    // (estimates)", which shows NREP exhibitions alone, scaled by the formula.
    if (source === 'exhibitions') return summarizeParticipants(events.filter((e) => e.source !== 'third_party' && e.isExhibition), { estimates: true });
    return summarizeParticipants(events.filter((e) => source === 'all' || (e.source === 'third_party') === (source === 'third_party')));
  }, [events, source]);
  if (!data || data.notDeployed || !data.events.length) return null;

  const { nrep, thirdParty: tp } = log;
  const shown = SOURCES.find((o) => o.value === source);
  const districts = s.byDistrict.slice(0, 15);
  const months = s.byMonth.map((m) => ({ ...m, label: monthLabel(m.month) }));
  const ex = s.exhibitions;
  const reachedHint = source === 'exhibitions'
    ? `${fmt(ex.events)} exhibitions · ${fmt(ex.counted)} counted`
    : `${fmt(s.events)} ${shown.noun}${ex.events ? ` · ${fmt(ex.events)} exhibition${ex.events === 1 ? '' : 's'}` : ''}`;
  const description = source === 'nrep'
    ? `From the participant log: the numbers actually recorded. Exhibition estimates are under “Exhibitions (estimates)”; partner events (${fmt(tp.total)} people at ${fmt(tp.events)} events) are counted separately.`
    : source === 'exhibitions'
      ? `NREP exhibitions only. People reached = participants counted × ${EXHIBITION_FACTOR} × days of the exhibition. Estimates: not added to NREP’s ${fmt(nrep.total)}.`
    : source === 'third_party'
      ? `Events run by partners where NREP took part. Not part of NREP’s ${fmt(nrep.total)}.`
      : `NREP (${fmt(nrep.total)}) and partner events (${fmt(tp.total)}) added together. Report them separately.`;

  return (
    <SectionCard
      title="People reached"
      description={description}
      collapseId="people-reached"
      action={(
        <div className="d-flex flex-wrap gap-2 justify-content-end">
          <Form.Select size="sm" value={source} onChange={(e) => setSource(e.target.value)} aria-label="Events shown" style={{ width: 'auto' }}>
            {SOURCES.filter((o) => o.value !== 'exhibitions' || data.summary.nrep.exhibitions?.events).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Form.Select>
          <Button size="sm" className={`${styles.secondaryButton} no-print`} onClick={() => onNavigate('participants')}>Participant log</Button>
        </div>
      )}
      className="mb-3"
    >
      {s.events === 0 ? (
        <EmptyState icon="bi-calendar-x" title={`No ${shown.noun} in ${period ? period.label : 'the log'}`} text="Choose another period, or other events from the list above." />
      ) : (<>
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3"><MetricCard tone="teal" label="People reached" value={source === 'exhibitions' ? `≈ ${fmt(s.total)}` : fmt(s.total)} hint={reachedHint} icon="bi-people" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard tone="blue" label="Women" value={pct(s.sex.female, s.sex.female + s.sex.male)} hint={`${fmt(s.sex.female)} women · ${fmt(s.sex.male)} men`} icon="bi-gender-female" /></div>
        <div className="col-sm-6 col-xl-3"><MetricCard tone="green" label="Refugees" value={fmt(s.nationality.refugee)} hint={`${fmt(s.context.humanitarian)} at humanitarian events`} icon="bi-shield-plus" /></div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard label="People with a disability" value={fmt(s.disability.yes)} hint={s.needsReview ? `${fmt(s.needsReview)} events need review` : 'All events checked'} icon="bi-universal-access" />
        </div>
      </div>

      <div className={styles.panelGrid}>
        <ChartPanel id="map" title="Districts reached" note={<>Shaded by people reached.<span className="no-print"> Hover a district for its figures.</span></>}>
          <ReachMap rows={s.byDistrict} />
        </ChartPanel>

        <ChartPanel
          id="district"
          title={`People by district${s.byDistrict.length > districts.length ? ` (top ${districts.length} of ${s.byDistrict.length})` : ''}`}
          note="Women and men; the number is the district total."
        >
          <div className={styles.chartBoxTall}>
            <ResponsiveContainer><SexBars data={districts} category="district" vertical /></ResponsiveContainer>
          </div>
        </ChartPanel>

        <ChartPanel id="who" title="Who was reached" note="Grey = not recorded at that event, so each bar adds up to the total.">
          <SplitBar title="Sex" parts={[
            { label: 'Women', value: s.sex.female, color: WOMEN }, { label: 'Men', value: s.sex.male, color: MEN }, { label: 'Not recorded', value: s.sex.notRecorded, color: GREY },
          ]} />
          <SplitBar title={`Age${s.age.estimated ? ' (18–24 / 25–35 partly estimated)' : ''}`} parts={[
            { label: '18–24', value: s.age.age18to24, color: SECONDARY }, { label: '25–35', value: s.age.age25to35, color: '#1F6FB2' },
            { label: '36+', value: s.age.age36plus, color: PRIMARY }, { label: 'Not recorded', value: s.age.notRecorded, color: GREY },
          ]} />
          <SplitBar title="Nationality" parts={[
            { label: 'Ugandans', value: s.nationality.ugandan, color: PRIMARY }, { label: 'Refugees', value: s.nationality.refugee, color: SECONDARY },
            { label: 'Foreigners', value: s.nationality.foreigner, color: '#1F6FB2' }, { label: 'Not recorded', value: s.nationality.notRecorded, color: GREY },
          ]} />
          {s.audience && (
            <SplitBar title="Category" parts={[
              { label: 'Academia', value: s.audience.academia, color: PRIMARY }, { label: 'Religious', value: s.audience.religious, color: SECONDARY },
              { label: 'Cultural', value: s.audience.cultural, color: '#1F6FB2' }, { label: 'General public', value: s.audience.general_public, color: '#B7791F' },
              { label: 'Not recorded', value: s.audience.notRecorded, color: GREY },
            ]} />
          )}
        </ChartPanel>

        <ChartPanel id="size" title="Events by size" note="How many events had each number of people.">
          <div className={styles.chartBox} style={{ height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={s.bySize} margin={{ top: 18, right: 8, bottom: 4, left: 0 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke="#E6EEF1" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
                <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} width={32} />
                <Tooltip content={<SizeTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
                <Bar dataKey="events" fill={PRIMARY} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  <LabelList dataKey="events" position="top" style={{ fontSize: 11, fill: '#17262D', fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartPanel>

        <ChartPanel id="month" title="People by month" note="Women and men; the number is the month total." wide>
          <div className={styles.chartBox}>
            <ResponsiveContainer><SexBars data={months} category="label" /></ResponsiveContainer>
          </div>
        </ChartPanel>

        {s.byDistrict.length > districts.length && (
          <div className={`export-only ${styles.chartPanelWide}`}>
            <ChartPanel id="all-districts" title={`All ${s.byDistrict.length} districts`} note="People reached at recorded events.">
              <div className="small" style={{ columnCount: 4, columnGap: 24 }}>
                {s.byDistrict.map((d) => <div key={d.district} className="d-flex justify-content-between border-bottom py-1"><span>{d.district}</span><strong>{fmt(d.people)}</strong></div>)}
              </div>
            </ChartPanel>
          </div>
        )}
      </div>
      </>)}
    </SectionCard>
  );
}
