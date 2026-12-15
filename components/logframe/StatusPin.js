'use client';

import { STATUS_LABELS } from '@/lib/logframe/logframeDomain';

/**
 * One colour and icon per activity status, used everywhere a status shows
 * (pins, bars, legend, workplan months). Colours chosen by the team:
 * delayed red, completed green, not started grey, on track blue,
 * in preparation yellow, cancelled black, postponed magenta.
 */
export const STATUS_STYLE = {
  not_started: { color: '#94A3AB', ink: '#3F4F57', icon: 'bi-circle' },
  in_preparation: { color: '#EAB308', ink: '#6B4E00', icon: 'bi-hourglass-split' },
  on_track: { color: '#2563EB', ink: '#1E40AF', icon: 'bi-arrow-right-circle-fill' },
  delayed: { color: '#DC2626', ink: '#991B1B', icon: 'bi-exclamation-circle-fill' },
  postponed: { color: '#C026D3', ink: '#86198F', icon: 'bi-pause-circle-fill' },
  completed: { color: '#16A34A', ink: '#166534', icon: 'bi-check-circle-fill' },
  cancelled: { color: '#111827', ink: '#111827', icon: 'bi-x-circle-fill' },
};

/** The order statuses are shown in bars and legends: done first, not started last. */
export const STATUS_ORDER = ['completed', 'on_track', 'in_preparation', 'delayed', 'postponed', 'not_started', 'cancelled'];

export const statusColor = (status) => (STATUS_STYLE[status] || STATUS_STYLE.not_started).color;

/** A coloured status icon, like Power BI's KPI indicators. */
export default function StatusPin({ status, withLabel = false, className = '' }) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.not_started;
  const label = STATUS_LABELS[status] || status;
  const icon = (
    <i
      className={`bi ${style.icon}`}
      style={{ color: style.color, fontSize: '1rem', lineHeight: 1 }}
      role={withLabel ? undefined : 'img'}
      aria-label={withLabel ? undefined : label}
      aria-hidden={withLabel || undefined}
      title={label}
    />
  );
  if (!withLabel) return <span className={className} style={{ display: 'inline-flex' }}>{icon}</span>;
  return (
    <span className={className} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: style.ink, fontWeight: 600, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
      {icon}{label}
    </span>
  );
}
