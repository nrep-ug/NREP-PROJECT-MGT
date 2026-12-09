'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CAMPAIGN_REACH, MEDIA_POPULATION, MEDIA_SOURCE, summarizeMedia } from '@/lib/cleanCooking/mediaReachFigures';
import MetricCard from '@/components/ui/MetricCard';
import SectionCard from '@/components/ui/SectionCard';
import styles from './CleanCooking.module.css';

const MEDIA = summarizeMedia();
const COLORS = { TV: '#054653', Radio: '#14B8A6', Billboard: '#9BD9CF' };
const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
const pct = (f) => `${Math.round(f * 1000) / 10}%`;
const monthLabel = (ym) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-UG', { month: 'short', year: 'numeric' });
const MONTH_ROWS = MEDIA.byMonth.map((m) => ({ ...m, label: monthLabel(m.month) }));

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
  const listenership = s.listenershipMin === s.listenershipMax ? pct(s.listenershipMax) : `${pct(s.listenershipMin)}–${pct(s.listenershipMax)} (highest used)`;
  return (
    <div style={tooltipBox}>
      <div style={{ fontWeight: 700 }}>{s.station} · {s.medium}</div>
      <div>{fmt(s.audiencePerAiring)} potential audience per airing</div>
      <div className="text-muted">{fmt(MEDIA_POPULATION)} × {listenership} × {pct(CAMPAIGN_REACH)}</div>
      <div>{fmt(s.placements)} placement{s.placements === 1 ? '' : 's'}</div>
    </div>
  );
}

export default function MediaReach() {
  const span = `${monthLabel(MEDIA.firstDate.slice(0, 7))} – ${monthLabel(MEDIA.lastDate.slice(0, 7))}`;
  const count = (medium) => MEDIA.airTime.filter((s) => s.medium === medium).length;
  return (
    <SectionCard
      title="Media reach (indirect)"
      collapseId="media-reach"
      description={`Radio, TV and billboard placements, ${span}. Counted as placements, not people, and never added to people reached directly. Source: ${MEDIA_SOURCE}.`}
      className="mb-3"
    >
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="teal" label="Media placements" value={fmt(MEDIA.placements)} hint={`${fmt(MEDIA.districts)} districts`} icon="bi-broadcast" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard label="Radio" value={fmt(MEDIA.byMedium.Radio)} hint={`${fmt(count('Radio'))} stations · adverts and talk shows`} icon="bi-broadcast-pin" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="blue" label="TV" value={fmt(MEDIA.byMedium.TV)} hint={`${fmt(count('TV'))} channels`} icon="bi-tv" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="green" label="Billboard placements" value={fmt(MEDIA.byMedium.Billboard)} hint={`${fmt(MEDIA.billboardSites)} sites`} icon="bi-signpost" />
        </div>
      </div>

      <div className="small fw-bold text-muted text-uppercase mb-2">Placements per month</div>
      <div className={`${styles.chartBox} mb-4`}>
        <ResponsiveContainer>
          <BarChart data={MONTH_ROWS} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#E6EEF1" />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} angle={-40} textAnchor="end" height={56} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} width={40} />
            <Tooltip content={<MonthTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
            <Legend verticalAlign="top" align="left" iconType="square" wrapperStyle={{ fontSize: 13, paddingBottom: 8 }} />
            {Object.keys(COLORS).map((m, i, all) => (
              <Bar key={m} dataKey={m} stackId="media" fill={COLORS[m]} maxBarSize={48} radius={i === all.length - 1 ? [4, 4, 0, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="small fw-bold text-muted text-uppercase mb-1">Potential audience per airing, by station</div>
      <p className="small text-muted mb-2">
        {fmt(MEDIA_POPULATION)} × the station&apos;s listenership × {pct(CAMPAIGN_REACH)} campaign reach, for one airing. Not added up across airings: the same listeners hear a station many times.
      </p>
      <div className={styles.chartBoxTall}>
        <ResponsiveContainer>
          <BarChart data={MEDIA.airTime} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }}>
            <CartesianGrid horizontal={false} stroke="#E6EEF1" />
            <XAxis type="number" tickFormatter={(v) => `${Math.round(v / 100000) / 10}M`} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="station" width={170} tick={{ fontSize: 12, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
            <Tooltip content={<StationTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
            <Bar dataKey="audiencePerAiring" radius={[0, 4, 4, 0]} maxBarSize={18} shape={(props) => <rect x={props.x} y={props.y} width={props.width} height={props.height} rx={3} fill={COLORS[props.payload.medium]} />} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="d-flex gap-3 small text-muted mt-1">
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: COLORS.TV, marginRight: 6 }} />TV</span>
        <span><span style={{ display: 'inline-block', width: 10, height: 10, background: COLORS.Radio, marginRight: 6 }} />Radio</span>
      </div>
    </SectionCard>
  );
}
