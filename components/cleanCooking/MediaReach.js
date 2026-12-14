'use client';

import { useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CAMPAIGN_REACH, MEDIA_PLACEMENTS, MEDIA_POPULATION, MEDIA_SOURCE, summarizeMedia } from '@/lib/cleanCooking/mediaReachFigures';
import { inPeriod } from '@/lib/cleanCooking/period';
import EmptyState from '@/components/ui/EmptyState';
import MetricCard from '@/components/ui/MetricCard';
import { stackTotal } from '@/components/ui/stackTotal';
import SectionCard from '@/components/ui/SectionCard';
import styles from './CleanCooking.module.css';

const COLORS = { TV: '#054653', Radio: '#14B8A6', Billboard: '#9BD9CF' };
const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const pct = (f) => `${Math.round(f * 1000) / 10}%`;
const millions = (v) => `${Math.round(v / 100000) / 10}M`;
const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-UG', { month: 'short', year: 'numeric' });
const times = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const METRICS = {
  totalReach: { label: 'Total reach', note: 'Every engagement added up.' },
  uniqueReach: { label: 'Unique individual reach', note: 'Total reach ÷ 3, as in the tracker.' },
};
const sumOf = (rows, key) => rows.reduce((n, r) => n + r[key], 0);

function MetricSelect({ value, onChange }) {
  return (
    <Form.Select size="sm" aria-label="Reach measure" value={value} onChange={(e) => onChange(e.target.value)} style={{ width: 'auto' }}>
      {Object.entries(METRICS).map(([key, m]) => <option key={key} value={key}>{m.label}</option>)}
    </Form.Select>
  );
}

function ChartHeading({ title, rows, metric, onMetric }) {
  return (
    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
      <div>
        <div className="small fw-bold text-muted text-uppercase">{title}</div>
        <div className="small"><strong>{METRICS[metric].label}: {fmt(sumOf(rows, metric))}</strong> <span className="text-muted">· {METRICS[metric].note}</span></div>
      </div>
      <MetricSelect value={metric} onChange={onMetric} />
    </div>
  );
}

const tooltipBox = { background: '#fff', border: '1px solid #DBE7EC', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: 13 };

function MonthTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={tooltipBox}>
      <div style={{ fontWeight: 700 }}>{label}</div>
      {payload.filter((p) => p.value).map((p) => <div key={p.dataKey}>{p.dataKey}: {fmt(p.value)} placement{p.value === 1 ? '' : 's'}</div>)}
    </div>
  );
}

function StationTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  const perAiring = s.perAiring.length === 1
    ? `${fmt(s.placements)} × ${fmt(s.perAiring[0])}`
    : `${fmt(s.placements)} engagements of ${s.perAiring.map(fmt).join(' / ')}`;
  return (
    <div style={tooltipBox}>
      <div style={{ fontWeight: 700 }}>{s.station} · {s.medium}</div>
      <div>Total reach: {fmt(s.totalReach)}</div>
      <div>Unique individual reach: {fmt(s.uniqueReach)}</div>
      <div className="text-muted">{perAiring}</div>
      <div className="text-muted">Each: {fmt(MEDIA_POPULATION)} × {pct(s.listenership)} × {pct(CAMPAIGN_REACH)}</div>
    </div>
  );
}

