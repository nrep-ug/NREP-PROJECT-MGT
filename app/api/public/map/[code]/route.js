/**
 * GET /api/public/map/<project code> — public, no login.
 * Published participant-log events only, reduced to the public fields
 * (lib/cleanCooking/publicMap.js). Cached for 5 minutes.
 *
 * Any website may read it from the browser (CORS *): the data is already
 * public and the request carries no login or cookies.
 * Documented for website developers in docs/PUBLIC_MAP_API.md.
 */
import { NextResponse } from 'next/server';
import { loadPublicMap } from '@/lib/cleanCooking/publicMapLoader';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

export async function GET(_request, { params }) {
  try {
    const { code } = await params;
    const data = await loadPublicMap(code);
    if (!data) return NextResponse.json({ error: 'No public map with that name.' }, { status: 404, headers: CORS });
    return NextResponse.json(data, { headers: { ...CORS, 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  } catch (error) {
    console.error('[Public map]', error);
    return NextResponse.json({ error: 'The map could not be loaded.' }, { status: 500, headers: CORS });
  }
}
