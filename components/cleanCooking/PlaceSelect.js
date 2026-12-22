'use client';

/**
 * Where an event took place: Region → District → County → Sub-county, from
 * Uganda's official list (lib/cleanCooking/adminUnits.js). The sub-county
 * places the event on the map. A place that is not on the list can be typed
 * instead; such events stay off the public map.
 *
 * value: { district, subcountyCode, placeOther } · onChange(patch)
 */
import { useMemo, useState } from 'react';
import { Form } from 'react-bootstrap';
import { REGIONS, countiesIn, districtByName, districtsIn, placeOf, subcountiesIn } from '@/lib/cleanCooking/adminUnits';

const OTHER = '__other';

function startFrom(value) {
  const place = placeOf(value.subcountyCode);
  if (place) return { region: place.regionCode, district: place.districtCode, county: place.countyCode, other: '' };
  const district = districtByName(value.district);
  if (district) return { region: district.region, district: district.code, county: '', other: value.placeOther ? 'subcounty' : '' };
  return { region: '', district: value.district ? OTHER : '', county: '', other: value.district ? 'district' : '' };
}

export default function PlaceSelect({ value, onChange, requirePlace = false, idPrefix = 'place' }) {
  const [pick, setPick] = useState(() => startFrom(value));
  const districts = useMemo(() => districtsIn(pick.region), [pick.region]);
  const counties = useMemo(() => (pick.district && pick.district !== OTHER ? countiesIn(pick.district) : []), [pick.district]);
  const subcounties = useMemo(() => (pick.county ? subcountiesIn(pick.county) : []), [pick.county]);
  const place = placeOf(value.subcountyCode);

  const chooseRegion = (region) => {
    setPick({ region, district: '', county: '', other: '' });
    onChange({ district: '', subcountyCode: '', placeOther: '' });
  };
  const chooseDistrict = (code) => {
    if (code === OTHER) {
      setPick((p) => ({ ...p, district: OTHER, county: '', other: 'district' }));
      onChange({ district: '', subcountyCode: '', placeOther: '' });
      return;
    }
    const district = districts.find((d) => d.code === code);
    setPick((p) => ({ ...p, district: code, county: '', other: '' }));
    onChange({ district: district?.name || '', subcountyCode: '', placeOther: '' });
  };
  const chooseCounty = (county) => {
    setPick((p) => ({ ...p, county, other: '' }));
    onChange({ subcountyCode: '', placeOther: '' });
  };
  const chooseSubcounty = (code) => {
    if (code === OTHER) {
      setPick((p) => ({ ...p, other: 'subcounty' }));
      onChange({ subcountyCode: '', placeOther: '' });
      return;
    }
    setPick((p) => ({ ...p, other: '' }));
    const chosen = placeOf(code);
    onChange({ subcountyCode: code, placeOther: '', ...(chosen ? { district: chosen.district } : {}) });
  };

  return (
    <div className="row g-2">
      <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-region`}>
        <Form.Label>Region</Form.Label>
        <Form.Select value={pick.region} onChange={(e) => chooseRegion(e.target.value)} required={requirePlace}>
          <option value="">Choose…</option>
          {REGIONS.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </Form.Select>
      </Form.Group>
      <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-district`}>
        <Form.Label>District</Form.Label>
        <Form.Select value={pick.district} onChange={(e) => chooseDistrict(e.target.value)} disabled={!pick.region && pick.district !== OTHER} required>
          <option value="">{pick.region ? 'Choose…' : 'Choose the region first'}</option>
          {districts.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
          <option value={OTHER}>Not on the list…</option>
        </Form.Select>
      </Form.Group>
      {pick.other === 'district' ? (
        <>
          <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-district-name`}>
            <Form.Label>District name</Form.Label>
            <Form.Control value={value.district} onChange={(e) => onChange({ district: e.target.value })} maxLength={100} required placeholder="e.g. a new district" />
          </Form.Group>
          <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-other`}>
            <Form.Label>Sub-county / place</Form.Label>
            <Form.Control value={value.placeOther} onChange={(e) => onChange({ placeOther: e.target.value })} maxLength={120} required={requirePlace} />
          </Form.Group>
        </>
      ) : (
        <>
          <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-county`}>
            <Form.Label>County</Form.Label>
            <Form.Select value={pick.county} onChange={(e) => chooseCounty(e.target.value)} disabled={!counties.length} required={requirePlace}>
              <option value="">{counties.length ? 'Choose…' : 'Choose the district first'}</option>
              {counties.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </Form.Select>
          </Form.Group>
          <Form.Group className="col-6 col-md-3" controlId={`${idPrefix}-subcounty`}>
            <Form.Label>Sub-county</Form.Label>
            {pick.other === 'subcounty' ? (
              <Form.Control value={value.placeOther} onChange={(e) => onChange({ placeOther: e.target.value })} maxLength={120} required={requirePlace} placeholder="Type the sub-county or place" autoFocus />
            ) : (
              <Form.Select value={value.subcountyCode} onChange={(e) => chooseSubcounty(e.target.value)} disabled={!pick.county} required={requirePlace}>
                <option value="">{pick.county ? 'Choose…' : 'Choose the county first'}</option>
                {subcounties.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                {pick.county && <option value={OTHER}>Not on the list…</option>}
              </Form.Select>
            )}
          </Form.Group>
        </>
      )}
      <div className="col-12">
        <Form.Text>
          {place
            ? <><i className="bi bi-geo-alt me-1" />{place.subcounty}, {place.county} county, {place.district}, {place.region}. Leads can then show it on the public map.</>
            : pick.other
              ? <><i className="bi bi-info-circle me-1" />Places not on the official list are kept, but stay off the public map.</>
              : 'The sub-county places the event on the map.'}
          {pick.other === 'subcounty' && <button type="button" className="btn btn-link btn-sm p-0 ms-2 align-baseline" onClick={() => { setPick((p) => ({ ...p, other: '' })); onChange({ placeOther: '' }); }}>Back to the list</button>}
        </Form.Text>
      </div>
    </div>
  );
}