function StationBars({ rows, metric }) {
  return (
    <div className={rows.length > 10 ? styles.chartBoxTall : styles.chartBox}>
      <ResponsiveContainer>
        <BarChart data={[...rows].sort((a, b) => b[metric] - a[metric])} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="#E6EEF1" />
          <XAxis type="number" tickFormatter={millions} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="station" width={180} tick={{ fontSize: 12, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
          <Tooltip content={<StationTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
          <Bar dataKey={metric} maxBarSize={18} isAnimationActive={false} shape={(props) => <rect x={props.x} y={props.y} width={props.width} height={props.height} rx={3} fill={COLORS[props.payload.medium]} />}>
            <LabelList dataKey={metric} position="right" formatter={millions} style={{ fontSize: 11, fill: '#667982' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function MediaReach({ period }) {
  const MEDIA = useMemo(() => summarizeMedia(MEDIA_PLACEMENTS.filter((m) => inPeriod(m.date, period))), [period]);
  const monthRows = MEDIA.byMonth.map((m) => ({ ...m, label: monthLabel(m.month), all: m.TV + m.Radio + m.Billboard }));
  const span = period ? period.label : `${monthLabel(MEDIA.firstDate.slice(0, 7))} – ${monthLabel(MEDIA.lastDate.slice(0, 7))}`;
  const count = (medium) => MEDIA.airTime.filter((s) => s.medium === medium).length;
  const [stationMetric, setStationMetric] = useState('totalReach');
  const [billboardMetric, setBillboardMetric] = useState('totalReach');
  return (
    <SectionCard
      title="Media reach (indirect)"
      collapseId="media-reach"
      description={`Radio, TV and billboard placements, ${span}. Never added to people reached directly. Source: ${MEDIA_SOURCE}.`}
      className="mb-3"
    >
      {MEDIA.placements === 0 ? (
        <EmptyState icon="bi-broadcast" title={`No media placements in ${span}`} text="Placements run from November 2024 to November 2025." />
      ) : (<>
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="teal" label="Total media reach" value={millions(MEDIA.totalReach)} hint={`${times(MEDIA.placements, 'placement', 'placements')} · ${times(MEDIA.districts, 'district', 'districts')}`} icon="bi-broadcast" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard label="Radio reach" value={millions(MEDIA.reachByMedium.Radio)} hint={`${times(MEDIA.byMedium.Radio, 'placement', 'placements')} · ${times(count('Radio'), 'station', 'stations')}`} icon="bi-broadcast-pin" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="blue" label="TV reach" value={millions(MEDIA.reachByMedium.TV)} hint={`${times(MEDIA.byMedium.TV, 'placement', 'placements')} · ${times(count('TV'), 'channel', 'channels')}`} icon="bi-tv" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="green" label="Billboard reach" value={millions(MEDIA.reachByMedium.Billboard)} hint={`${times(MEDIA.byMedium.Billboard, 'placement', 'placements')} · ${times(MEDIA.billboardSites, 'site', 'sites')}`} icon="bi-signpost" />
        </div>
      </div>

      <div className="print-block">
      <div className="small fw-bold text-muted text-uppercase mb-2">Placements per month</div>
      <div className={`${styles.chartBox} mb-4`}>
        <ResponsiveContainer>
          <BarChart data={monthRows} margin={{ top: 20, right: 8, bottom: 8, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#E6EEF1" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} angle={-40} textAnchor="end" height={56} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} width={40} />
            <Tooltip content={<MonthTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
            <Legend verticalAlign="top" align="left" iconType="square" wrapperStyle={{ fontSize: 13, paddingBottom: 8 }} />
            {Object.keys(COLORS).map((m, i, all) => (
              <Bar key={m} dataKey={m} stackId="media" fill={COLORS[m]} maxBarSize={48} radius={i === all.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false}>
                <LabelList valueAccessor={stackTotal(all, m, 'all')} position="top" style={{ fontSize: 11, fill: '#17262D', fontWeight: 600 }} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      </div>

      <div className="print-block mb-3 p-3 rounded" style={{ background: '#F4FAF9', border: '1px solid #DBE7EC' }}>
        <div className="small"><strong>All media, Total reach: {fmt(MEDIA.totalReach)}</strong> · <strong>Unique individual reach: {fmt(MEDIA.uniqueReach)}</strong></div>
        <div className="small text-muted">Reach estimates from the tracker; never added to people reached directly.</div>
      </div>

      {MEDIA.airTime.length > 0 && (<div className="print-block">
      <ChartHeading title="Reach by station" rows={MEDIA.airTime} metric={stationMetric} onMetric={setStationMetric} />
      <p className="small text-muted mb-2">
        Each engagement: {fmt(MEDIA_POPULATION)} × the station&apos;s listenership × {pct(CAMPAIGN_REACH)} campaign reach, as in the tracker. A station&apos;s bar adds up all its engagements.
      </p>
      <StationBars rows={MEDIA.airTime} metric={stationMetric} />
      <div className="d-flex gap-3 small text-muted mt-1 mb-4">
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: COLORS.TV, marginRight: 6 }} />TV</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: COLORS.Radio, marginRight: 6 }} />Radio</span>
      </div>

      </div>)}

      {MEDIA.billboards.length > 0 && (<div className="print-block">
      <ChartHeading title="Reach by billboard site" rows={MEDIA.billboards} metric={billboardMetric} onMetric={setBillboardMetric} />
      {period && <p className="small text-muted mb-2">Billboards are logged on the last day of each quarter (31 May, 31 August, 30 November).</p>}
      <StationBars rows={MEDIA.billboards} metric={billboardMetric} />
      </div>)}
      </>)}
    </SectionCard>
  );
}
