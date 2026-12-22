#!/usr/bin/env node
/**
 * Builds lib/cleanCooking/ugandaAdminUnits.json: Uganda's regions, districts,
 * counties and sub-counties with a map point for each sub-county.
 *
 * Source: OCHA / UBOS Uganda subnational administrative boundaries
 * (HDX dataset cod-ab-uga, valid from 2020-08-24), CC BY-IGO 3.0.
 * Download from https://data.humdata.org/dataset/cod-ab-uga:
 *   - uga_admin_boundaries.xlsx          (names and codes, every level)
 *   - uga_admin_boundaries.geojson.zip   (uses uga_adminpoints.geojson inside)
 *
 * Usage:
 *   node scripts/build-uganda-admin-units.js <path/to/uga_admin_boundaries.xlsx> <path/to/geojson.zip>
 */
const fs = require('fs');
const path = require('path');
const { strFromU8, unzipSync } = require('fflate');

function readSheets(file) {
  const zip = unzipSync(fs.readFileSync(file));
  const text = (p) => (zip[p] ? strFromU8(zip[p]) : '');
  const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const rels = Object.fromEntries([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map((m) => [m[1], m[2]]));
  const sheets = {};
  for (const m of text('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)) {
    const rows = [];
    for (const r of text(`xl/${rels[m[2]].replace(/^\/?xl\//, '')}`).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const row = [];
      for (const c of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const col = c[1].split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const v = (c[3] || '').match(/<v>([\s\S]*?)<\/v>/)?.[1];
        row[col] = /t="s"/.test(c[2]) ? shared[Number(v)] : v === undefined ? null : decode(v);
      }
      rows.push(row);
    }
    const [head, ...body] = rows;
    sheets[m[1]] = body.map((row) => Object.fromEntries(head.map((h, i) => [h, row[i] ?? null])));
  }
  return sheets;
}

function main() {
  const [xlsxPath, geoZipPath] = process.argv.slice(2);
  if (!xlsxPath || !geoZipPath) {
    console.error('Usage: node scripts/build-uganda-admin-units.js <uga_admin_boundaries.xlsx> <uga_admin_boundaries.geojson.zip>');
    process.exit(1);
  }
  const sheets = readSheets(xlsxPath);
  const geo = unzipSync(fs.readFileSync(geoZipPath), { filter: (f) => f.name === 'uga_adminpoints.geojson' });
  const points = JSON.parse(strFromU8(geo['uga_adminpoints.geojson']));
  const pointOf = new Map(points.features.map((f) => [f.properties.pcode, f.geometry.coordinates]));
  const round = (n) => Math.round(n * 10000) / 10000;

  const out = {
    source: 'OCHA / UBOS Uganda subnational administrative boundaries (HDX cod-ab-uga, valid from 2020-08-24). Sub-county points are the dataset’s label points.',
    license: 'CC BY-IGO 3.0',
    regions: sheets.uga_admin1.map((r) => ({ code: r.adm1_pcode, name: r.adm1_name })),
    districts: sheets.uga_admin2.map((r) => ({ code: r.adm2_pcode, name: r.adm2_name, region: r.adm1_pcode })),
    counties: sheets.uga_admin3.map((r) => ({ code: r.adm3_pcode, name: r.adm3_name, district: r.adm2_pcode })),
    subcounties: sheets.uga_admin4.map((r) => {
      const [lon, lat] = pointOf.get(r.adm4_pcode) || [];
      if (lat === undefined) throw new Error(`No map point for ${r.adm4_pcode} ${r.adm4_name}`);
      return { code: r.adm4_pcode, name: r.adm4_name, county: r.adm3_pcode, lat: round(lat), lon: round(lon) };
    }),
  };
  for (const list of [out.regions, out.districts, out.counties, out.subcounties]) list.sort((a, b) => a.name.localeCompare(b.name));
  const target = path.join(__dirname, '..', 'lib', 'cleanCooking', 'ugandaAdminUnits.json');
  fs.writeFileSync(target, `${JSON.stringify(out)}\n`);
  console.log(`Wrote ${target}: ${out.regions.length} regions, ${out.districts.length} districts, ${out.counties.length} counties, ${out.subcounties.length} sub-counties (${fs.statSync(target).size} bytes)`);
}

main();
