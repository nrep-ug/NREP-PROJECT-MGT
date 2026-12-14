'use client';

import { Alert, Button, Spinner } from 'react-bootstrap';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useIsFetching } from '@tanstack/react-query';
import { cleanCookingKeys, useCleanCookingMarketFigures, useCleanCookingSummary } from '@/hooks/useCleanCooking';
import { epcSalesSeries, marketLabel, summarizeMarketFigures } from '@/lib/cleanCooking/marketDomain';
import { marketFiguresIn } from '@/lib/cleanCooking/period';
import { TRAINING_SOURCE, summarizeTraining, trainingChartRows } from '@/lib/cleanCooking/trainingFigures';
import { HubsMapCard, TrainingMapCard } from './CleanCookingMapCards';
import PeopleReached from './PeopleReached';
import MediaReach from './MediaReach';
import { AllTimeTag, PartlyNote } from './PeriodPicker';
import MetricCard from '@/components/ui/MetricCard';
import SectionCard from '@/components/ui/SectionCard';
import { CollapseControls, CollapseProvider } from '@/components/ui/Collapsible';
import { stackTotal } from '@/components/ui/stackTotal';
import EmptyState from '@/components/ui/EmptyState';
import { FIELD_OPTIONS } from '@/lib/cleanCooking/fieldOptions';
import styles from './CleanCooking.module.css';

const LEAD_STAGES = FIELD_OPTIONS.leadStage;

const PRIMARY = '#054653';
const SECONDARY = '#14B8A6';
// Training chart: blue = trained by NREP, green = trained by champions (ToTs).
const TRAINED_BLUE = '#1F6FB2';
const TRAINED_GREEN = '#16A34A';
const fmt = (n) => Number(n || 0).toLocaleString('en-UG');
// The number on each bar, so printed charts can be read without hovering.
const ON_BAR = { fontSize: 11, fill: '#17262D', fontWeight: 600 };

const TRAINING = summarizeTraining();
const TRAINED = ['trainedByNrep', 'trainedByTots'];
const TRAINING_ROWS = trainingChartRows();

function TrainingTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div style={{ background: '#fff', border: '1px solid #DBE7EC', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: 13 }}>
      <div style={{ fontWeight: 700 }}>{label}</div>
      <div>Trained by NREP (ToTs): {fmt(row.trainedByNrep)}</div>
      <div>Trained by champions: {row.trainedByTots ? fmt(row.trainedByTots) : 'none reported yet'}</div>
    </div>
  );
}

