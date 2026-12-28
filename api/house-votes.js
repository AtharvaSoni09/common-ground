function items(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  for (const key of ['item','summary','format','textVersion']) {
    if (Array.isArray(value[key])) return value[key];
    if (value[key] && typeof value[key] === 'object') return [value[key]];
  }
  return Object.values(value).some(v => typeof v !== 'object') ? [value] : [];
}
function cleanText(html) {
  return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(?:p|div|section|article|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&mdash;/gi, '—').replace(/&ndash;/gi, '–').replace(/&sect;/gi, '§')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
function textSummary(fullText, title) {
  const text = cleanText(fullText);
  const candidates = [];
  const boilerplate = /^(?:be it enacted|this act may be cited|table of contents|definitions|contents|section 1\.|sec\. 1\.)/i;
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g) || [];
  let offset = 0;
  for (const raw of sentences) {
    const sentence = raw.trim();
    const at = text.indexOf(raw, offset);
    offset = Math.max(offset, at + raw.length);
    if (sentence.length < 65 || sentence.length > 420 || boilerplate.test(sentence)) continue;
    if (title && sentence.toLowerCase().includes(title.toLowerCase()) && sentence.length < 150) continue;
    const actionWords = (sentence.match(/\b(?:shall|must|requires?|establish(?:es)?|authoriz(?:e|es)|prohibit(?:s)?|direct(?:s)?|amend(?:s)?|repeal(?:s)?|provide(?:s)?|create(?:s)?|expand(?:s)?|increase(?:s)?|reduce(?:s)?|permit(?:s)?|ensure(?:s)?|designate(?:s)?|appropriate(?:s)?)\b/gi) || []).length;
    const distinctWords = new Set(sentence.toLowerCase().match(/[a-z]{5,}/g) || []).size;
    const lengthScore = sentence.length > 100 && sentence.length < 290 ? 3 : 1;
    const earlyPenalty = at < text.length * 0.04 ? 2 : 0;
    candidates.push({ sentence, at, score: actionWords * 3 + Math.min(distinctWords / 8, 3) + lengthScore - earlyPenalty });
  }
  const chosen = [];
  for (const item of [...candidates].sort((a,b) => b.score-a.score)) {
    if (chosen.every(x => Math.abs(x.at - item.at) > 700)) chosen.push(item);
    if (chosen.length === 3) break;
  }
  return chosen.sort((a,b)=>a.at-b.at).map(x=>x.sentence).join(' ');
}
function percent(n, denominator) { return denominator ? Math.round((n / denominator) * 100) : null; }
function partyBreakdown(memberVotes) {
  const groups = { D: { yea: 0, nay: 0, present: 0, notVoting: 0 }, R: { yea: 0, nay: 0, present: 0, notVoting: 0 } };
  for (const m of memberVotes) {
    const party = String(m.party || '').toUpperCase();
    const group = party === 'D' || party.startsWith('DEM') ? groups.D : party === 'R' || party.startsWith('REP') ? groups.R : null;
    if (!group) continue;
    if (/^(aye|yea|yes)$/.test(m.vote)) group.yea++;
    else if (/^(nay|no)$/.test(m.vote)) group.nay++;
    else if (m.vote === 'present') group.present++;
    else group.notVoting++;
  }
  for (const g of Object.values(groups)) {
    const cast = g.yea + g.nay;
    g.votingMembers = cast;
    g.yeaPercent = percent(g.yea, cast);
    g.nayPercent = percent(g.nay, cast);
  }
  return groups;
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=3600');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const key = process.env.CONGRESS_API_KEY;
  if (!key) return res.status(503).json({ error: 'Congress data is not configured.' });
  const year = new Date().getUTCFullYear();
  const congress = Math.floor((year - 2025) / 2) + 119;
  const session = year % 2 ? 1 : 2;
  const base = `https://api.congress.gov/v3/house-vote/${congress}/${session}`;
  const q = new URLSearchParams({ format: 'json', limit: '250', api_key: key });
  try {
    const response = await fetch(`${base}?${q}`);
    if (!response.ok) return res.status(502).json({ error: `Congress.gov returned ${response.status}.` });
    const data = await response.json();
    let rows = data.houseRollCallVotes || data.houseRollCallVote || [];
    if (!Array.isArray(rows)) rows = rows.houseRollCallVote || rows.item || [];
    const detailed = await Promise.all(rows.slice(0, 40).map(async v => {
      const number = v.rollCallNumber || v.voteNumber || v.number;
      if (!number) return null;
      try {
        const r = await fetch(`${base}/${number}?format=json&api_key=${encodeURIComponent(key)}`);
        if (!r.ok) return null;
        const d = await r.json();
        return d.houseRollCallVote || d.houseVote || d;
      } catch { return null; }
    }));
    const votes = detailed.map(v => {
      if (!v) return null;
      const question = v.voteQuestion || v.question || '';
      const finalPassage = /^On (?:Motion to Suspend the Rules and Pass(?:, as Amended)?|Passage(?: of .*)?)$/i.test(question.trim());
      const number = v.rollCallNumber || v.voteNumber || v.number || null;
      const type = String(v.legislationType || '').toUpperCase();
      const billNumber = String(v.legislationNumber || '');
      return { id: `${congress}-${session}-${number || ''}`, chamber: 'House', congress, session, number, question,
        date: v.startDate || v.voteDate || null, result: v.result || '', title: type && billNumber ? `${type} ${billNumber}` : question,
        bill: type && billNumber ? `${type} ${billNumber}` : '', source: v.legislationUrl || v.url || 'https://www.congress.gov/house-vote',
        yeas: 0, nays: 0, notVoting: 0, finalPassage };
    }).filter(v => v?.finalPassage && v.number).sort((a,b) => new Date(b.date || 0)-new Date(a.date || 0)).slice(0, 12);

    await Promise.all(votes.map(async v => {
      try {
        const membersUrl = `${base}/${v.number}/members?format=json&api_key=${encodeURIComponent(key)}`;
        const mr = await fetch(membersUrl);
        if (mr.ok) {
          const md = await mr.json();
          const root = md.houseRollCallVoteMemberVotes || md.houseRollCallVote || {};
          let members = root.results?.item || root.results || root.members || [];
          if (!Array.isArray(members)) members = [members];
          v.memberVotes = members.map(m => ({
            bioguideId: m.bioguideId || m.bioguideID || m.member?.bioguideId || m.memberBioguideId,
            vote: String(m.voteCast || m.vote || 'not voting').toLowerCase(),
            party: m.voteParty || m.party || m.partyCode || ''
          }));
          const yea = v.memberVotes.filter(m => /^(aye|yea|yes)$/.test(m.vote)).length;
          const nay = v.memberVotes.filter(m => /^(nay|no)$/.test(m.vote)).length;
          v.yeas = yea; v.nays = nay;
          v.notVoting = v.memberVotes.filter(m => /not voting/.test(m.vote)).length;
          v.partyBreakdown = partyBreakdown(v.memberVotes);
        } else v.memberVotes = [];
      } catch { v.memberVotes = []; }
    }));

    await Promise.all(votes.map(async v => {
      const [type, number] = v.bill.split(' ');
      if (!type || !number) return;
      const prefix = `https://api.congress.gov/v3/bill/${congress}/${type.toLowerCase()}/${number}`;
      const query = `?format=json&api_key=${encodeURIComponent(key)}`;
      try {
        const [billR, textR] = await Promise.all([
          fetch(`${prefix}${query}`), fetch(`${prefix}/text${query}`)
        ]);
        let bill = {};
        if (billR.ok) bill = (await billR.json()).bill || {};
        if (bill.title) v.title = bill.title;
        const texts = textR.ok ? await textR.json() : {};
        const versions = items(texts.textVersions?.item || texts.textVersions || texts.textVersion);
        const latestVersion = versions[0];
        const formats = items(latestVersion?.formats?.item || latestVersion?.formats);
        const preferred = formats.find(f => /formatted text/i.test(f.type || f.format || '')) || formats.find(f => /formatted xml/i.test(f.type || f.format || '')) || formats[0];
        v.textUrl = preferred?.url || null;
        if (v.textUrl) {
          const fullTextResponse = await fetch(v.textUrl);
          if (fullTextResponse.ok) v.summary = textSummary(await fullTextResponse.text(), bill.title || v.title);
        }
        if (v.summary) v.summarySource = 'Our summary, based on full bill text';
        else {
          const officialTitle = String(bill.title || v.title).replace(/[.!?]+$/, '');
          const latestAction = bill.latestAction?.text || v.result || 'final passage vote recorded';
          v.summary = `The full-text file could not be summarized automatically. This measure concerns ${officialTitle}. Congress.gov lists the latest action as ${latestAction}${bill.latestAction?.actionDate ? ` on ${bill.latestAction.actionDate}` : ''}.`;
          v.summarySource = 'Congress.gov metadata note';
        }
      } catch { v.summary = ''; v.textUrl = null; }
    }));
    return res.status(200).json({ source: 'Congress.gov', congress, session, fetchedAt: new Date().toISOString(), votes });
  } catch {
    return res.status(502).json({ error: 'Could not reach Congress.gov.' });
  }
}
