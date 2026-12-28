export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const key = process.env.CONGRESS_API_KEY;
  if (!key) return res.status(503).json({ error: 'Congress data is not configured.' });
  const year = new Date().getUTCFullYear();
  const congress = Math.floor((year - 2025) / 2) + 119;
  const session = year % 2 ? 1 : 2;
  const base = `https://api.congress.gov/v3/house-vote/${congress}/${session}`;
  const query = new URLSearchParams({ format: 'json', limit: '250', api_key: key });
  try {
    const response = await fetch(`${base}?${query}`, { headers: { Accept: 'application/json' } });
    if (!response.ok) return res.status(502).json({ error: `Congress.gov returned ${response.status}.` });
    const data = await response.json();
    let rows = data.houseRollCallVotes || data.houseRollCallVote || [];
    if (!Array.isArray(rows)) rows = rows.houseRollCallVote || rows.item || [];
    const candidates = rows.slice(0, 40);
    const detailed = await Promise.all(candidates.map(async (v) => {
      const number = v.rollCallNumber || v.voteNumber || v.number;
      if (!number) return null;
      try {
        const detailUrl = `${base}/${number}?format=json&api_key=${encodeURIComponent(key)}`;
        const dr = await fetch(detailUrl, { headers: { Accept: 'application/json' } });
        if (!dr.ok) return null;
        const dd = await dr.json();
        return dd.houseRollCallVote || dd.houseVote || dd;
      } catch { return null; }
    }));
    const votes = detailed.map((v) => {
      if (!v) return null;
      const question = v.voteQuestion || v.question || '';
      const finalPassage = /^On (?:Motion to Suspend the Rules and Pass(?:, as Amended)?|Passage(?: of .*)?)$/i.test(question.trim());
      const number = v.rollCallNumber || v.voteNumber || v.number || null;
      const legislationType = v.legislationType || '';
      const legislationNumber = v.legislationNumber || '';
      return {
        id: `${congress}-${session}-${number || ''}`,
        chamber: 'House', congress, session, number, question,
        date: v.startDate || v.voteDate || null,
        result: v.result || '',
        title: legislationType && legislationNumber ? `${legislationType} ${legislationNumber}` : question,
        bill: legislationType && legislationNumber ? `${legislationType} ${legislationNumber}` : '',
        source: v.legislationUrl || v.url || 'https://www.congress.gov/house-vote',
        yeas: Number(v.yeaTotal ?? v.yeas ?? 0),
        nays: Number(v.nayTotal ?? v.nays ?? 0),
        notVoting: Number(v.notVotingTotal ?? 0), finalPassage
      };
    }).filter(v => v?.finalPassage && v.number).sort((a,b) => new Date(b.date || 0)-new Date(a.date || 0)).slice(0, 12);
    await Promise.all(votes.map(async v => {
      try {
        const type = String(v.bill.split(' ')[0] || '').toLowerCase();
        const number = v.bill.split(' ')[1];
        if (type && number) {
          const billUrl = `https://api.congress.gov/v3/bill/${congress}/${type}/${number}?format=json&api_key=${encodeURIComponent(key)}`;
          const br = await fetch(billUrl, { headers: { Accept: 'application/json' } });
          if (br.ok) {
            const bd = await br.json();
            const bill = bd.bill || {};
            v.title = bill.title || v.title;
            v.summary = bill.latestAction?.text || '';
          }
        }
      } catch { /* Keep the official bill number if metadata lookup fails. */ }
    }));
    await Promise.all(votes.map(async v => {
      try {
        const memberUrl = `${base}/${v.number}/members?format=json&api_key=${encodeURIComponent(key)}`;
        const mr = await fetch(memberUrl, { headers: { Accept: 'application/json' } });
        if (!mr.ok) return;
        const md = await mr.json();
        const details = md.houseRollCallVoteMemberVotes || md.houseRollCallVote || {};
        let members = details.results?.item || details.results || details.members || [];
        if (!Array.isArray(members)) members = [members];
        const total = { yea: 0, nay: 0, present: 0, notVoting: 0 };
        v.memberVotes = members.map(m => {
          const vote = String(m.voteCast || '').toLowerCase();
          if (/^(aye|yea)$/.test(vote)) total.yea++;
          else if (/^(nay|no)$/.test(vote)) total.nay++;
          else if (vote === 'present') total.present++;
          else total.notVoting++;
          return { bioguideId: m.bioguideId || m.bioguideID || m.member?.bioguideId || m.memberBioguideId, vote: vote || String(m.vote || 'not voting').toLowerCase() };
        });
        v.yeas = total.yea; v.nays = total.nay; v.notVoting = total.notVoting;
      } catch { v.memberVotes = []; }
    }));
    return res.status(200).json({ source: 'Congress.gov', congress, session, fetchedAt: new Date().toISOString(), votes });
  } catch {
    return res.status(502).json({ error: 'Could not reach Congress.gov.' });
  }
}
