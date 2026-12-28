export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { city, state, zip, street } = req.body || {};
  if (!city || !state || !/^\d{5}$/.test(String(zip || ''))) return res.status(400).json({ error: 'Enter a city, state, and five digit ZIP code.' });
  if (!street || street.trim().length < 5) return res.status(200).json({ status: 'address_required', message: 'A city or ZIP can cross district lines. Add your street address to match your district precisely.' });
  const params = new URLSearchParams({ street: street.trim(), city: city.trim(), state: state.trim().toUpperCase(), zip: String(zip), benchmark: 'Public_AR_Current', vintage: 'Current_Current', layers: '119th Congressional Districts', format: 'json' });
  try {
    const response = await fetch(`https://geocoding.geo.census.gov/geocoder/geographies/address?${params}`);
    if (!response.ok) return res.status(502).json({ error: 'The Census district lookup is temporarily unavailable.' });
    const data = await response.json();
    const match = data.result?.addressMatches?.[0];
    if (!match) return res.status(200).json({ status: 'not_found', message: 'We could not match that address. Check the details or try another address.' });
    const districtLayer = Object.entries(match.geographies || {}).find(([name]) => /congressional districts/i.test(name));
    const rawDistricts = districtLayer?.[1];
    const districts = Array.isArray(rawDistricts) ? rawDistricts : rawDistricts ? [rawDistricts] : [];
    const d = districts[0];
    if (!d) return res.status(200).json({ status: 'not_found', message: 'Census matched the address but returned no congressional district. Check the street number, street suffix, city, and ZIP code.' });
    const district = d.CD119 || d.CD || d.BASENAME;
    let member = null;
    const congress = Math.floor((new Date().getUTCFullYear() - 2025) / 2) + 119;
    const key = process.env.CONGRESS_API_KEY;
    if (key) {
      const memberUrl = new URL(`https://api.congress.gov/v3/member/congress/${congress}/${state.trim().toUpperCase()}/${district}`);
      memberUrl.searchParams.set('format', 'json'); memberUrl.searchParams.set('currentMember', 'true'); memberUrl.searchParams.set('api_key', key);
      const memberResponse = await fetch(memberUrl, { headers: { Accept: 'application/json' } });
      if (memberResponse.ok) {
        const md = await memberResponse.json();
        const m = (md.members || [])[0];
        if (m) member = { bioguideId: m.bioguideId, name: m.name || [m.firstName,m.lastName].filter(Boolean).join(' '), party: m.partyName || m.party };
      }
    }
    return res.status(200).json({ status: 'matched', state: state.trim().toUpperCase(), district, name: d.NAME, member, matchedAddress: match.matchedAddress });
  } catch {
    return res.status(502).json({ error: 'The Census district lookup is temporarily unavailable.' });
  }
}
