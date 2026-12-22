/**
 * GET /api/public/map/<project code> — public, no login.
 * Published participant-log events only, reduced to the public fields
 * (lib/cleanCooking/publicMap.js). Cached for 5 minutes.
 */
import { NextResponse } from 'next/server';
import { loadPublicMap } from '@/lib/cleanCooking/publicMapLoader';

export async function GET(_request, { params }) {
  try {
    const { code } = await params;
    const data = await loadPublicMap(code);
    if (!data) return NextResponse.json({ error: 'No public map with that name.' }, { status: 404 });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (error) {
    console.error('[Public map]', error);
    return NextResponse.json({ error: 'The map could not be loaded.' }, { status: 500 });
  }
}
