export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const key = process.env.CONGRESS_API_KEY;
  if (!key) return res.status(503).json({ error: 'Congress data is not configured.' });
  const year = new Date().getUTCFullYear();
  const congress = Math.floor((year - 2025) / 2) + 119;
  const session = year % 2 ? 1 : 2;
  const url = new URL(`https://api.congress.gov/v3/house-vote/${congress}/${session}`);
  url.searchParams.set('format', 'json'); url.searchParams.set('limit', '250'); url.searchParams.set('api_key', key);
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) return res.status(502).json({ error: `Congress.gov returned ${response.status}.` });
    const data = await response.json();
    const rows = data.houseRollCallVotes || data.houseVotes || data.votes || [];
    const votes = rows.map((v) => {
      const question = v.question || v.voteQuestion || v.description || '';
      const finalPassage = /on passage|passage of|suspend the rules and pass|on motion to suspend.*pass/i.test(question) && !/adjourn|table|recommit|previous question|cloture/i.test(question);
      const bill = v.bill || v.legislation || {};
      return {
        id: `${congress}-${session}-${v.rollCallNumber || v.voteNumber || v.number || ''}`,
        chamber: 'House', congress, session,
        number: v.rollCallNumber || v.voteNumber || v.number || null,
        question,
        date: v.startDate || v.date || v.voteDate || null,
        result: v.result || v.voteResult || '',
        title: bill.title || v.billTitle || question,
        bill: bill.number || bill.billNumber || v.billNumber || '',
        source: v.url || v.sourceUrl || `https://www.congress.gov/`,
        yeas: Number(v.yeas ?? v.yea ?? v.yeaCount ?? 0),
        nays: Number(v.nays ?? v.nay ?? v.nayCount ?? 0),
        notVoting: Number(v.notVoting ?? v.notVotingCount ?? 0),
        finalPassage
      };
    }).filter(v => v.finalPassage).sort((a,b) => new Date(b.date || 0)-new Date(a.date || 0));
    return res.status(200).json({ source: 'Congress.gov', congress, session, fetchedAt: new Date().toISOString(), votes });
  } catch (error) {
    return res.status(502).json({ error: 'Could not reach Congress.gov.' });
  }
}
