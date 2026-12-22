/**
 * Public map of a project's published participant-log events — no login.
 * /map/bccec shows the full page; /map/bccec?embed=1 is the compact view for
 * NREP's own website (framing allowed only from nrep.ug, see next.config.js).
 */
import { notFound } from 'next/navigation';
import { loadPublicMap } from '@/lib/cleanCooking/publicMapLoader';
import PublicEventsMap from '@/components/publicMap/PublicEventsMap';

export const revalidate = 300;

export async function generateMetadata({ params }) {
  const { code } = await params;
  const data = await loadPublicMap(code).catch(() => null);
  return {
    title: data ? `Where we have reached people · ${data.project.code} · NREP` : 'Map not found · NREP',
    description: data ? `${data.project.name}: events held across Uganda, by sub-county.` : undefined,
  };
}

export default async function PublicMapPage({ params, searchParams }) {
  const { code } = await params;
  const { embed } = await searchParams;
  const data = await loadPublicMap(code);
  if (!data) notFound();
  return <PublicEventsMap data={data} embed={embed === '1'} />;
}