function TrainingChart() {
  return (
    <div className={styles.chartBoxTall}>
      <ResponsiveContainer>
        <BarChart data={TRAINING_ROWS} layout="vertical" margin={{ top: 4, right: 48, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="#E6EEF1" />
          <XAxis type="number" tickFormatter={fmt} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="location" width={90} tick={{ fontSize: 12, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
          <Tooltip content={<TrainingTooltip />} cursor={{ fill: 'rgba(31,111,178,0.06)' }} />
          <Legend verticalAlign="top" align="left" iconType="square" wrapperStyle={{ fontSize: 13, paddingBottom: 8 }} />
          <Bar dataKey="trainedByNrep" name="Trained by NREP (ToTs)" stackId="t" fill={TRAINED_BLUE} stroke={TRAINED_BLUE} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="trainedByNrep" position="center" style={{ ...ON_BAR, fill: '#fff' }} />
            <LabelList valueAccessor={stackTotal(TRAINED, 'trainedByNrep', 'total')} position="right" style={ON_BAR} />
          </Bar>
          <Bar dataKey="trainedByTots" name="Trained by champions, not NREP" stackId="t" fill={TRAINED_GREEN} stroke={TRAINED_GREEN} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="trainedByTots" position="center" formatter={(v) => v || ''} style={{ ...ON_BAR, fill: '#fff' }} />
            <LabelList valueAccessor={stackTotal(TRAINED, 'trainedByTots', 'total')} position="right" style={ON_BAR} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function QuantityTooltip({ active, payload, label, unit = 'EPCs' }) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid #DBE7EC', borderRadius: 8, padding: '0.5rem 0.75rem', fontSize: 13 }}>
      <div style={{ fontWeight: 700 }}>{label || payload[0].payload.label}</div>
      <div>{fmt(payload[0].value)} {unit}</div>
    </div>
  );
}

function HorizontalBars({ data, labelKey, height, unit }) {
  return (
    <div className={height === 'tall' ? styles.chartBoxTall : styles.chartBox}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }}>
          <CartesianGrid horizontal={false} stroke="#E6EEF1" />
          <XAxis type="number" tickFormatter={fmt} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey={labelKey} width={170} tick={{ fontSize: 12, fill: '#17262D' }} axisLine={false} tickLine={false} interval={0} />
          <Tooltip content={<QuantityTooltip unit={unit} />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
          <Bar dataKey="quantity" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
            <LabelList dataKey="quantity" position="right" formatter={fmt} style={ON_BAR} />
            {data.map((entry, index) => <Cell key={entry[labelKey]} fill={index === 0 ? PRIMARY : SECONDARY} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ColumnBars({ data, labelKey }) {
  // Many bars (e.g. 14 months): tilt the labels so they don't run together.
  const crowded = data.length > 8;
  return (
    <div className={styles.chartBox}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 20, right: 8, bottom: crowded ? 8 : 4, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#E6EEF1" />
          <XAxis
            dataKey={labelKey}
            tick={{ fontSize: crowded ? 11 : 12, fill: '#17262D' }}
            axisLine={false}
            tickLine={false}
            interval={0}
            angle={crowded ? -40 : 0}
            textAnchor={crowded ? 'end' : 'middle'}
            height={crowded ? 56 : 30}
          />
          <YAxis tickFormatter={fmt} tick={{ fontSize: 12, fill: '#667982' }} axisLine={false} tickLine={false} width={56} />
          <Tooltip content={<QuantityTooltip />} cursor={{ fill: 'rgba(20,184,166,0.08)' }} />
          <Bar dataKey="quantity" fill={SECONDARY} radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false}>
            <LabelList dataKey="quantity" position="top" formatter={fmt} style={ON_BAR} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function CleanCookingDashboard({ projectId, projectCode, period, periodPicker, onNavigate }) {
  const { data, isLoading, error, isPlaceholderData } = useCleanCookingSummary(projectId, period);
  const market = useCleanCookingMarketFigures(projectId);
  const loading = useIsFetching({ queryKey: cleanCookingKeys.all(projectId) }) > 0;

  if (isLoading) return <div className="text-center py-5"><Spinner animation="border" /></div>;
  if (error) return <Alert variant="warning">{error.message}</Alert>;

  const { sales, champions } = data;
  // Companies did report, but only for stretches longer than the chosen period.
  const onlyLonger = sales.totalQuantity === 0 && sales.partly?.records > 0;
  const maxDistrict = Math.max(1, ...champions.byDistrict.map((d) => d.champions));
  const figures = marketFiguresIn(market.data?.figures, period);
  const marketSummary = market.data ? summarizeMarketFigures(figures) : null;
  const epcSales = epcSalesSeries(figures);
  const companyCheck = marketSummary?.company_market_total;
  // Other clean cooking technologies sold (same event records, products other than EPCs).
  const otherTech = Object.entries(marketSummary?.event_product_count?.byProduct || {})
    .filter(([product]) => product !== 'epc')
    .map(([product, quantity]) => ({ product: marketLabel('product', product), quantity }))
    .sort((a, b) => b.quantity - a.quantity);
  const otherTechTotal = otherTech.reduce((n, t) => n + t.quantity, 0);
  const span = period ? period.label : epcSales.firstDate ? `${new Date(epcSales.firstDate).toLocaleDateString('en-UG', { month: 'short', year: 'numeric' })} – ${new Date(epcSales.lastDate).toLocaleDateString('en-UG', { month: 'short', year: 'numeric' })}` : '';

  return (
    <CollapseProvider storageKey={`cc-dashboard-${projectId}`}>
    <div id="cc-dashboard">
      <div className={styles.topBar}>{periodPicker}<CollapseControls
        rootId="cc-dashboard"
        title={`Clean Cooking dashboard${projectCode ? ` · ${projectCode}` : ''}`}
        subtitle={`Period: ${period ? period.label : 'All time'}`}
        fileName={`Clean Cooking dashboard - ${(period ? period.label : 'All time').replace(/[–/]/g, '-')}.pdf`}
        disabled={loading}
      /></div>
      <div className={isPlaceholderData ? styles.refreshing : undefined}>
      <div className="row g-3 mb-3">
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="teal" label="EPCs sold" value={market.isLoading ? '…' : fmt(epcSales.total)} hint={epcSales.total ? `${period ? '' : 'Phase 1 · '}${span} · ${fmt(epcSales.events)} events` : period ? `No sales recorded in ${period.label}` : 'No sales recorded yet'} icon="bi-fire" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard
            tone="green"
            label="Company totals (cross-check)"
            value={companyCheck ? fmt(companyCheck.epc) : '…'}
            hint={period ? 'Whole of 2025/26 · can’t be split by period' : 'Kiboko & Digi Wave at 25%'}
            icon="bi-check2-all"
          />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard tone="blue" label="Brand & size detail" value={onlyLonger ? '—' : fmt(sales.totalQuantity)} hint={onlyLonger ? 'Reported only for longer stretches of months' : `${fmt(sales.companiesReporting)} companies itemised · ${fmt(sales.brandCount)} brands`} icon="bi-tags" />
        </div>
        <div className="col-sm-6 col-xl-3">
          <MetricCard label="Active champions" value={fmt(champions.total)} hint={<>{fmt(champions.byDistrict.length)} districts · {fmt(champions.withContact)} with phone/email<AllTimeTag period={period} /></>} icon="bi-people" />
        </div>
      </div>

      {/* Maps: champions training first, then the hubs map (view chosen from a dropdown). */}
      <div className={`${styles.chartGrid} mb-3`}>
        <TrainingMapCard period={period} registeredByDistrict={Object.fromEntries(champions.byDistrict.map((d) => [d.district.toLowerCase(), d.champions]))} />
        <HubsMapCard period={period} />
      </div>

      <SectionCard
        title="Clean cooking champions trained"
        collapseId="training"
        description={<>Blue: champions trained directly by NREP (ToTs). Green: people those champions went on to train, not trained by NREP. Source: {TRAINING_SOURCE}; reported, not yet verified.<AllTimeTag period={period} /></>}
        action={<Button size="sm" className={styles.secondaryButton} onClick={() => onNavigate('champions')}>Manage champions</Button>}
        className="mb-3"
      >
        <div className="row g-3 mb-3">
          <div className="col-sm-6 col-xl-3">
            <MetricCard tone="blue" label="Trained by NREP" value={fmt(TRAINING.trainedByNrep)} hint={`ToTs in ${fmt(TRAINING.locations)} locations`} icon="bi-mortarboard" />
          </div>
          <div className="col-sm-6 col-xl-3">
            <MetricCard tone="teal" label="Trained by champions" value={fmt(TRAINING.trainedByTots)} hint="Community members, not trained by NREP" icon="bi-people" />
          </div>
          <div className="col-sm-6 col-xl-3">
            <MetricCard tone="green" label="Locations where ToTs are training" value={`${fmt(TRAINING.activeLocations)} of ${fmt(TRAINING.locations)}`} hint={`${Math.round((TRAINING.activeShare || 0) * 100)}% active`} icon="bi-graph-up-arrow" />
          </div>
          <div className="col-sm-6 col-xl-3">
            <MetricCard label="Community trainings held" value={fmt(TRAINING.trainings)} hint="So far, November 2026" icon="bi-calendar-check" />
          </div>
        </div>
        <div className="print-block">
          <div className="small fw-bold text-muted text-uppercase mb-2">By location</div>
          <TrainingChart />
        </div>
      </SectionCard>

      <PeopleReached projectId={projectId} period={period} onNavigate={onNavigate} />

      <MediaReach period={period} />

      {epcSales.total > 0 && otherTechTotal > 0 && (
        <SectionCard
          title={`Other clean cooking technologies sold: ${fmt(otherTechTotal)}`}
          collapseId="other-tech"
          description={`Recorded at the same events as the EPC sales (${period ? period.label : 'Phase 1'}). Counted separately from EPCs.`}
          className="mb-3"
        >
          <HorizontalBars data={otherTech} labelKey="product" unit="units" />
        </SectionCard>
      )}

      {data.field && (
        <SectionCard
          title="Champion field work"
          collapseId="field-work"
          description="From the champions portal. Only verified sales count as programme results."
          action={<Button size="sm" className={styles.secondaryButton} onClick={() => onNavigate('field')}>Open field reports</Button>}
          className="mb-3"
        >
          <div className="row g-3">
            <div className="col-sm-6 col-xl-3">
              <MetricCard
                label="Champion EPC sales"
                value={`${fmt(data.field.sales.verifiedQuantity)} verified`}
                hint={`${fmt(data.field.sales.submittedQuantity)} reported · ${fmt(data.field.sales.awaitingReview)} awaiting review`}
                icon="bi-cart-check"
              />
            </div>
            <div className="col-sm-6 col-xl-3">
              <MetricCard label="Leads" value={fmt(data.field.leads.total)} hint={`${fmt(data.field.leads.converted)} converted to sales`} icon="bi-person-plus" />
            </div>
            <div className="col-sm-6 col-xl-3">
              <MetricCard
                label="Lead conversion"
                value={data.field.leads.conversionRate === null ? '—' : `${Math.round(data.field.leads.conversionRate * 100)}%`}
                hint="Leads that became a sale"
                icon="bi-funnel"
              />
            </div>
            <div className="col-sm-6 col-xl-3">
              <MetricCard
                label="Still using the EPC"
                value={data.field.adoption.inUseRate === null ? '—' : `${Math.round(data.field.adoption.inUseRate * 100)}%`}
                hint={`of ${fmt(data.field.adoption.customersReached)} customers followed up`}
                icon="bi-heart-pulse"
              />
            </div>
          </div>
          {data.field.leads.total > 0 && (
            <div className="mt-3">
              <div className="small fw-bold text-muted text-uppercase mb-2">Leads by stage</div>
              <div className="d-flex flex-wrap gap-2">
                {LEAD_STAGES.map((s) => (
                  <span key={s.value} className={`${styles.pill} ${s.value === 'closed_without_sale' ? styles.pillMuted : ''}`}>
                    {s.label}: <strong className="ms-1">{fmt(data.field.leads.byStage[s.value] || 0)}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {sales.totalQuantity === 0 ? (
        <SectionCard className="mb-3">
          <EmptyState
            icon="bi-receipt"
            title={period ? `No company sales reported for ${period.label}` : 'No company sales yet'}
            text={period ? 'Companies report for their own stretches of months. Choose a longer period to see them.' : 'Import the EPC sales spreadsheet or add records one by one.'}
            action={!period && <Button className={styles.primaryButton} onClick={() => onNavigate('sales')}>Go to Company sales</Button>}
          />
          <PartlyNote partly={sales.partly} className="text-center pb-3" />
        </SectionCard>
      ) : (
        <>
          <PartlyNote partly={sales.partly} className="mb-2" />
          <div className={`${styles.chartGrid} mb-3`}>
            <SectionCard collapseId="by-company" title="Brand & size detail: by company" description={`Itemised reports from ${fmt(sales.companiesReporting)} companies (${fmt(sales.totalQuantity)} EPCs). A breakdown, not the EPCs-sold total.`}>
              <HorizontalBars data={sales.byCompany} labelKey="company" height={sales.byCompany.length > 10 ? 'tall' : 'normal'} />
            </SectionCard>
            <SectionCard collapseId="by-brand" title="Brand & size detail: by brand" description="From the same itemised reports. Spelling variants of a brand are merged on entry.">
              <HorizontalBars data={sales.byBrand} labelKey="brand" height={sales.byBrand.length > 10 ? 'tall' : 'normal'} />
            </SectionCard>
          </div>
          <div className={`${styles.chartGrid} mb-3`}>
            <SectionCard collapseId="by-size" title="By cooker size" description="Litres capacity.">
              <ColumnBars data={sales.bySize} labelKey="size" />
            </SectionCard>
            <SectionCard collapseId="by-period" title="By reporting period" description="Periods are as reported by companies and may differ in length.">
              <ColumnBars data={sales.byPeriod} labelKey="period" />
            </SectionCard>
          </div>
        </>
      )}

      <SectionCard
        title="Champions by district"
        collapseId="champions-district"
        description={<>Active champions, and how many can be reached by phone or email.<AllTimeTag period={period} /></>}
        action={<Button size="sm" className={styles.secondaryButton} onClick={() => onNavigate('champions')}>Manage champions</Button>}
        flush
      >
        {champions.byDistrict.length === 0 ? (
          <EmptyState icon="bi-people" title="No champions yet" text="Add champions and the district each one works in." />
        ) : (
          <div className={styles.tableWrap}>
            <table className={`table ${styles.table}`}>
              <thead>
                <tr><th>District</th><th className={styles.num}>Champions</th><th className={styles.num}>Reachable</th><th style={{ width: '40%' }} /></tr>
              </thead>
              <tbody>
                {champions.byDistrict.map((d) => (
                  <tr key={d.district}>
                    <td className={styles.strong}>{d.district}</td>
                    <td className={styles.num}>{d.champions}</td>
                    <td className={styles.num}>{d.reachable}</td>
                    <td>
                      <div className={styles.barTrack}><div className={styles.barFill} style={{ width: `${(d.champions / maxDistrict) * 100}%` }} /></div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      </div>
    </div>
    </CollapseProvider>
  );
}
