// Told Ya So — Cloudflare Worker: JSON API + receipt pages. Static app lives in /public.
const HOURS48 = 48 * 3600 * 1000;
const CONFIDENCE = [60, 70, 80, 90, 99];
const WHERE = ['app', 'in_person', 'text', 'screenshot'];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const dev = deviceFrom(req);
    let res;
    try {
      if (url.pathname.startsWith('/api/')) res = await api(req, env, url, dev.id);
      else if (url.pathname.startsWith('/r/')) res = await receipt(env, url.pathname.slice(3));
      else res = await env.ASSETS.fetch(req);
    } catch (e) {
      res = e instanceof HttpError ? json({ error: e.message }, e.status) : json({ error: 'Something went wrong.' }, 500);
      if (!(e instanceof HttpError)) console.error(e);
    }
    if (dev.fresh) {
      res = new Response(res.body, res);
      res.headers.append('Set-Cookie', `tys=${dev.id}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
    }
    return res;
  },
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (status, msg) => { throw new HttpError(status, msg); };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const now = () => Date.now();
const rid = (n = 12, abc = 'abcdefghjkmnpqrstuvwxyz23456789') => { const b = crypto.getRandomValues(new Uint8Array(n)); return [...b].map(x => abc[x % abc.length]).join(''); };
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function deviceFrom(req) {
  const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)tys=([a-z0-9]{32})/);
  return m ? { id: m[1], fresh: false } : { id: rid(32), fresh: true };
}

async function body(req) {
  if (req.method !== 'POST') fail(405, 'Use POST.');
  try { return await req.json(); } catch { fail(400, 'Bad request.'); }
}

// ---------- API ----------
async function api(req, env, url, dev) {
  const db = env.DB;
  const p = url.pathname.replace(/^\/api\//, '').split('/');
  const [a, id, b] = p;

  if (a === 'me' && req.method === 'GET') {
    const { results } = await db.prepare(
      `SELECT g.id, g.name, m.id AS member_id, m.name AS member_name FROM members m JOIN groups g ON g.id = m.group_id WHERE m.device_id = ? ORDER BY g.created_at`
    ).bind(dev).all();
    return json({ groups: results });
  }

  if (a === 'groups' && !id) {
    const d = await body(req);
    const name = clean(d.name, 40), you = clean(d.yourName, 24);
    if (!name || !you) fail(400, 'Give the group a name and tell us yours.');
    const gid = rid(), mid = rid(), code = rid(6, 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'), t = now();
    await db.batch([
      db.prepare('INSERT INTO groups (id, name, invite_code, created_at) VALUES (?,?,?,?)').bind(gid, name, code, t),
      db.prepare('INSERT INTO members (id, group_id, name, device_id, is_admin, joined_at, created_at) VALUES (?,?,?,?,1,?,?)').bind(mid, gid, you, dev, t, t),
    ]);
    return json({ id: gid });
  }

  if (a === 'join' && id) {
    const g = await db.prepare('SELECT id, name FROM groups WHERE invite_code = ?').bind(id.toUpperCase()).first();
    if (!g) fail(404, 'That invite link is not valid.');
    const { results: mem } = await db.prepare('SELECT id, name, device_id IS NOT NULL AS claimed, is_bot FROM members WHERE group_id = ? ORDER BY name').bind(g.id).all();
    const mine = await db.prepare('SELECT id FROM members WHERE group_id = ? AND device_id = ?').bind(g.id, dev).first();
    if (req.method === 'GET') return json({ group: g, members: mem.filter(m => !m.is_bot).map(m => ({ id: m.id, name: m.name, claimed: !!m.claimed })), already: !!mine });
    if (mine) return json({ id: g.id });
    const d = await body(req);
    const t = now();
    if (d.memberId) {
      const r = await db.prepare('UPDATE members SET device_id = ?, joined_at = ? WHERE id = ? AND group_id = ? AND device_id IS NULL AND is_bot = 0').bind(dev, t, d.memberId, g.id).run();
      if (!r.meta.changes) fail(409, 'Someone already claimed that name.');
    } else {
      const n = clean(d.newName, 24);
      if (!n) fail(400, 'Type your name.');
      if (mem.some(m => m.name.toLowerCase() === n.toLowerCase())) fail(409, 'That name is already in the group. Pick it from the list instead.');
      await db.prepare('INSERT INTO members (id, group_id, name, device_id, joined_at, created_at) VALUES (?,?,?,?,?,?)').bind(rid(), g.id, n, dev, t, t).run();
    }
    return json({ id: g.id });
  }

  if (a === 'g' && id) {
    const me = await memberOf(db, id, dev);
    if (!b && req.method === 'GET') return json(await groupView(db, id, me));
    if (b === 'members') {
      const d = await body(req);
      const n = clean(d.name, 24);
      if (!n) fail(400, 'Type a name.');
      const dup = await db.prepare('SELECT 1 FROM members WHERE group_id = ? AND lower(name) = lower(?)').bind(id, n).first();
      if (dup) fail(409, `${n} is already in the group.`);
      await db.prepare('INSERT INTO members (id, group_id, name, created_at) VALUES (?,?,?,?)').bind(rid(), id, n, now()).run();
      return json({ ok: true });
    }
    if (b === 'takes') {
      const d = await body(req);
      const text = clean(d.text, 280);
      if (text.length < 4) fail(400, 'Write out the take.');
      const author = await db.prepare('SELECT id, device_id, is_bot FROM members WHERE id = ? AND group_id = ?').bind(d.authorId || me.id, id).first();
      if (!author) fail(400, 'Pick who said it.');
      const conf = CONFIDENCE.includes(+d.confidence) ? +d.confidence : null;
      const where = WHERE.includes(d.where) ? d.where : 'app';
      const deadline = /^\d{4}-\d{2}-\d{2}$/.test(d.deadline || '') ? d.deadline : null;
      const self = author.id === me.id;
      const tid = rid(), t = now();
      await db.batch([
        db.prepare('INSERT INTO takes (id, group_id, author_id, logged_by, said_where, text, evidence, confidence, deadline, verify, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .bind(tid, id, author.id, me.id, self ? 'app' : where, text, clean(d.evidence, 400) || null, conf, deadline, self ? 'self' : 'pending', t),
        db.prepare('INSERT INTO sides (take_id, member_id, side, odds_at, created_at) VALUES (?,?,?,?,?)').bind(tid, author.id, 'ride', 50, t),
      ]);
      return json({ id: tid });
    }
  }

  if (a === 't' && id && b) {
    const take = await db.prepare('SELECT * FROM takes WHERE id = ?').bind(id).first();
    if (!take) fail(404, 'Take not found.');
    const me = await memberOf(db, take.group_id, dev);
    const d = await body(req);
    const v = effectiveVerify(take);

    if (b === 'side') {
      if (take.status !== 'open') fail(409, 'This take is already settled.');
      if (take.author_id === me.id) fail(409, 'You said it, so you are riding with it.');
      if (!['ride', 'fade'].includes(d.side)) fail(400, 'Ride or fade?');
      const prev = await db.prepare('SELECT side, flips FROM sides WHERE take_id = ? AND member_id = ?').bind(id, me.id).first();
      if (prev && prev.side === d.side) return json({ ok: true });
      const { results: others } = await db.prepare('SELECT side FROM sides WHERE take_id = ? AND member_id != ?').bind(id, me.id).all();
      const odds = groupOdds(others);
      if (prev) await db.prepare('UPDATE sides SET side = ?, odds_at = ?, flips = flips + 1 WHERE take_id = ? AND member_id = ?').bind(d.side, odds, id, me.id).run();
      else await db.prepare('INSERT INTO sides (take_id, member_id, side, odds_at, created_at) VALUES (?,?,?,?,?)').bind(id, me.id, d.side, odds, now()).run();
      return json({ ok: true, flipped: !!prev });
    }

    if (b === 'verify') {
      if (take.author_id !== me.id) fail(403, 'Only the person who said it can confirm or dispute it.');
      if (v !== 'pending') fail(409, 'This take is already locked in.');
      if (d.action === 'confirm') await db.prepare("UPDATE takes SET verify = 'confirmed' WHERE id = ?").bind(id).run();
      else if (d.action === 'dispute') await db.prepare("UPDATE takes SET verify = 'disputed', dispute_note = ? WHERE id = ?").bind(clean(d.note, 280) || null, id).run();
      else fail(400, 'Confirm or dispute?');
      return json({ ok: true });
    }

    if (b === 'vote') {
      if (take.verify !== 'disputed') fail(409, 'Nothing to vote on.');
      if (take.author_id === me.id) fail(409, 'You cannot vote on your own dispute.');
      if (!['stands', 'strike'].includes(d.vote)) fail(400, 'Stands or strike?');
      await db.prepare('INSERT INTO votes (take_id, member_id, vote, created_at) VALUES (?,?,?,?) ON CONFLICT(take_id, member_id) DO UPDATE SET vote = excluded.vote').bind(id, me.id, d.vote, now()).run();
      const { results: vs } = await db.prepare('SELECT vote FROM votes WHERE take_id = ?').bind(id).all();
      const voters = await db.prepare('SELECT COUNT(*) AS n FROM members WHERE group_id = ? AND device_id IS NOT NULL AND is_bot = 0 AND id != ?').bind(take.group_id, take.author_id).first();
      const need = Math.floor(voters.n / 2) + 1;
      const stands = vs.filter(x => x.vote === 'stands').length, strike = vs.length - stands;
      if (stands >= need) await db.prepare("UPDATE takes SET verify = 'confirmed' WHERE id = ?").bind(id).run();
      else if (strike >= need) await db.prepare("UPDATE takes SET status = 'struck', settled_at = ? WHERE id = ?").bind(now(), id).run();
      return json({ ok: true, stands, strike, need });
    }

    if (b === 'settle') {
      if (d.result === 'reopen') {
        if (!me.is_admin) fail(403, 'Only the group admin can reopen a take.');
        await db.prepare("UPDATE takes SET status = 'open', settled_at = NULL, settled_by = NULL WHERE id = ? AND status IN ('hit','miss')").bind(id).run();
        return json({ ok: true });
      }
      if (take.status !== 'open') fail(409, 'Already settled.');
      if (v === 'disputed') fail(409, 'Settle the dispute first.');
      if (!['hit', 'miss'].includes(d.result)) fail(400, 'Hit or miss?');
      await db.prepare('UPDATE takes SET status = ?, settled_at = ?, settled_by = ? WHERE id = ?').bind(d.result, now(), me.id, id).run();
      return json({ ok: true });
    }
  }
  fail(404, 'Not found.');
}

async function memberOf(db, gid, dev) {
  const m = await db.prepare('SELECT id, name, is_admin FROM members WHERE group_id = ? AND device_id = ?').bind(gid, dev).first();
  if (!m) fail(403, 'You are not in this group. Ask for the invite link.');
  return m;
}

function effectiveVerify(t) {
  return t.verify === 'pending' && now() - t.created_at > HOURS48 ? 'confirmed' : t.verify;
}

// Group odds that a take hits: riders vs faders, smoothed so one vote doesn't swing to 0 or 100.
function groupOdds(sides) {
  const r = sides.filter(s => s.side === 'ride').length, f = sides.length - r;
  return Math.round((100 * (r + 1)) / (r + f + 2));
}

// Heat for one side on a settled take. Being right when the group disagreed pays the most.
function sideHeat(s, take) {
  const p = s.odds_at / 100, hit = take.status === 'hit';
  let h = s.side === 'ride' ? (hit ? 100 * (1 - p) : -100 * p) : (hit ? -100 * (1 - p) : 100 * p);
  if (s.member_id === take.author_id && take.confidence) h += hit ? (take.confidence - 50) / 2 : -(take.confidence - 50);
  return Math.round(h - 10 * s.flips);
}

async function groupView(db, gid, me) {
  const [g, mem, takes, sides, votes] = await Promise.all([
    db.prepare('SELECT id, name, invite_code FROM groups WHERE id = ?').bind(gid).first(),
    db.prepare('SELECT id, name, device_id IS NOT NULL AS claimed, is_admin, is_bot FROM members WHERE group_id = ? ORDER BY created_at').bind(gid).all(),
    db.prepare('SELECT * FROM takes WHERE group_id = ? ORDER BY created_at DESC LIMIT 300').bind(gid).all(),
    db.prepare('SELECT s.* FROM sides s JOIN takes t ON t.id = s.take_id WHERE t.group_id = ?').bind(gid).all(),
    db.prepare('SELECT v.* FROM votes v JOIN takes t ON t.id = v.take_id WHERE t.group_id = ?').bind(gid).all(),
  ]);
  const byTake = {};
  for (const s of sides.results) (byTake[s.take_id] ||= []).push(s);
  const stats = Object.fromEntries(mem.results.map(m => [m.id, { heat: 0, w: 0, l: 0, picks: [], badges: [] }]));
  const out = takes.results.map(t => {
    const ss = byTake[t.id] || [];
    const settled = t.status === 'hit' || t.status === 'miss';
    if (settled) for (const s of ss) {
      const st = stats[s.member_id]; if (!st) continue;
      const right = (s.side === 'ride') === (t.status === 'hit');
      st.heat += sideHeat(s, t); right ? st.w++ : st.l++;
      st.picks.push({ at: t.settled_at, right, side: s.side, odds: s.odds_at });
      if (right && s.side === 'ride' && s.odds_at <= 20) st.nostra = true;
      if (s.member_id === t.author_id && t.confidence === 99 && t.status === 'miss') st.busted = true;
    }
    const v = effectiveVerify(t);
    const tv = votes.results.filter(x => x.take_id === t.id);
    return {
      id: t.id, authorId: t.author_id, loggedBy: t.logged_by, where: t.said_where, text: t.text, evidence: t.evidence,
      confidence: t.confidence, deadline: t.deadline, verify: v, disputeNote: t.dispute_note, status: t.status,
      createdAt: t.created_at, settledAt: t.settled_at, settledBy: t.settled_by,
      odds: groupOdds(ss),
      sides: ss.map(s => ({ memberId: s.member_id, side: s.side, oddsAt: s.odds_at, flips: s.flips })),
      votes: { stands: tv.filter(x => x.vote === 'stands').length, strike: tv.filter(x => x.vote === 'strike').length, mine: tv.find(x => x.member_id === me.id)?.vote || null },
    };
  });
  for (const st of Object.values(stats)) {
    st.picks.sort((x, y) => x.at - y.at);
    const rides = st.picks.filter(x => x.side === 'ride');
    let streak = 0; for (const x of st.picks) streak = x.right ? 0 : streak + 1;
    if (st.nostra) st.badges.push('Nostradamus');
    if (st.busted) st.badges.push('Guarantee Busted');
    if (streak >= 5) st.badges.push('Ice Cold');
    if (rides.length >= 5 && rides.reduce((a, x) => a + x.odds, 0) / rides.length >= 80) st.badges.push('Bandwagon');
    delete st.picks; delete st.nostra; delete st.busted;
  }
  return {
    group: { id: g.id, name: g.name, invite: g.invite_code },
    me: { id: me.id, name: me.name, admin: !!me.is_admin },
    members: mem.results.map(m => ({ id: m.id, name: m.name, claimed: !!m.claimed, admin: !!m.is_admin, bot: !!m.is_bot, ...stats[m.id] })),
    takes: out,
  };
}

// ---------- Receipt page (shareable link) ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function receipt(env, id) {
  const t = await env.DB.prepare('SELECT t.*, g.name AS gname, m.name AS author FROM takes t JOIN groups g ON g.id = t.group_id JOIN members m ON m.id = t.author_id WHERE t.id = ?').bind(id).first();
  if (!t) return new Response('Receipt not found.', { status: 404 });
  const { results: ss } = await env.DB.prepare('SELECT side, odds_at FROM sides WHERE take_id = ? AND member_id != ?').bind(id, t.author_id).all();
  const riders = ss.filter(s => s.side === 'ride').length, faders = ss.length - riders;
  const hit = t.status === 'hit', miss = t.status === 'miss';
  const stamp = hit ? 'TOLD YA SO' : miss ? 'INCOMPLETE' : 'ON THE RECORD';
  const bg = hit ? '#E2531A' : miss ? '#2563EB' : '#14130F';
  const day = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' });
  const title = `${t.author}: "${t.text}"`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(stamp)} · ${esc(title)}</title><meta property="og:title" content="${esc(stamp)}. ${esc(title)}"><meta property="og:description" content="Receipt from ${esc(t.gname)} on Told Ya So.">
<link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/app.css"></head><body class="rc-body">
<main class="rc" style="background:${bg}"><div class="rc-top"><div class="rc-stamp">${esc(stamp)}<span>.</span></div><img src="/ref-${hit ? 'td' : miss ? 'inc' : 'whistle'}.svg" alt="" width="84" height="99"></div>
<p class="rc-take">“${esc(t.text)}”</p>
<p class="rc-meta"><b>${esc(t.author)}</b> said it ${esc(day(t.created_at))}${t.confidence ? ` · ${t.confidence === 99 ? 'Guaranteed' : t.confidence + '% sure'}` : ''}.<br>
${t.settled_at ? `Settled ${esc(day(t.settled_at))}. ` : ''}Riding: ${riders} · Fading: ${faders}${t.status === 'struck' ? '<br>Struck by group vote.' : ''}</p>
<div class="rc-foot"><span>Told Ya So<b>.</b></span><span>${esc(t.gname)}</span></div></main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
