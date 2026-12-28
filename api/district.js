export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { city, state, zip, street } = req.body || {};
  if (!city || !state || !/^\d{5}$/.test(String(zip || ''))) return res.status(400).json({ error: 'Enter a city, state, and five digit ZIP code.' });
  if (!street || street.trim().length < 5) return res.status(200).json({ status: 'address_required', message: 'A city or ZIP can cross district lines. Add your street address to match your district precisely.' });
  const params = new URLSearchParams({ street: street.trim(), city: city.trim(), state: state.trim().toUpperCase(), zip: String(zip), benchmark: 'Public_AR_Current', vintage: 'Current_Current', format: 'json' });
  try {
    const response = await fetch(`https://geocoding.geo.census.gov/geocoder/geographies/address?${params}`);
    if (!response.ok) return res.status(502).json({ error: 'The Census district lookup is temporarily unavailable.' });
    const data = await response.json();
    const match = data.result?.addressMatches?.[0];
    if (!match) return res.status(200).json({ status: 'not_found', message: 'We could not match that address. Check the details or try another address.' });
    const districts = match.geographies?.['119th Congressional Districts'] || match.geographies?.['Congressional Districts'] || [];
    const d = districts[0];
    if (!d) return res.status(200).json({ status: 'not_found', message: 'The Census lookup did not return a current congressional district for that address.' });
    return res.status(200).json({ status: 'matched', state: d.STATE, district: d.CD119 || d.CD || d.BASENAME, name: d.NAME, matchedAddress: match.matchedAddress });
  } catch {
    return res.status(502).json({ error: 'The Census district lookup is temporarily unavailable.' });
  }
}
