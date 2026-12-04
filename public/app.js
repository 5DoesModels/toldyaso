// Told Ya So — mobile web app (no framework). Routes live in the hash: #/g/<group>/...
(() => {
  const $app = document.getElementById('app');
  const CONF = [[60, 'Lean'], [70, 'Like it'], [80, 'Love it'], [90, 'Lock'], [99, 'Guarantee']];
  const WHERE = { in_person: 'in person', text: 'group text', screenshot: 'screenshot' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => { const w = n.trim().split(/\s+/); return esc((w.length > 1 ? w[0][0] + w[1][0] : n.trim().slice(0, 2)).toUpperCase()); };
  const day = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const confName = c => (CONF.find(x => x[0] === c) || [])[1];
  let G = null; // last loaded group view
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
    const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#121110' : '#F6F3EC');
  }
  applyTheme(store.get('tys-theme') || 'auto');
  const COLORS = ['#14130F', '#E2531A', '#2563EB', '#1F7A45', '#7C3AED', '#B42318', '#B7791F', '#0E7490'];
  const ICON = {
    football: '<ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-40 12 12)"/><path d="M9.5 14.5l5-5M10.5 11.5l2 2M12 10l2 2"/>',
    flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.5 2.7-5.6 3.8-9.3 2.2 1.6 3.3 3.6 3.4 5.6 1-.8 1.6-2 1.8-3.2 2.4 1.9 4 4.4 4 6.9C18.5 18.3 16 21 12 21z"/>',
    whistle: '<circle cx="9" cy="14" r="5"/><path d="M13 11h8v4h-5"/><path d="M4 9l2 2"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4h12l-3 4 3 4H6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  };
  const CROWN = '<svg class="crown" viewBox="0 0 24 16" aria-label="crown"><path d="M2 14L4 3l5 5 3-7 3 7 5-5 2 11z" fill="#E8B04A" stroke="#14130F" stroke-width="1.5" stroke-linejoin="round"/></svg>';
  function avatar(m, big) {
    const c = m.color || (m.claimed ? '#14130F' : 'transparent');
    const inner = m.icon && ICON[m.icon] ? `<svg viewBox="0 0 24 24" width="${big ? 34 : 22}" height="${big ? 34 : 22}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[m.icon]}</svg>` : initials(m.name);
    return `<span class="av ${m.claimed || m.color ? '' : 'ghost'} ${big ? 'big' : ''} ${m.hotStreak >= 3 ? 'fire' : ''}" style="${m.claimed || m.color ? `background:${c}` : ''}">${inner}${m.crown ? CROWN : ''}</span>`;
  }
  const member = id => G?.members.find(m => m.id === id);
  let draft = {};

  async function api(path, data) {
    const r = await fetch('/api/' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Something went wrong.');
    return j;
  }
  function toast(msg) {
    const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 2600);
  }
  const go = h => { if (location.hash === h) route(); else location.hash = h; };
  const brand = (href = '#/') => `<a class="brand" href="${href}"><img src="/ref-td.svg" alt=""><span>Told Ya So<span class="dot">.</span></span></a>`;
  const name = id => id === 'ref' ? 'the Ref' : G?.members.find(m => m.id === id)?.name || 'Someone';
  const fmtDay = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

  // ---------- router ----------
  async function route() {
    const join = location.pathname.match(/^\/j\/([A-Za-z0-9]{6})$/);
    const h = location.hash.replace(/^#\/?/, '').split('/');
    try {
      if (join && !location.hash) return await joinView(join[1]);
      if (h[0].startsWith('share')) return await shareView();
      if (h[0] === 'g' && h[1]) {
        if (!G || G.group.id !== h[1] || !h[2] || ['week', 'board', 'members', 'debates', 'settings', 'how', 'p'].includes(h[2])) G = await api('g/' + h[1]);
        const v = h[2] || 'takes';
        if (v === 'd' && h[3] === 'new') return newDebateView();
        if (v === 'd' && h[3]) return debateView(h[3]);
        if (v === 'debates') return debatesView();
        if (v === 'settings') return settingsView();
        if (v === 'how') return howView();
        if (v === 'p' && h[3]) return profileView(h[3]);
        if (v === 't' && h[3]) return takeView(h[3]);
        if (v === 'new') return newView();
        if (v === 'board') return boardView();
        if (v === 'members') return membersView();
        if (v === 'week') return weekView();
        return feedView();
      }
      return await homeView();
    } catch (e) {
      $app.innerHTML = `<header class="top">${brand()}</header><p class="err">${esc(e.message)}</p><p><a href="#/">Back to your groups</a></p>`;
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // ---------- home ----------
  async function homeView() {
    const { groups } = await api('me');
    $app.innerHTML = `<header class="top">${brand()}</header>
      <div class="hero"><img src="/ref-whistle.svg" alt="The Ref"><h1 class="display">Keep the receipts.</h1><p>Log your group's takes. The Ref keeps score.</p></div>
      ${groups.length ? `<h2>Your groups</h2>${groups.map(g => `<a class="card" href="#/g/${esc(g.id)}"><div class="take">${esc(g.name)}</div><div class="meta">You're ${esc(g.member_name)}</div></a>`).join('')}` : ''}
      <h2>Start a group</h2>
      <form id="mk" class="card">
        <label class="lbl" for="gname" style="margin-top:0">Group name</label><input id="gname" type="text" maxlength="40" placeholder="High School Boys" required>
        <label class="lbl" for="yname">Your name</label><input id="yname" type="text" maxlength="24" placeholder="JC" required>
        <p class="err" id="mkerr"></p><button class="btn" style="margin-top:8px">Create group</button>
      </form>
      <p class="meta" style="text-align:center">Got an invite link? Just open it.</p>`;
    document.getElementById('mk').onsubmit = async e => {
      e.preventDefault();
      try { const r = await api('groups', { name: gname.value, yourName: yname.value }); go('#/g/' + r.id + '/members'); toast('Group made. Now add your friends.'); }
      catch (x) { mkerr.textContent = x.message; }
    };
  }

  // ---------- join ----------
  async function joinView(code) {
    const j = await api('join/' + code);
    const done = id => { history.replaceState(null, '', '/#/g/' + id); route(); };
    if (j.already) return done(j.group.id);
    const open = j.members.filter(m => !m.claimed);
    $app.innerHTML = `<header class="top">${brand()}</header>
      <div class="hero"><img src="/ref-whistle.svg" alt=""><p>You're invited to</p><h1 class="display">${esc(j.group.name)}</h1></div>
      ${open.length ? `<h2>Which one are you?</h2><div class="chips">${open.map(m => `<button class="chip ghost" data-m="${esc(m.id)}">${esc(m.name)}</button>`).join('')}</div>
      <p class="meta">Pick your name and you keep every take the group already logged for you.</p>` : ''}
      <h2>${open.length ? 'Not on the list?' : 'Your name'}</h2>
      <form id="jn"><label class="sr" for="nn">Your name</label><input id="nn" type="text" maxlength="24" placeholder="Your name"><p class="err" id="jerr"></p><button class="btn" style="margin-top:10px">Join</button></form>`;
    $app.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      try { const r = await api('join/' + code, { memberId: b.dataset.m }); done(r.id); } catch (x) { jerr.textContent = x.message; }
    });
    document.getElementById('jn').onsubmit = async e => {
      e.preventDefault();
      try { const r = await api('join/' + code, { newName: nn.value }); done(r.id); } catch (x) { jerr.textContent = x.message; }
    };
  }

  // ---------- group shell ----------
  function shell(active, inner, fab = true) {
    const gid = G.group.id;
    const tab = (k, label) => `<a href="#/g/${gid}${k ? '/' + k : ''}" ${active === k ? 'aria-current="page"' : ''}>${label}</a>`;
    $app.innerHTML = `<header class="top">${brand('#/g/' + gid)}<span style="display:flex;align-items:center"><a class="iconbtn" href="#/" aria-label="Switch group">${esc(G.group.name)} ▾</a><a class="iconbtn" href="#/g/${gid}/settings" aria-label="Settings and how it works"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></a></span></header>
      <nav class="tabs">${tab('', 'Takes')}${tab('week', 'This week')}${tab('debates', 'Debates')}${tab('board', 'Hot &amp; cold')}${tab('members', 'Members')}${tab('how', 'How it works')}</nav>
      ${inner}${fab === true ? `<a class="btn fab" href="#/g/${gid}/new">Log a take</a>` : fab || ''}`;
  }

  function takeCard(t) {
    const riders = t.sides.filter(s => s.side === 'ride').length, faders = t.sides.length - riders;
    const mine = t.sides.find(s => s.memberId === G.me.id);
    const settled = t.status === 'hit' || t.status === 'miss';
    const tags = [];
    if (t.authorId !== t.loggedBy) tags.push(`<span class="tag">logged by ${esc(name(t.loggedBy))}</span>`);
    if (t.verify === 'pending') tags.push('<span class="tag warn">waiting on confirm</span>');
    if (t.verify === 'disputed') tags.push('<span class="tag bl">disputed · under review</span>');
    if (t.confidence) tags.push(`<span class="tag or">${esc(confName(t.confidence))}</span>`);
    if (t.status === 'struck') tags.push('<span class="tag">struck</span>');
    if (t.status === 'open' && ['hit', 'miss'].includes(t.proposed)) tags.push(`<span class="tag warn">Ref says ${t.proposed === 'hit' ? 'it hit' : 'it missed'} · review</span>`);
    return `<a class="card ${settled ? 'dark' : ''}" href="#/g/${G.group.id}/t/${t.id}">
      <div class="meta"><b style="color:${settled ? '#F6F3EC' : 'var(--ink)'}">${esc(name(t.authorId))}</b> · ${day(t.createdAt)}${t.deadline ? ' · settles ' + esc(fmtDay(t.deadline)) : ''}</div>
      <div class="take">${esc(t.text)}</div>
      ${settled ? `<div class="meta" style="font-size:15px"><b style="color:${t.status === 'hit' ? '#FF8A5B' : '#8FB0FF'}">${t.status === 'hit' ? 'Told ya so.' : 'Incomplete.'}</b> ${t.status === 'hit' ? 'It hit.' : 'It missed.'}</div>`
        : `<div class="row"><div><div style="display:flex;align-items:center;gap:10px"><span class="big">${t.line != null ? t.line + '%' : '…'}</span>${mini(t)}${move(t)}</div><div class="meta">${lineLabel(t)}</div></div><div class="tags"><span class="tag or">${riders} riding</span><span class="tag bl">${faders} fading</span>${mine ? `<span class="tag ${mine.side === 'ride' ? 'or' : 'bl'}">you: ${mine.side === 'ride' ? 'riding' : 'fading'}</span>` : ''}</div></div>`}
      ${tags.length ? `<div class="tags" style="margin-top:10px">${tags.join('')}</div>` : ''}</a>`;
  }

  // things that need *me*: confirm/dispute my logged takes, vote on disputes
  function needsMe() {
    return G.takes.filter(t => (t.status === 'open' && ['hit', 'miss'].includes(t.proposed)) || (t.authorId === G.me.id && t.verify === 'pending') || (t.verify === 'disputed' && t.authorId !== G.me.id && !t.votes.mine));
  }

  function feedView() {
    const todo = needsMe();
    const open = G.takes.filter(t => t.status === 'open'), done = G.takes.filter(t => t.status !== 'open' && t.status !== 'deleted'), gone = G.takes.filter(t => t.status === 'deleted');
    shell('', `${todo.length ? `<h2>Waiting on you</h2>${todo.map(takeCard).join('')}` : ''}
      <h2>Open takes</h2>${open.filter(t => !todo.includes(t)).map(takeCard).join('') || `<p class="empty">No open takes yet. Somebody say something dumb.</p>`}
      ${done.length ? `<h2>Settled</h2>${done.map(takeCard).join('')}` : ''}
      ${gone.length ? `<h2>Deleted</h2>${gone.map(t => `<a class="card" style="opacity:.75" href="#/g/${G.group.id}/t/${t.id}"><div class="meta">Deleted by <b>${esc(name(t.deletedBy))}</b> · ${day(t.deletedAt)}</div><div class="take" style="text-decoration:line-through;font-size:17px">${esc(t.text)}</div><div class="meta">Said by ${esc(name(t.authorId))}. Doesn't count for anyone.</div></a>`).join('')}` : ''}`);
  }

  function weekView() {
    const soon = Date.now() + 14 * 864e5;
    const settling = G.takes.filter(t => t.status === 'open' && t.deadline && new Date(t.deadline + 'T12:00:00').getTime() <= soon).sort((a, b) => a.deadline.localeCompare(b.deadline));
    const unpicked = G.takes.filter(t => t.status === 'open' && !t.sides.some(s => s.memberId === G.me.id));
    shell('week', `<h2>Waiting on you</h2>${needsMe().map(takeCard).join('') || '<p class="empty">Nothing needs you.</p>'}
      <h2>Settling in the next 2 weeks</h2>${settling.map(takeCard).join('') || '<p class="empty">Nothing due soon.</p>'}
      <h2>No side yet</h2>${unpicked.map(takeCard).join('') || '<p class="empty">You have a side on everything.</p>'}`);
  }

  function boardView() {
    const ms = G.members.filter(m => !m.bot).slice().sort((a, b) => b.heat - a.heat);
    const top = ms[0];
    shell('board', `${top && top.heat > 0 ? `<div class="ref"><img src="/ref-td.svg" alt=""><div><b>HOTTEST HAND</b><div class="take" style="margin:2px 0">${esc(top.name)} · ${top.heat} heat</div></div></div>` : ''}
      <ol class="list">${ms.map((m, i) => `<li><span class="meta" style="width:18px;font-weight:700">${i + 1}</span>${avatar(m)}
        <span class="grow"><a href="#/g/${G.group.id}/p/${m.id}"><b>${esc(m.name)}</b></a>${m.id === G.me.id ? ' <span class="meta">(you)</span>' : ''}<br><span class="meta">${m.w}–${m.l}${m.badges.length ? ' · ' + m.badges.map(esc).join(', ') : ''}</span></span>
        <span class="heat ${m.heat >= 0 ? 'hot' : 'cold'}">${m.heat}</span></li>`).join('')}</ol>
      <p class="meta" style="margin-top:12px">Heat = credit for being right, priced at the real-world line when you picked a side. Riding a 20% take and hitting beats jumping on an 80% one. The crown goes to the top of the board.</p>`, false);
  }

  function membersView() {
    const link = `${location.origin}/j/${G.group.invite}`;
    shell('members', `<ul class="list">${G.members.map(m => `<li>${avatar(m)}
        <span class="grow"><a href="#/g/${G.group.id}/p/${m.id}"><b>${esc(m.name)}</b></a>${m.id === G.me.id ? ' <span class="meta">(you)</span>' : ''}<br><span class="meta">${m.admin ? 'Admin' : m.claimed ? 'Joined' : 'Not joined yet · takes can still be logged for them'}</span></span>
        <span class="tag ${m.claimed ? 'ok' : ''}">${m.claimed ? 'JOINED' : 'NOT JOINED'}</span></li>`).join('')}</ul>
      <form id="add" class="pair"><label class="sr" for="an">Add a member</label><input id="an" type="text" maxlength="24" placeholder="Add a name, like Jake"><button class="btn ink" style="width:auto">Add</button></form>
      <p class="err" id="aerr"></p>
      <h2>Invite</h2><p class="meta">Anyone with this link can join and claim their name.</p>
      <div class="pair"><a class="btn" href="sms:&body=${encodeURIComponent(`Join ${G.group.name} on Told Ya So: ${link}`)}">Text the invite</a><button class="btn line" id="cp">Copy link</button></div>`, false);
    document.getElementById('add').onsubmit = async e => {
      e.preventDefault();
      try { await api('g/' + G.group.id + '/members', { name: an.value }); G = null; toast('Added.'); route(); } catch (x) { aerr.textContent = x.message; }
    };
    document.getElementById('cp').onclick = async () => {
      try { await navigator.clipboard.writeText(link); toast('Invite link copied.'); } catch { prompt('Copy this link:', link); }
    };
  }

  // ---------- log a take ----------
  function newView() {
    draft = { authorId: G.me.id, where: 'in_person', confidence: null, ...draft };
    const self = draft.authorId === G.me.id;
    $app.innerHTML = `<header class="top"><a class="iconbtn" href="#/g/${G.group.id}">Cancel</a><b>Log a take</b><span style="width:44px"></span></header>
      <label class="lbl">Who said it?</label>
      <div class="chips">${G.members.filter(m => !m.bot).map(m => `<button type="button" class="chip ${m.claimed ? '' : 'ghost'}" data-a="${m.id}" aria-pressed="${draft.authorId === m.id}">${m.id === G.me.id ? 'Me' : esc(m.name)}</button>`).join('')}
        <a class="chip ghost" href="#/g/${G.group.id}/members">+ Someone new</a></div>
      ${self ? '' : `<label class="lbl">Where?</label><div class="chips">${Object.entries(WHERE).map(([k, v]) => `<button type="button" class="chip" data-w="${k}" aria-pressed="${draft.where === k}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div>`}
      <label class="lbl" for="tx">${self ? 'Your take' : 'What ' + esc(name(draft.authorId)) + ' said'}</label>
      <textarea id="tx" maxlength="280" placeholder="Lane Kiffin has a losing record next season">${esc(draft.text || '')}</textarea>
      ${self ? '' : `<label class="lbl" for="ev">Receipt · optional</label><input id="ev" type="text" maxlength="400" placeholder="Paste the exact text, if you have it" value="${esc(draft.evidence || '')}">`}
      <label class="lbl" for="dl">Settles by · optional, the Ref fills it in if you skip it</label><input id="dl" type="date" value="${esc(draft.deadline || '')}">
      <label class="lbl">${self ? 'How sure are you?' : 'How sure was ' + esc(name(draft.authorId)) + '?'} · optional</label>
      <div class="conf">${CONF.map(([v, n]) => `<button type="button" data-c="${v}" aria-pressed="${draft.confidence === v}">${n}<small>${v}%</small></button>`).join('')}</div>
      <div class="ref"><img src="/ref-whistle.svg" alt=""><div><b>THE REF SAYS</b>Make it checkable: who, what and by when. "Kiffin's team finishes 2027 under .500" settles clean. "Kiffin is washed" starts a fight.</div></div>
      ${self ? '' : `<p class="meta">${esc(name(draft.authorId))} can confirm or dispute it. No answer in 48 hours and it stands.</p>`}
      <p class="err" id="nerr"></p>
      <button class="btn ink" id="sv" style="margin-top:8px">${self ? 'Put it on the record' : 'Log it for ' + esc(name(draft.authorId))}</button>`;
    const keep = () => { draft.text = tx.value; draft.deadline = dl.value; if (window.ev) draft.evidence = ev.value; };
    $app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { keep(); draft.authorId = b.dataset.a; newView(); });
    $app.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { keep(); draft.where = b.dataset.w; newView(); });
    $app.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { keep(); draft.confidence = draft.confidence === +b.dataset.c ? null : +b.dataset.c; newView(); });
    sv.onclick = async () => {
      keep(); sv.disabled = true;
      try {
        const r = await api('g/' + G.group.id + '/takes', draft);
        draft = {}; G = await api('g/' + G.group.id); toast('On the record.'); go('#/g/' + G.group.id + '/t/' + r.id);
      } catch (x) { nerr.textContent = x.message; sv.disabled = false; }
    };
  }

  function move(t) {
    const h = t.history || []; if (h.length < 2) return '';
    const d = h[h.length - 1][1] - h[0][1]; if (!d) return '';
    return `<span style="font-weight:700;font-size:13px;color:${d > 0 ? 'var(--or-ink)' : 'var(--bl-ink)'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
  }
  function lineLabel(t) {
    return t.line == null ? 'setting the line…' : t.lineSource === 'market' ? 'real-world odds · market' : "real-world odds · the Ref's line";
  }
  // The Heat Check chart: the real-world line over time, plus a dot for every friend at the moment (and price) they picked a side.
  function chart(t) {
    const h = (t.history || []).slice();
    if (!h.length) return '';
    const W = 340, H = 170, L = 30, R = 10, T = 12, B = 22;
    const end = t.settledAt || Date.now(), start = Math.min(h[0][0], t.createdAt);
    const span = Math.max(end - start, 3600e3);
    const X = ms => L + ((ms - start) / span) * (W - L - R), Y = p => T + (1 - p / 100) * (H - T - B);
    const pts = [[start, h[0][1]], ...h, [end, h[h.length - 1][1]]];
    let path = `M${X(pts[0][0]).toFixed(1)},${Y(pts[0][1]).toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) path += ` H${X(pts[i][0]).toFixed(1)} V${Y(pts[i][1]).toFixed(1)}`; // steps: the line only moves when news or a market moves it
    const area = `${path} V${Y(0)} H${X(start)} Z`;
    const grid = [0, 25, 50, 75, 100].map(p => `<line x1="${L}" x2="${W - R}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--grid)" ${p === 50 ? 'stroke-dasharray="4 4"' : ''}/><text x="${L - 6}" y="${Y(p) + 3}" text-anchor="end">${p}</text>`).join('');
    const fmt = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dots = t.sides.map(sd => {
      const m = member(sd.memberId) || { name: '?' }, x = X(Math.max(start, Math.min(end, sd.at || t.createdAt))), y = Y(sd.oddsAt), c = sd.side === 'ride' ? 'var(--or)' : 'var(--bl)';
      const ini = m.name.trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
      return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="${c}" stroke="var(--card)" stroke-width="2"/><text x="${x.toFixed(1)}" y="${(y + 3.5).toFixed(1)}" text-anchor="middle" style="fill:#fff;font-size:8.5px;font-weight:800">${esc(ini)}</text><title>${esc(m.name)} ${sd.side === 'ride' ? 'rode' : 'faded'} at ${sd.oddsAt}%</title></g>`;
    }).join('');
    const endDot = t.status === 'hit' || t.status === 'miss' ? `<circle cx="${X(end)}" cy="${Y(t.status === 'hit' ? 100 : 0)}" r="6" fill="var(--ink)"/>` : `<circle cx="${X(end)}" cy="${Y(h[h.length - 1][1])}" r="5" fill="var(--or)"/>`;
    return `<figure class="chart" style="margin:8px 0"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Heat check: how the line moved and when each friend picked a side">
      <defs><linearGradient id="hc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--or)" stop-opacity=".22"/><stop offset="1" stop-color="var(--or)" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#hc)"/><path d="${path}" fill="none" stroke="var(--or)" stroke-width="2.5" stroke-linejoin="round"/>${endDot}${dots}
      <text x="${L}" y="${H - 6}">${fmt(start)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${t.settledAt ? fmt(end) : 'now'}</text></svg>
      <figcaption class="legend"><span><i style="background:var(--or)"></i>Rode it</span><span><i style="background:var(--bl)"></i>Faded it</span><span>Dot height = the line when they picked</span></figcaption></figure>`;
  }
  function mini(t) {
    const h = t.history || [];
    if (h.length < 2) return '';
    const xs = h.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const pts = h.map(([x, y]) => `${(((x - x0) / (x1 - x0 || 1)) * 70).toFixed(1)},${(26 - (y / 100) * 24).toFixed(1)}`).join(' ');
    const up = h[h.length - 1][1] >= h[0][1];
    return `<svg class="mini" viewBox="0 0 72 28" width="72" height="28" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${up ? 'var(--or)' : 'var(--bl)'}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  function lineBlock(t) {
    const r = t.sides.filter(s => s.memberId !== t.authorId && s.side === 'ride').length, f = t.sides.filter(s => s.side === 'fade').length;
    if (t.line == null) return `<div class="card" id="setting" style="margin-top:14px"><b>Setting the line…</b>
      <p class="meta" style="margin:4px 0 10px">Usually takes about 10 to 30 seconds.</p>
      <div class="prog" role="progressbar" aria-label="Setting the line" aria-valuemin="0" aria-valuemax="100"><i id="pbar"></i></div>
      <ol class="steps"><li id="st1">Checking prediction markets</li><li id="st2">Reading the latest headlines</li><li id="st3">The Ref sets the line</li></ol>
      <p class="err" id="lerr"></p><button class="chip" id="rl" hidden>Try again</button></div>`;
    const crazy = t.line <= 15 ? 'Long shot. Big heat if it hits.' : t.line <= 35 ? 'Bold take.' : t.line >= 85 ? 'Near lock. Not much heat for riding.' : t.line >= 65 ? 'Likely.' : 'Coin flip.';
    return `<div style="margin:16px 0 2px"><span class="big" style="font-size:52px">${t.line}%</span> <span class="meta">chance it hits in the real world</span></div>
      <div class="bar"><i style="width:${t.line}%"></i></div>
      <div class="tags" style="margin:6px 0"><span class="tag or">${crazy}</span><span class="tag">${t.lineSource === 'market' ? 'From a prediction market' : "The Ref's line, from the news"}</span></div>
      ${chart(t)}
      <div class="card" style="margin-top:8px"><p style="margin:0 0 6px;font-size:14px">${esc(t.lineNote || '')}</p>
        ${(t.lineLinks || []).slice(0, 4).map(l => `<a class="meta" style="display:block;padding:6px 0" href="${esc(l.u)}" target="_blank" rel="noopener">${esc(l.t)} ↗</a>`).join('')}
        <p class="meta" style="margin:6px 0 0">Updated ${t.lineAt ? new Date(t.lineAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''} · re-checked about once a day · the group: ${r} riding, ${f} fading</p>
        <button class="chip" id="rl" style="margin-top:8px">Check the line now</button></div>`;
  }
  const inFlight = {};
  async function setLineNow(t, gid) {
    const start = Date.now(), EST = 15000;
    const tick = () => {
      const el = document.getElementById('pbar'); if (!el) return;
      const f = Math.min(0.95, 1 - Math.exp(-(Date.now() - start) / (EST / 2.2)));
      el.style.width = (f * 100).toFixed(1) + '%'; el.parentElement.setAttribute('aria-valuenow', Math.round(f * 100));
      ['st1', 'st2', 'st3'].forEach((id, i) => document.getElementById(id)?.classList.toggle('on', f > i * 0.3));
      if (inFlight[t.id]) requestAnimationFrame(tick);
    };
    const retry = () => { const b = document.getElementById('rl'); if (b) { b.hidden = false; b.onclick = () => { b.hidden = true; lerr.textContent = ''; setLineNow(t, gid); }; } };
    if (inFlight[t.id]) return requestAnimationFrame(tick);
    inFlight[t.id] = true; requestAnimationFrame(tick);
    try {
      await api(`t/${t.id}/line`, {});
      G = await api('g/' + gid);
      if (location.hash.endsWith('/t/' + t.id)) { const b = document.getElementById('pbar'); if (b) b.style.width = '100%'; setTimeout(() => takeView(t.id), 250); }
      toast('The line is set.');
    } catch (x) {
      if (document.getElementById('lerr')) { lerr.textContent = x.message; retry(); }
    } finally { delete inFlight[t.id]; }
  }
  function oddsWhy(t) {
    const others = t.sides.filter(s => s.memberId !== t.authorId), r = others.filter(s => s.side === 'ride').length, f = others.length - r;
    if (!others.length) return `Starts at 50% until someone besides ${esc(name(t.authorId))} picks a side. For now, the odds only come from your group's picks, not real-world data.`;
    return `Based on ${r} riding and ${f} fading, not counting ${esc(name(t.authorId))}. Each pick moves it, with a cushion so one vote can't swing it to 0 or 100.`;
  }

  // ---------- debates ----------
  const refLine = d => d.ref ? (d.ref.pick === 'split' ? 'Split call' : `Edge: ${esc(d.ref.pick === 'a' ? d.a : d.b)}`) : 'Waiting on the Ref';
  function debatesView() {
    const gid = G.group.id;
    shell('debates', `${G.debates.map(d => `<a class="card" href="#/g/${gid}/d/${d.id}"><div class="meta">${esc(d.a)} vs ${esc(d.b)} · ${day(d.createdAt)}</div><div class="take">${esc(d.title)}</div>
        <div class="tags"><span class="tag or">${refLine(d)}</span><span class="tag">${esc(d.a)} ${d.votes.a} · ${esc(d.b)} ${d.votes.b}</span>${d.votes.mine ? '' : '<span class="tag warn">pick a side</span>'}</div></a>`).join('')
      || `<div class="ref"><img src="/ref-whistle.svg" alt=""><div><b>NO DEBATES YET</b>Paste an argument from the group chat. The Ref reads it, makes his call, then the group picks a side.</div></div>`}`,
      `<a class="btn fab" href="#/g/${gid}/d/new">Start a debate</a>`);
  }
  function newDebateView() {
    const gid = G.group.id, people = G.members.filter(m => !m.bot);
    $app.innerHTML = `<header class="top"><a class="iconbtn" href="#/g/${gid}/debates">Cancel</a><b>New debate</b><span style="width:44px"></span></header>
      <form id="df">
      <label class="lbl" for="dt">The question</label><input id="dt" type="text" maxlength="120" placeholder="Is the SEC actually soft now?" required>
      <div class="pair" style="margin-top:0"><div class="grow"><label class="lbl" for="da">Side A</label><input id="da" type="text" maxlength="24" list="pp" placeholder="Jake" required></div>
      <div class="grow"><label class="lbl" for="db">Side B</label><input id="db" type="text" maxlength="24" list="pp" placeholder="Will" required></div></div>
      <datalist id="pp">${people.map(m => `<option value="${esc(m.name)}">`).join('')}</datalist>
      <label class="lbl" for="dx">Paste the argument</label><textarea id="dx" maxlength="4000" style="min-height:200px;font:15px/1.45 Inter,sans-serif" placeholder="Copy the texts from the group chat and paste them here. Names before each message help the Ref."></textarea>
      <p class="err" id="derr"></p><button class="btn ink" id="ds" style="margin-top:8px">Send it to the Ref</button></form>`;
    df.onsubmit = async e => {
      e.preventDefault(); ds.disabled = true; ds.textContent = 'The Ref is reading it…';
      try { const r = await api('g/' + gid + '/debates', { title: dt.value, sideA: da.value, sideB: db.value, transcript: dx.value }); G = await api('g/' + gid); go('#/g/' + gid + '/d/' + r.id); }
      catch (x) { derr.textContent = x.message; ds.disabled = false; ds.textContent = 'Send it to the Ref'; }
    };
  }
  function debateView(did) {
    const gid = G.group.id, d = G.debates.find(x => x.id === did);
    if (!d) { $app.innerHTML = `<p class="err">Debate not found.</p><a href="#/g/${gid}/debates">Back</a>`; return; }
    const tot = d.votes.a + d.votes.b, pa = tot ? Math.round(100 * d.votes.a / tot) : 50;
    $app.innerHTML = `<header class="top"><a class="iconbtn" href="#/g/${gid}/debates">‹ Back</a><span class="meta">Debate</span><span style="width:44px"></span></header>
      <div class="meta">${esc(d.a)} vs ${esc(d.b)} · started by ${esc(name(d.createdBy))}</div>
      <h1 class="display" style="font-size:28px;line-height:1.1">${esc(d.title)}</h1>
      <details style="margin:10px 0"><summary class="meta" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Read the argument</summary><div class="quote" style="white-space:pre-wrap">${esc(d.transcript)}</div></details>
      ${d.ref ? `<div class="ref"><img src="/ref-whistle.svg" alt=""><div><b>THE REF'S CALL · ${d.ref.pick === 'split' ? 'SPLIT' : 'EDGE: ' + esc((d.ref.pick === 'a' ? d.a : d.b).toUpperCase())}</b><div style="font-weight:700;margin:2px 0">${esc(d.ref.call)}</div>${esc(d.ref.reason)}</div></div>
        <p class="meta">The Ref is an AI giving an opinion. The group gets the final say.</p>`
        : `<div class="ref"><img src="/ref-whistle.svg" alt=""><div><b>THE REF COULDN'T MAKE A CALL</b>He may be out of free calls for today. Try again later.</div></div><button class="chip" id="rr">Ask the Ref again</button>`}
      <h2>The group</h2>
      <div class="row" style="font-weight:700;font-size:14px"><span class="hot">${esc(d.a)} · ${d.votes.a}</span><span class="cold">${esc(d.b)} · ${d.votes.b}</span></div>
      <div class="bar"><i style="width:${pa}%"></i></div>
      <div class="pair"><button class="btn ${d.votes.mine === 'a' ? '' : 'line'}" data-p="a">Side with ${esc(d.a)}</button><button class="btn ${d.votes.mine === 'b' ? 'blue' : 'line'}" data-p="b">Side with ${esc(d.b)}</button></div>
      <h2>More texts came in?</h2><textarea id="mx" style="min-height:90px;font:15px/1.45 Inter,sans-serif" placeholder="Paste the new messages. The Ref will look again."></textarea>
      <button class="btn ink" id="mb" style="margin-top:8px">Add and re-review</button>`;
    const act = async (path, data, msg) => { try { await api(path, data); G = await api('g/' + gid); if (msg) toast(msg); debateView(did); } catch (x) { toast(x.message); } };
    $app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => act(`d/${did}/vote`, { pick: b.dataset.p }, 'Vote in.'));
    if (window.rr) rr.onclick = () => act(`d/${did}/ref`, {}, 'The Ref looked again.');
    mb.onclick = () => { mb.disabled = true; mb.textContent = 'The Ref is reading it…'; act(`d/${did}/more`, { text: mx.value }, 'Upon further review…'); };
  }

  // ---------- settings + how it works ----------
  function settingsView() {
    const gid = G.group.id, me = member(G.me.id), look = { color: me.color || '#14130F', icon: me.icon || '' };
    const app = location.origin;
    const th = store.get('tys-theme') || 'auto';
    shell('settings', `<h1 class="display">Settings</h1>
      <div class="card"><b>Appearance</b><div class="seg" style="margin-top:10px">${[['auto', 'Match phone'], ['light', 'Light'], ['dark', 'Dark']].map(([k, n]) => `<button class="chip" style="justify-content:center" data-th="${k}" aria-pressed="${th === k}">${n}</button>`).join('')}</div></div>
      <div class="card"><div style="display:flex;align-items:center;gap:12px">${avatar({ ...me, ...look, claimed: true }, true)}<div><b>Your look</b><div class="meta">Pick a color and an icon. Crowns and flames are earned.</div></div></div>
        <label class="lbl">Color</label><div class="chips">${COLORS.map(c => `<button class="sw" data-col="${c}" aria-label="Color ${c}" aria-pressed="${look.color === c}" style="background:${c}"></button>`).join('')}</div>
        <label class="lbl">Icon</label><div class="chips"><button class="chip" data-ic="" aria-pressed="${!look.icon}">Initials</button>${Object.keys(ICON).map(k => `<button class="chip" data-ic="${k}" aria-label="${k}" aria-pressed="${look.icon === k}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg></button>`).join('')}</div></div>
      <form id="rn" class="card"><label class="lbl" for="rnn" style="margin-top:0">Your name in ${esc(G.group.name)}</label><div class="pair" style="margin-top:0"><input id="rnn" type="text" maxlength="24" value="${esc(G.me.name)}"><button class="btn ink" style="width:auto">Save</button></div></form>
      <div class="card"><b>Save texts straight from your iPhone</b>
        <p class="meta">Make a Shortcut once. After that, copy a text from the group chat, run the shortcut, and Told Ya So opens with it ready to log.</p>
        <ol class="meta" style="padding-left:18px;margin:0 0 8px">
          <li>Open the <b>Shortcuts</b> app and tap <b>+</b>.</li>
          <li>Add the action <b>Get Clipboard</b>.</li>
          <li>Add <b>URL Encode</b> (it uses the clipboard automatically).</li>
          <li>Add <b>Text</b> and type <b>${esc(app)}/#/share?text=</b>, then tap the variable button and pick <b>URL Encoded Text</b> at the end.</li>
          <li>Add <b>Open URLs</b>.</li>
          <li>Name it <b>Save to Told Ya So</b>. Tap the share icon and choose <b>Add to Home Screen</b> if you want a button for it.</li>
        </ol>
        <p class="meta" style="margin:0">Tip: in Settings → Accessibility → Touch → Back Tap, you can set a double tap on the back of your phone to run it.</p></div>
      <div class="card"><b>Add Told Ya So to your home screen</b><p class="meta" style="margin-bottom:0">iPhone: tap Share, then Add to Home Screen. Android: tap ⋮, then Add to Home screen. It opens like an app.</p></div>
      ${G.me.admin ? `<div class="card"><b>Invite link</b><p class="meta">Making a new link turns off the old one. Use it if the link got shared somewhere it shouldn't have.</p><button class="btn line" id="ni">Make a new invite link</button></div>` : ''}
      <button class="btn line" id="lv" style="margin-top:8px">Sign out of this group on this phone</button>
      <p class="meta">Your name and record stay in the group. Open the invite link again to claim it back.</p>`, false);
    $app.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { store.set('tys-theme', b.dataset.th); applyTheme(b.dataset.th); settingsView(); });
    const save = async patch => { Object.assign(look, patch); try { await api('g/' + gid + '/look', { color: look.color, icon: look.icon || null }); G = await api('g/' + gid); settingsView(); } catch (x) { toast(x.message); } };
    $app.querySelectorAll('[data-col]').forEach(b => b.onclick = () => save({ color: b.dataset.col }));
    $app.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => save({ icon: b.dataset.ic }));
    rn.onsubmit = async e => { e.preventDefault(); try { await api('g/' + gid + '/me', { name: rnn.value }); G = null; toast('Saved.'); route(); } catch (x) { toast(x.message); } };
    if (window.ni) ni.onclick = async () => { if (!confirm('Make a new invite link? The old one stops working.')) return; try { await api('g/' + gid + '/invite', {}); G = null; toast('New link ready on the Members tab.'); route(); } catch (x) { toast(x.message); } };
    lv.onclick = async () => { if (!confirm('Sign out of this group on this phone?')) return; try { await api('g/' + gid + '/leave', {}); G = null; go('#/'); } catch (x) { toast(x.message); } };
  }

  function howView() {
    shell('how', `<h1 class="display">How it works</h1>
      <div class="card"><b>The line</b><p class="meta">Every take gets a real-world chance of hitting. If a prediction market asks the same question, its price is the line. If not, the Ref reads the latest headlines and sets the line himself, and he can't swing it more than 20 points on a quiet day. Lines are re-checked about once a day, and you can tap "Check the line now." The line, not your friends' votes, decides how crazy a pick is.</p>
      <b>Settling</b><p class="meta">Every take gets a settle date. If you don't set one, the Ref picks it (the day after the game, draft or election). After that date, the Ref checks the news and says whether it hit or missed. Anyone can accept or object. If nobody objects in 24 hours, it locks in. If someone objects, settle it by hand. Mistakes can be undone.</p>
      <b>The heat check chart</b><p class="meta">Each take's chart shows the line moving over time. The line only steps when news or a market moves it. Every friend shows up as a dot where they got on: orange if they rode, blue if they faded, placed at the line when they picked. Low orange dots are the brave calls.</p>
      <b>Takes</b><p class="meta">Log your own take, or one a friend said, in the group text or in person. Friends don't need to have joined. When they join, they claim their name and keep their record. Takes can't be edited once they're logged.</p>
      <b>Confirm or dispute</b><p class="meta">If you log a take for someone, they can confirm it or dispute it. A dispute goes to a group vote, and the majority decides. No answer in 48 hours and the take stands.</p>
      <b>Ride or fade</b><p class="meta">Ride if you think it hits, fade if you think it misses. Your pick is priced at the line when you make it. The person who said it rides at the first line. Switching sides costs 10 heat.</p>
      <b>Heat</b><p class="meta">When a take settles, everyone who picked a side is scored. Riding a 20% take and hitting earns +80. Riding an 80% take and hitting earns +20. Being wrong costs the opposite. Fading works the other way around.</p>
      <b>Confidence</b><p class="meta">Optional. Lean (60%), Like it (70%), Love it (80%), Lock (90%), Guarantee (99%). Higher confidence earns a bigger bonus if you're right and a bigger penalty if you're wrong.</p>
      <b>Crowns and badges</b><p class="meta">The top of Hot &amp; cold wears the crown. Three right in a row puts you On Fire. Also: Nostradamus (rode a 20% or less take and hit), Guarantee Busted, Ice Cold (5 misses in a row) and Bandwagon (always riding 80%+ takes).</p>
      <b>The Ref</b><p class="meta" style="margin-bottom:0">The Ref is an AI. He sets lines and calls debates: paste an argument and he picks a side with a reason. His calls are opinions, and the group gets the final word.</p></div>`, false);
  }

  function profileView(mid) {
    const m = member(mid);
    if (!m) { $app.innerHTML = '<p class="err">Not found.</p>'; return; }
    const ALL = [['Crown', 'Top of Hot & cold'], ['On Fire', '3 right in a row'], ['Nostradamus', 'Rode a 20% or less take and hit'], ['Guarantee Busted', 'Missed a Guarantee'], ['Ice Cold', '5 misses in a row'], ['Bandwagon', 'Always rides 80%+ takes']];
    const has = n => n === 'Crown' ? m.crown : (m.badges || []).includes(n);
    const vs = G.members.filter(o => o.id !== mid && !o.bot).map(o => {
      let w = 0, l = 0;
      for (const t of G.takes) {
        if (t.status !== 'hit' && t.status !== 'miss') continue;
        const a = t.sides.find(s => s.memberId === mid), b = t.sides.find(s => s.memberId === o.id);
        if (!a || !b || a.side === b.side) continue;
        ((a.side === 'ride') === (t.status === 'hit')) ? w++ : l++;
      }
      return { o, w, l };
    }).filter(x => x.w + x.l);
    const said = G.takes.filter(t => t.authorId === mid);
    shell('p', `<div style="display:flex;align-items:center;gap:14px;margin-top:6px">${avatar(m, true)}<div><h1 class="display" style="margin:0">${esc(m.name)}</h1><div class="meta">${m.heat ?? 0} heat · ${m.w || 0}–${m.l || 0}${m.claimed ? '' : ' · not joined yet'}</div></div></div>
      <h2>Achievements</h2><div class="chips">${ALL.map(([n, d]) => `<span class="chip ${has(n) ? 'on' : 'ghost'}" title="${esc(d)}">${esc(n)}</span>`).join('')}</div>
      <p class="meta">${ALL.map(([n, d]) => `<b>${esc(n)}</b>: ${esc(d)}`).join(' · ')}</p>
      ${vs.length ? `<h2>Rivalries</h2><ul class="list">${vs.map(x => `<li>${avatar(x.o)}<span class="grow">vs ${esc(x.o.name)}</span><b class="${x.w >= x.l ? 'hot' : 'cold'}">${x.w}–${x.l}</b></li>`).join('')}</ul>` : ''}
      <h2>Takes ${esc(m.name)} said · ${said.length}</h2>${said.map(takeCard).join('') || '<p class="empty">None yet.</p>'}`, false);
  }

  async function shareView() {
    const text = new URLSearchParams(location.hash.split('?')[1] || '').get('text') || '';
    const { groups } = await api('me');
    const pick = gid => { draft = { text: text.slice(0, 280), evidence: text.slice(0, 400), where: 'text' }; G = null; history.replaceState(null, '', '/#/g/' + gid + '/new'); route(); };
    if (groups.length === 1) return pick(groups[0].id);
    $app.innerHTML = `<header class="top">${brand()}</header><h2>Save this to which group?</h2><div class="quote">${esc(text) || '<span class="meta">Nothing was copied.</span>'}</div>
      ${groups.map(g => `<button class="btn ink" style="margin-top:10px" data-g="${esc(g.id)}">${esc(g.name)}</button>`).join('') || '<p class="empty">Join or start a group first.</p>'}`;
    $app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => pick(b.dataset.g));
  }

  // ---------- one take ----------
  function takeView(tid) {
    const t = G.takes.find(x => x.id === tid);
    if (!t) { $app.innerHTML = `<p class="err">Take not found.</p><a href="#/g/${G.group.id}">Back</a>`; return; }
    const gid = G.group.id, mine = t.sides.find(s => s.memberId === G.me.id);
    const isAuthor = t.authorId === G.me.id, open = t.status === 'open';
    const riders = t.sides.filter(s => s.side === 'ride'), faders = t.sides.filter(s => s.side === 'fade');
    const who = arr => arr.map(s => `${esc(name(s.memberId))}${s.memberId === t.authorId ? '' : ` <span class="meta">at ${s.oddsAt}%</span>`}`).join(', ') || '<span class="meta">nobody</span>';
    const settled = t.status === 'hit' || t.status === 'miss';
    let action = '';
    if (t.status === 'open' && ['hit', 'miss'].includes(t.proposed)) action = `<div class="ref"><img src="/ref-${t.proposed === 'hit' ? 'td' : 'inc'}.svg" alt=""><div><b>THE REF SAYS: ${t.proposed === 'hit' ? 'IT HIT' : 'IT MISSED'}</b>${esc(t.proposedNote || '')}<br><span style="color:#C9C1AE;font-size:13px">Locks in ${new Date(t.proposedAt + 864e5).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })} unless someone objects.</span></div></div>
      <div class="pair"><button class="btn ink" data-pr="accept">That's right</button><button class="btn line" data-pr="object">Object</button></div>`;
    else if (t.status === 'deleted') action = '';
    else if (isAuthor && t.verify === 'pending') action = `<div class="ref"><img src="/ref-whistle.svg" alt=""><div><b>${esc(name(t.loggedBy).toUpperCase())} LOGGED THIS FOR YOU</b>Is that what you said?</div></div>
      <div class="pair"><button class="btn" data-v="confirm">Yep, I said it</button><button class="btn blue" data-v="dispute">Dispute it</button></div>`;
    else if (t.verify === 'disputed') action = `<div class="ref"><img src="/ref-flag.svg" alt=""><div><b>UNDER REVIEW</b>${esc(name(t.authorId))} disputes this.${t.disputeNote ? `<div class="quote right" style="color:var(--ink);margin-left:0">“${esc(t.disputeNote)}”</div>` : ''} The group decides: majority wins. Stands ${t.votes.stands} · Strike ${t.votes.strike}</div></div>
      ${isAuthor ? '' : `<div class="pair"><button class="btn ${t.votes.mine === 'stands' ? 'ink' : 'line'}" data-vote="stands">The take stands</button><button class="btn ${t.votes.mine === 'strike' ? 'ink' : 'line'}" data-vote="strike">Strike it</button></div>`}`;
    $app.innerHTML = `<header class="top"><a class="iconbtn" href="#/g/${gid}" aria-label="Back">‹ Back</a><span class="meta">${esc(G.group.name)}</span><button class="iconbtn" id="sh">Share</button></header>
      <div class="meta"><b style="color:var(--ink)">${esc(name(t.authorId))}</b> said it ${day(t.createdAt)}${t.where !== 'app' ? ' · ' + esc(WHERE[t.where] || '') : ''}${t.authorId !== t.loggedBy ? ' · logged by ' + esc(name(t.loggedBy)) : ''}</div>
      <h1 class="display" style="font-size:30px;line-height:1.1">${esc(t.text)}</h1>
      <div class="tags">${t.confidence ? `<span class="tag or">${esc(confName(t.confidence))} · ${t.confidence}%</span>` : ''}${t.deadline ? `<span class="tag">settles ${esc(fmtDay(t.deadline))}${t.deadlineAuto ? ' · set by the Ref' : ''}</span>` : ''}
        ${t.verify === 'confirmed' ? '<span class="tag ok">confirmed</span>' : t.verify === 'self' ? '<span class="tag ok">on the record</span>' : ''}<span class="tag">receipt locked · never edited</span></div>
      ${t.evidence ? `<div class="quote"><b class="meta">Receipt</b><br>“${esc(t.evidence)}”</div>` : ''}
      ${t.status === 'deleted' ? `<div class="ref"><img src="/ref-flag.svg" alt=""><div><b>DELETED</b>Deleted by ${esc(name(t.deletedBy))} on ${day(t.deletedAt)}. It doesn't count for anyone.</div></div>
        <div class="pair">${t.deletedBy === G.me.id || G.me.admin ? '<button class="btn line" id="rs">Bring it back</button>' : ''}${G.me.admin ? '<button class="btn red" id="pg">Remove for good</button>' : ''}</div>`
        : settled ? `<div class="ref"><img src="/ref-${t.status === 'hit' ? 'td' : 'inc'}.svg" alt=""><div><b>${t.status === 'hit' ? 'TOLD YA SO.' : 'INCOMPLETE.'}</b>${t.status === 'hit' ? 'It hit.' : 'It missed.'} Settled ${day(t.settledAt)} by ${esc(name(t.settledBy))}.</div></div>`
        : t.status === 'struck' ? `<div class="ref"><img src="/ref-flag.svg" alt=""><div><b>STRUCK</b>The group voted this off the record.</div></div>`
        : lineBlock(t)}
      ${settled ? chart(t) : ''}
      <p style="font-size:14px;margin:8px 0"><b class="hot">Riding:</b> ${who(riders)}<br><b class="cold">Fading:</b> ${who(faders)}</p>
      ${action}
      ${open && !isAuthor && t.verify !== 'disputed' ? `<div class="pair"><button class="btn ${mine?.side === 'ride' ? '' : 'line'}" data-s="ride">${mine?.side === 'ride' ? 'Riding ✓' : 'Ride with it'}</button><button class="btn ${mine?.side === 'fade' ? 'blue' : 'line'}" data-s="fade">${mine?.side === 'fade' ? 'Fading ✓' : 'Fade it'}</button></div>
        ${mine ? '<p class="meta">Switching sides costs 10 heat.</p>' : ''}` : ''}
      ${open && t.verify !== 'disputed' ? `<h2>Settle it</h2><div class="pair"><button class="btn ink" data-r="hit">It hit</button><button class="btn line" data-r="miss">It missed</button></div>` : ''}
      ${settled && (G.me.admin || (t.settledBy === G.me.id && Date.now() - t.settledAt < 864e5)) ? `<button class="btn line" style="margin-top:14px" data-r="undo">Undo: settled by mistake</button>` : ''}
      ${t.status !== 'deleted' && ([t.authorId, t.loggedBy].includes(G.me.id) || G.me.admin) ? `<button class="btn line" style="margin-top:14px;border-color:var(--red);color:var(--red)" id="del">Delete this take</button><p class="meta">The group will see who deleted it and when. It won't count for anyone.</p>` : ''}
      ${settled ? `<a class="btn" style="margin-top:16px" href="/r/${t.id}" target="_blank" rel="noopener">Open the receipt card</a>` : ''}`;
    const act = async (path, data, msg) => { try { await api(path, data); G = await api('g/' + gid); if (msg) toast(msg); takeView(tid); } catch (x) { toast(x.message); } };
    $app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => act(`t/${tid}/side`, { side: b.dataset.s }, b.dataset.s === 'ride' ? 'Riding.' : 'Fading.'));
    $app.querySelectorAll('[data-vote]').forEach(b => b.onclick = () => act(`t/${tid}/vote`, { vote: b.dataset.vote }, 'Vote in.'));
    $app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
      if (b.dataset.v === 'confirm') return act(`t/${tid}/verify`, { action: 'confirm' }, 'Locked in.');
      const note = prompt('What did you actually say? The group will see this.');
      if (note !== null) act(`t/${tid}/verify`, { action: 'dispute', note }, 'Sent to the group for review.');
    });
    $app.querySelectorAll('[data-pr]').forEach(b => b.onclick = () => act(`t/${tid}/proposal`, { action: b.dataset.pr }, b.dataset.pr === 'accept' ? 'Settled.' : 'Objection noted. Settle it by hand.'));
    if (window.del) del.onclick = () => { if (confirm('Delete this take? The group will see that you deleted it, and it won\'t count for anyone.')) act(`t/${tid}/delete`, {}, 'Deleted.'); };
    if (window.rs) rs.onclick = () => act(`t/${tid}/restore`, {}, 'Brought back.');
    if (window.pg) pg.onclick = async () => { if (!confirm('Remove this take for good? It disappears completely and can\'t be brought back.')) return; try { await api(`t/${tid}/purge`, {}); G = await api('g/' + gid); toast('Removed for good.'); go('#/g/' + gid); } catch (x) { toast(x.message); } };
    $app.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      const r = b.dataset.r;
      if (r === 'undo' && !confirm('Undo the result? The take goes back to open and nobody is scored until it is settled again.')) return;
      if (r !== 'reopen' && r !== 'undo' && !confirm(r === 'hit' ? 'Mark this take as HIT? Everyone gets scored.' : 'Mark this take as MISSED? Everyone gets scored.')) return;
      act(`t/${tid}/settle`, { result: r }, r === 'hit' ? 'Told ya so.' : r === 'miss' ? 'Incomplete.' : 'Undone. Back to open.');
    });
    if (t.line == null && t.status === 'open') setLineNow(t, gid);
    else if (window.rl) rl.onclick = () => { rl.disabled = true; rl.textContent = 'Checking the news and markets…'; act(`t/${tid}/line`, {}, 'Line updated.'); };
    sh.onclick = async () => {
      const url = settled ? `${location.origin}/r/${t.id}` : location.href;
      const text = `${name(t.authorId)}: "${t.text}"`;
      if (navigator.share) { try { await navigator.share({ title: 'Told Ya So', text, url }); } catch {} }
      else { try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch { prompt('Copy this link:', url); } }
    };
  }

  route();
})();
