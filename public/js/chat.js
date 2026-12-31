'use strict';
/* The two messengers: Texts and Instagram. Loaded after extra.js, which has the sending, attaching and connecting.
   Both draw the same way: a list of chats, the open chat, and (Instagram) a side panel about the person. Instagram has a second tab, the pipeline board.
   The Instagram one is laid out like the messenger people know, in plain black or white following the look in use. It uses no Instagram logo.
   What Instagram does not let any outside app do: unsend a message, or show whether yours was seen. Deleting is therefore only here, and says so. */
const CH = { q: '', f: 'all', at: 0, stick: true, key: '', focus: false, next: null, more: false, keep: false };
const chIg = () => V.route === 'instagram', chKeyNow = () => (chIg() ? V.f.ig : V.f.tx) || '', chDark = () => { const m = /(\d+)\D+(\d+)\D+(\d+)/.exec(getComputedStyle(document.body).color || ''); return !!m && Number(m[1]) * 0.3 + Number(m[2]) * 0.59 + Number(m[3]) * 0.11 > 128; };   // light words mean a dark look
const CH_DOTS = { new: '#0a7cff', talk: '#1f9d63', follow: '#d98a00', qual: '#8b5cf6', moved: '#0d9aa8', no: '#8a8f98' }, CH_MORE = ['#e0447c', '#c2560c', '#5b6ee1', '#4d8a1f', '#a3472f', '#7a5a9e'];
const igDot = id => CH_DOTS[id] || CH_MORE[Math.max(0, igCols().filter(c => c.own).findIndex(c => c.id === id)) % CH_MORE.length], igColOf = id => igCols().find(c => c.id === id) || igCols()[0];
const chShort = ts => { const m = Math.max(0, (Date.now() - Date.parse(ts)) / 6e4); return m < 1 ? 'now' : m < 60 ? Math.floor(m) + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : m < 10080 ? Math.floor(m / 1440) + 'd' : m < 525600 ? Math.floor(m / 10080) + 'w' : Math.floor(m / 525600) + 'y'; };
const chPic = (g, size) => { const h = [...String(g.name || g.k)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 360; return g.pic ? `<img class="ch-av" src="${esc(g.pic)}" alt="" width="${size}" height="${size}" loading="lazy" style="width:${size}px;height:${size}px">` : `<span class="ch-av" aria-hidden="true" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px;background:hsl(${h} 45% 42%)">${esc(initials(String(g.name || '').replace(/^@/, '')).replace(/[^\p{L}\p{N}?]/gu, '') || '#')}</span>`; };
const CI = { back: '<path d="M15 5l-7 7 7 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.4"/>', dots: '<circle cx="5.500" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.500" cy="12" r="1"/>', smile: '<circle cx="12" cy="12" r="9"/><path d="M8.500 14.200c.8 1.300 2 2 3.500 2s2.700-.7 3.500-2M9 9.700v.3M15 9.700v.3"/>', reply: '<path d="M10 6L4.500 11.500 10 17M4.500 11.500H14c3.500 0 5.500 2 5.500 5.500"/>', pic: '<rect x="3.500" y="4.500" width="17" height="15" rx="3.500"/><circle cx="8.800" cy="9.700" r="1.500"/><path d="M4 17l4.800-4.600 3.700 3.400 2.500-2.300 5 4.500"/>', mic: '<rect x="9" y="3.500" width="6" height="11" rx="3"/><path d="M5.500 11.500c0 3.500 2.700 6 6.500 6s6.500-2.500 6.500-6M12 17.500v3"/>', heart: '<path d="M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 7.500 2.600C19.500 15.400 12 20 12 20z"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>' };
const ci = (k, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CI[k]}</svg>`;
const chBtn = (act, icon, label, data = '') => `<button type="button" class="ch-ic" data-act="${act}" aria-label="${label}" title="${label}" ${data}>${ci(icon)}</button>`;

/* ---------- what there is to show ---------- */
function chAll(ig) {
  const m = new Map(); L('texts').forEach(t => { if ((t.ch === 'ig') !== ig || (ig && !t.igSub)) return; const k = txKey(t); (m.get(k) || m.set(k, []).get(k)).push(t); });
  return [...m].map(([k, l]) => {
    igSort(l); const last = l[l.length - 1], p = proj((l.slice().reverse().find(t => t.projectId) || {}).projectId), c = p ? contactOf(p) : null, w = ig ? igPerson(last.igSub) || {} : (c && c.igSub && igPerson(c.igSub)) || {}, num = last.dir === 'in' ? last.from : last.to;
    const user = ig ? w.user || last.igUser || '' : '', g = { k, l, last, p, c, w, user, unread: l.filter(t => t.dir === 'in' && !t.read).length, pic: w.pic || '' };
    g.name = p ? coupleName(c) : ig ? w.name || last.igName || (user ? '@' + user : 'Someone on Instagram') : teamNum(num) || num || 'Unknown number'; if (ig) { g.sub = last.igSub; g.st = igState(g.sub); } return g;
  }).sort((a, b) => (b.w.pin && ig ? 1 : 0) - (a.w.pin && ig ? 1 : 0) || b.last.ts.localeCompare(a.last.ts));
}
const chSaid = t => (t.status === 'draft' ? 'Waiting for your OK: ' + String(t.body || '') : chSaid0(t)), chSaid0 = t => { const b = String(t.body || '').replace(/\s+/g, ' ').trim(), ty = String(((t.medias || [])[0] || t.media || {}).type || ''), h = !ty ? '' : /^image/.test(ty) ? 'a photo' : /^audio/.test(ty) ? 'a voice message' : 'a video', me = t.dir === 'out'; return b ? (me ? 'You: ' : '') + b.slice(0, 90) : h ? (me ? 'You sent ' : 'Sent ') + h : t.kind === 'mention' ? 'Mentioned you in their story' : t.kind === 'share' ? (me ? 'You sent a post' : 'Sent a post') : t.kind === 'story' ? 'Replied to a story' : 'Message'; };
function chPick(rows, ig) {
  const q = CH.q.trim().toLowerCase().replace(/^@/, ''); return rows.filter(g => (!ig || CH.f === 'all' || (CH.f === 'unread' ? g.unread || g.k === chKeyNow() && CH.held === g.k : g.st.stage === CH.f)) && (ig || CH.f !== 'unread' || g.unread) && (!q || [g.name, g.user, g.last.from, g.last.to].join(' ').toLowerCase().includes(q) || g.l.some(t => String(t.body || '').toLowerCase().includes(q))));
}
function chRows(rows, ig) {
  const l = chPick(rows, ig), at = chKeyNow();
  return l.slice(0, 300).map(g => `<div class="ch-row${g.k === at ? ' on' : ''}${g.unread ? ' new' : ''}" role="listitem"><button type="button" class="ch-open" data-act="ch.open" data-k="${esc(g.k)}">${chPic(g, 52)}<span class="ch-rt"><b>${esc(g.name)}</b><span class="ch-sn"><span>${esc(chSaid(g.last))}</span><i>· ${chShort(g.last.ts)}</i></span>${ig && !['new', 'talk'].includes(g.st.stage) ? `<span class="ch-mk"><i style="background:${igDot(g.st.stage)}"></i>${esc(igColOf(g.st.stage).name)}${g.st.follow ? ' · ' + esc(fmtD(g.st.follow)) : ''}</span>` : ''}</span></button>${ig && g.w.pin ? `<span class="ch-pin" title="Pinned">${ci('pin', 15)}</span>` : ''}${g.unread ? `<i class="ch-dot" aria-label="${g.unread} new"></i>` : ''}<button type="button" class="ch-ic ch-rm" data-act="ch.menu" data-k="${esc(g.k)}" aria-label="Options for ${esc(g.name)}" title="Options">${ci('dots', 20)}</button></div>`).join('')
    || `<p class="ch-none">${CH.q ? 'Nothing found.' : CH.f === 'unread' ? 'You are all caught up.' : CH.f !== 'all' ? 'No chats marked like this.' : 'No chats yet.'}</p>`;
}

/* ---------- one message ---------- */
const chE = e => String(e || '').replace(/\u2764(?!\ufe0f)/g, '\u2764\ufe0f');   // Instagram sends the heart without the mark that makes it red
const chLink = s => esc(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
const chBig = s => /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s)+$/u.test(s) && /\p{Extended_Pictographic}/u.test(s) && [...s.replace(/[\s\u200d\ufe0f]/g, '')].length <= 4;
const chDay = ts => { const d = new Date(ts), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), n = new Date(), days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return days === 0 ? 'Today ' + t : days === 1 ? 'Yesterday ' + t : days < 7 ? d.toLocaleDateString([], { weekday: 'long' }) + ' ' + t : fmtD(ymd(d)) + ', ' + t; };
function chMsg(t, a, z, g, ig, l) {
  const near = (x, y) => x && y && x.dir === y.dir && Math.abs(Date.parse(x.ts) - Date.parse(y.ts)) < 3e5, top = !near(a, t), end = !near(t, z), gap = !a || Date.parse(t.ts) - Date.parse(a.ts) > 36e5, out = t.dir === 'out', body = String(t.body || ''), re = t.re || t.reMid ? l.find(x => x.id === t.re || (t.reMid && x.mid === t.reMid)) : null;
  const about = t.kind === 'story' ? (out ? 'You replied to their story' : 'Replied to your story') : t.kind === 'mention' ? (out ? 'You mentioned them in your story' : 'Mentioned you in their story') : t.kind === 'share' ? (out ? 'You sent a post' : 'Sent a post') : '';
  const live = ig && !!ME.config.igdm && !!t.mid, sent = t.status !== 'sending' && t.status !== 'draft', say = [t.status === 'sending' ? 'Sending' : '', t.status === 'draft' ? 'Not sent yet' : '', t.ai ? 'Your AI assistant' : t.auto && out ? 'Automatic' : '', t.wa ? 'WhatsApp' : ''].filter(Boolean).join(' · ');
  return `${gap ? `<div class="ch-time">${esc(chDay(t.ts))}</div>` : ''}<div class="ch-m ${out ? 'out' : 'in'}${top ? ' top' : ''}${end ? ' end' : ''}${CH.tap === t.id ? ' tap' : ''}" data-id="${esc(t.id)}">
    ${!out ? (end ? chPic(g, 28) : '<span class="ch-av0"></span>') : ''}<div class="ch-mc" title="${esc(fmtDT(t.ts))}">
    ${about ? `<div class="ch-about">${about}${t.link ? ` · <a href="${esc(t.link)}" target="_blank" rel="noopener">Open</a>` : ''}</div>` : ''}${re ? `<div class="ch-re"><span>${re.dir === 'out' ? 'You' : esc(first(g.name))}</span>${esc(chSaid(re).replace(/^You: /, '').slice(0, 120))}</div>` : ''}
    ${txMedia(t)}${body ? `<div class="ch-b${chBig(body) ? ' big' : ''}${t.auto || t.ai ? ' auto' : ''}${!ig && (t.via === 'sb') ? ' im' : ''}">${chLink(chE(body))}</div>` : ''}
    ${(t.rx || []).length ? `<div class="ch-rx">${live ? `<button type="button" data-act="ch.react" data-id="${esc(t.id)}" aria-label="Change the reaction">` : '<span>'}${t.rx.map(r => esc(chE(r.e))).join('')}${live ? '</button>' : '</span>'}</div>` : ''}
    ${say ? `<small>${say}</small>` : ''}${t.status === 'failed' ? `<div class="ch-bad"><b>Not sent.</b> ${esc(t.error || '')} <button type="button" data-act="ch.retry" data-id="${esc(t.id)}">Try again</button>${ig && g.user ? ` <a href="https://ig.me/m/${encodeURIComponent(g.user)}" target="_blank" rel="noopener">Open in Instagram</a>` : ''}</div>` : ''}
    ${t.status === 'draft' ? `<div class="row tx-acts"><button type="button" class="btn sm primary" data-act="tx.ok" data-id="${t.id}">Send</button><button type="button" class="btn sm" data-act="tx.edit" data-id="${t.id}">Edit</button><button type="button" class="btn sm ghost" data-act="tx.drop" data-id="${t.id}">Discard</button></div>` : ''}${t.hand && !out && !t.handOk ? `<div class="tx-hand"><b>For you:</b> ${esc(t.hand)} <button type="button" class="linkbtn" data-act="tx.handOk" data-id="${t.id}">Done</button></div>` : ''}</div>
    ${sent ? `<div class="ch-do">${live ? chBtn('ch.react', 'smile', 'React', `data-id="${esc(t.id)}"`) + chBtn('ch.re', 'reply', 'Reply to this', `data-id="${esc(t.id)}"`) : ''}${chBtn('ch.mmenu', 'dots', 'More', `data-id="${esc(t.id)}"`)}</div>` : ''}</div>`;
}
const chThread = (g, ig) => g.l.map((t, i) => chMsg(t, g.l[i - 1], g.l[i + 1], g, ig, g.l)).join('');

/* ---------- writing ---------- */
const chLast = g => (g.l.filter(t => t.dir === 'in').slice(-1)[0] || {}).ts, chAge = g => { const x = chLast(g); return x ? Date.now() - Date.parse(x) : 0; };
function chWrite(g, ig) {
  const k = g.k, draft = (V.chD || {})[k] || '', re = CH.re && g.l.find(t => t.id === CH.re), box = (form, id, ph, tools, end) => `${re ? `<div class="ch-rebar"><div><b>Replying to ${re.dir === 'out' ? 'yourself' : esc(first(g.name))}</b><span>${esc(chSaid(re).replace(/^You: /, '').slice(0, 100))}</span></div>${chBtn('ch.reOff', 'x', 'Stop replying to this')}</div>` : ''}<form data-form="${form}" class="ch-w" data-k="${esc(k)}">${id}${chBtn('ch.emoji', 'smile', 'Emoji')}<textarea name="body" id="ch-in" rows="1" maxlength="${ig ? 1000 : 1200}" placeholder="${ph}" aria-label="${ph}">${esc(draft)}</textarea><span class="ch-tools">${tools}</span><button class="ch-send">Send</button>${end || ''}</form>`;
  const rec = i => (txCanRec() ? chBtn('tx.rec', 'mic', 'Record a voice or video message', `data-id="${esc(i)}"`) : ''), att = i => chBtn('tx.attach', 'pic', 'Send a photo, video or audio file', `data-id="${esc(i)}"`);
  if (ig) {
    const age = chAge(g), app = g.user ? ` <a class="ch-app" href="https://ig.me/m/${encodeURIComponent(g.user)}" target="_blank" rel="noopener" id="ig-app">Open in Instagram</a>` : ''; if (!igOn()) return '<p class="ch-note">Instagram is not connected, so you can read this but not reply. Connect it under Integrations.</p>';
    if (age > (ME.config.igdm ? 6048e5 : 864e5)) return `<p class="ch-note">Their last message is more than ${ME.config.igdm ? 'a week' : 'a day'} old, so Instagram only takes a reply in its own app.${app}</p>`;
    return (age > 864e5 ? `<p class="ch-note slim">Their last message is over a day old. Instagram may not take a reply from here.${app}</p>` : '') + txChip({ id: k }) + box('ch.dm', `<input type="hidden" name="sub" value="${esc(g.sub)}">`, 'Message...', rec(k) + att(k) + (ME.config.igdm ? chBtn('ch.heart', 'heart', 'Send a heart', `data-sub="${esc(g.sub)}"`) : ''));
  }
  if (!g.p) { const num = g.last.dir === 'in' ? g.last.from : g.last.to, pk = phoneKey(num), t = pk.length === 10 && (S.settings.team || []).find(x => phoneKey(x.phone) === pk); return t ? box('tm.reply', `<input type="hidden" name="tm" value="${t.id}">`, 'Message', '') : `<p class="ch-note">Add this person as a lead to reply from here. <button type="button" class="linkbtn" data-act="ch.lead" data-k="${esc(k)}">Add as a lead</button></p>`; }
  if (g.c && g.c.noText) return '<p class="ch-note">They replied STOP. Texts to them are off until they text START.</p>';
  if (!howList().length) return textOff() || '<p class="ch-note">Connect texting under Integrations to reply.</p>';
  return txChip(g.p) + box('text.send', `<input type="hidden" name="id" value="${g.p.id}">`, 'Message', (howList().length > 1 ? `<select name="how" class="ch-how" aria-label="Send by">${opts(howList(), howNow(g.p))}</select>` : '') + rec(g.p.id) + att(g.p.id));
}

/* ---------- the person ---------- */
function chInfo(g) {
  const w = g.w, bits = [w.fol ? `${Number(w.fol).toLocaleString()} ${w.fol === 1 ? 'follower' : 'followers'}` : '', w.fme ? 'Follows you' : ''].filter(Boolean).join(' · ');
  return `<aside class="ch-info" aria-label="About ${esc(g.name)}"><div class="ch-ih"><b>Details</b>${chBtn('ch.info', 'x', 'Close details')}</div><div class="ch-who">${chPic(g, 84)}<b>${esc(g.name)}</b>${g.user ? `<a href="https://www.instagram.com/${encodeURIComponent(g.user)}/" target="_blank" rel="noopener">@${esc(g.user)}</a>` : ''}${bits ? `<span>${bits}</span>` : ''}</div>
    <div class="ch-is"><span>Mark as</span><div class="ch-marks">${igCols().filter(c => !c.off || c.id === g.st.stage).map(c => `<button type="button" class="${c.id === g.st.stage ? 'on' : ''}" aria-pressed="${c.id === g.st.stage}" data-act="ch.mark" data-sub="${esc(g.sub)}" data-v="${esc(c.id)}"><i style="background:${igDot(c.id)}"></i>${esc(c.name)}</button>`).join('')}<button type="button" class="add" data-act="ig.col" data-id="">+ New</button></div></div>
    <div class="ch-is"><label><span>Follow up on</span><input type="date" id="ig-follow" data-chg="ig.follow" data-sub="${esc(g.sub)}" value="${esc(g.st.follow)}"></label></div>
    <div class="ch-is"><span>${g.p ? 'Client' : 'Not in your pipeline yet'}</span>${g.p ? `<button type="button" class="ch-pill" data-act="go" data-to="project-${g.p.id}">Open ${esc(coupleName(g.c))}</button>` : `<button type="button" class="ch-pill pri" data-act="dm.lead" data-sub="${esc(g.sub)}">Move to pipeline</button><button type="button" class="ch-pill" data-act="dm.link" data-sub="${esc(g.sub)}">Link to a client</button>`}</div>
    ${igAiCfg().on || igAiCfg().app ? `<div class="ch-is"><label class="check"><input type="checkbox" data-chg="igai.one" data-sub="${esc(g.sub)}" id="igai-one" ${w.noAi ? '' : 'checked'}><span>Your AI may answer this person</span></label></div>` : ''}
    <div class="ch-is"><button type="button" class="ch-del" data-act="ch.del" data-k="${esc(g.k)}">Delete chat</button></div></aside>`;
}

/* ---------- the screens ---------- */
function chScreen(ig) {
  const rows = chAll(ig), key = chKeyNow(), g = rows.find(x => x.k === key) || null, un = rows.filter(x => x.unread).length, chip = (v, l, n) => `<button type="button" class="${CH.f === v ? 'on' : ''}" aria-pressed="${CH.f === v}" data-act="ch.f" data-v="${esc(v)}">${l}${n ? `<i>${n}</i>` : ''}</button>`, by = {}; if (ig) rows.forEach(x => { by[x.st.stage] = (by[x.st.stage] || 0) + 1; }); if (!ig && CH.f !== 'unread') CH.f = 'all';
  if (g && document.visibilityState === 'visible' && g.unread) { g.l.forEach(t => { if (t.dir === 'in') t.read = true; }); g.unread = 0; CH.held = g.k; save(); }   // read once the chat is opened, not just because it is first
  const col = g && ig ? igColOf(g.st.stage) : null;
  return `<div class="ch ${ig ? 'ch-ig' : 'ch-tx'}${chDark() ? ' dark' : ''}${g && V.chOpen ? ' open' : ''}${g && ig && V.chInfo ? ' info' : ''}" id="ch" data-nowords>
    <div class="ch-list"><div class="ch-lh"><label class="ch-q"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/></svg><input type="search" id="ch-q" placeholder="Search" aria-label="Search chats" value="${esc(CH.q)}" autocomplete="off"></label><div class="ch-fs" role="group" aria-label="Show">${chip('all', 'All')}${chip('unread', 'Unread', un)}${ig ? igCols().filter(c => by[c.id] || CH.f === c.id).map(c => chip(c.id, esc(c.name), by[c.id])).join('') : ''}</div></div>
      <div class="ch-rows" id="ch-rows" role="list">${chRows(rows, ig)}</div>${ig && ME.config.igdm && CH.next ? `<button type="button" class="ch-older" data-act="ch.more">${CH.more ? 'Getting older chats…' : 'Show older chats'}</button>` : ''}</div>
    <div class="ch-main">${!g ? `<div class="ch-empty">${ci(ig ? 'heart' : 'smile', 54)}<b>${ig ? 'Your messages' : 'Your texts'}</b><span>${rows.length ? 'Pick a chat to read it and reply.' : ig ? 'When someone writes to you, their chat shows here.' : 'Open a client and choose the Texts tab to send the first one.'}</span></div>`
      : `<div class="ch-h">${chBtn('ch.back', 'back', 'Back to all chats')}<button type="button" class="ch-hw" ${ig ? 'data-act="ch.info"' : g.p ? `data-act="go" data-to="project-${g.p.id}"` : 'disabled'}>${chPic(g, 40)}<span><b>${esc(g.name)}</b><small>${ig ? (g.user ? '@' + esc(g.user) : 'Instagram') : esc(g.c ? g.c.phone || '' : 'Not a client yet')}</small></span></button>
        ${ig ? `<button type="button" class="ch-mark" data-act="ch.menu" data-k="${esc(g.k)}" data-only="mark" id="ch-mark" title="Mark this person"><i style="background:${igDot(col.id)}"></i><span>${esc(col.name)}</span></button>${chBtn('ch.info', 'info', 'Details', `aria-pressed="${!!V.chInfo}"`)}` : g.p ? `<button type="button" class="ch-mark" data-act="go" data-to="project-${g.p.id}"><span>Open client</span></button>` : ''}${chBtn('ch.menu', 'dots', 'Options', `data-k="${esc(g.k)}"`)}</div>
      <div class="ch-t" id="ch-t">${chThread(g, ig)}</div><div class="ch-c">${chWrite(g, ig)}</div>`}</div>${g && ig && V.chInfo ? chInfo(g) : ''}</div>`;
}
VIEWS.texts = () => {
  if (!L('texts').some(t => t.ch !== 'ig') && !(ME.config.twilio || ME.config.sendblue)) return `<div class="page-head"><div><h1>Texts</h1><p>Text your clients from Elevate, from your own number.</p></div></div><div class="card ig-off"><h2>Connect texting to use this</h2><p>Texts go through a texting service you sign up for yourself: Twilio for ordinary texts, or Sendblue for blue-bubble iMessage. Each gives you a phone number and charges a small amount per text. Once one is connected, every conversation shows here and on each client's page.</p>${ME.user.role === 'owner' ? '<a class="btn primary" href="#connections">Connect texting</a>' : '<p class="small muted">Ask the account owner to connect it under Integrations.</p>'}</div>`;
  return `<div class="ch-top"><h1>Texts</h1><span class="grow"></span>${txaiBtn()}</div>${chScreen(false)}`;
};
const igBoardView = VIEWS.instagram;
VIEWS.instagram = () => {
  const subs = igSubs(); if (!igOn() && !subs.length) return igBoardView(); const board = V.igTab === 'board', n = chAll(true).filter(g => g.unread).length, tab = (v, l, x) => `<button type="button" role="tab" aria-selected="${board === (v === 'board')}" class="${board === (v === 'board') ? 'on' : ''}" data-act="ig.tab" data-v="${v}">${l}${x ? `<span class="count">${x}</span>` : ''}</button>`;
  return `<div class="ch-top"><h1>Instagram</h1><div class="seg ch-seg" role="tablist" aria-label="Instagram">${tab('dms', 'DMs', n)}${tab('board', 'Pipeline')}</div><span class="grow"></span>${dmNote()}${igaiBtn()}</div>${board ? igBoardView(true) : chScreen(true)}`;
};
ACT['ig.tab'] = d => { V.igTab = d.v; chPopOff(); render(); };
ACT['ig.open'] = d => { V.igTab = 'dms'; CH.f = 'all'; CH.q = ''; ACT['ch.open']({ k: 'ig:' + d.sub }); };

/* ---------- after the page is drawn: height, scrolling, the cursor ---------- */
function chFit() { const el = document.getElementById('ch'); if (!el) return; if (window.innerWidth <= 820) { el.style.height = ''; return; } const top = el.getBoundingClientRect().top + (document.querySelector('.content') || { scrollTop: 0 }).scrollTop; el.style.height = Math.max(420, window.innerHeight - top - 22) + 'px'; }
function chGrow() { const t = document.getElementById('ch-in'); if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(120, t.scrollHeight) + 'px'; }
function chatAfter() {
  const el = document.getElementById('ch'); document.body.classList.toggle('ch-on', !!el); document.body.classList.toggle('ch-full', !!el && el.classList.contains('open')); if (!el) { CH.key = ''; return; } chFit(); chGrow();
  const t = document.getElementById('ch-t'), r = document.getElementById('ch-rows'), k = chKeyNow(); if (r) { r.scrollTop = CH.at; r.addEventListener('scroll', () => { CH.at = r.scrollTop; }, { passive: true }); }
  if (t) { if (CH.key !== k || CH.stick) t.scrollTop = t.scrollHeight; else t.scrollTop = CH.top || 0; CH.key = k; const bot = () => { if (CH.stick) t.scrollTop = t.scrollHeight; }; t.querySelectorAll('img').forEach(i => { if (!i.complete) i.addEventListener('load', bot, { once: true }); }); t.addEventListener('scroll', () => { CH.top = t.scrollTop; CH.stick = t.scrollHeight - t.scrollTop - t.clientHeight < 60; }, { passive: true }); }
  if (CH.focus) { CH.focus = false; const i = document.getElementById('ch-in'); if (i) { i.focus({ preventScroll: true }); i.setSelectionRange(i.value.length, i.value.length); } }
}
// Something new came in while a reply is being typed: the list and the chat are redrawn around the cursor.
function chRedraw() {
  const ig = chIg(), t = document.getElementById('ch-t'), r = document.getElementById('ch-rows'); if (!r) return; const rows = chAll(ig), g = rows.find(x => x.k === chKeyNow()); if (g && g.unread && document.visibilityState === 'visible') { g.l.forEach(x => { if (x.dir === 'in') x.read = true; }); g.unread = 0; save(); }
  r.innerHTML = chRows(rows, ig); r.scrollTop = CH.at; if (t && g) { const h = chThread(g, ig); if (t._h !== h) { t._h = h; t.innerHTML = h; } if (CH.stick) t.scrollTop = t.scrollHeight; }
}
window.addEventListener('resize', chFit);

/* ---------- pressing things ---------- */
const chFind = k => chAll(String(k).startsWith('ig:')).find(g => g.k === k), chT = id => L('texts').find(t => t.id === id);
ACT['ch.open'] = d => {
  chPopOff(); const ig = String(d.k).startsWith('ig:'), g = chFind(d.k), was = g && g.unread; V.f[ig ? 'ig' : 'tx'] = d.k; V.chOpen = true; CH.stick = true; CH.re = ''; CH.tap = ''; CH.held = ''; if (window.innerWidth <= 820) V.chInfo = false; CH.focus = window.innerWidth > 820; const to = ig ? 'instagram' : 'texts'; if (V.route !== to) go(to); else render();
  if (ig && was && ME.config.igdm && chAge(g) < 864e5) api('POST', '/api/dm/act', { do: 'seen', sub: g.sub }).catch(() => { });   // the same as opening it in Instagram
};
ACT['tx.open'] = d => ACT['ch.open'](d);
ACT['ch.back'] = () => { V.chOpen = false; if (chIg()) V.chInfo = false; render(); };
ACT['ch.f'] = d => { CH.f = d.v; CH.at = 0; CH.held = ''; render(); };
ACT['ch.info'] = () => { V.chInfo = !V.chInfo; render(); };
ACT['ch.mark'] = d => { chPopOff(); const st = igState(d.sub); if (setIgStage(d.sub, d.v, d.v === 'follow' ? st.follow : '')) commit(); };
ACT['ch.re'] = d => { CH.re = d.id; CH.focus = true; CH.tap = ''; render(); };
ACT['ch.reOff'] = () => { CH.re = ''; CH.focus = true; render(); };
ACT['ch.heart'] = d => { CH.stick = true; if (sendDm(d.sub, '❤️', { heart: true })) { commit(); if (typeof flushNow === 'function') flushNow(); } };
FORM['ch.dm'] = v => { const k = 'ig:' + v.sub, m = TXM[k]; if (!String(v.body || '').trim() && !m) return; const t = sendDm(v.sub, v.body, { media: m ? { url: m.url, type: m.type } : null, re: CH.re || '' }); if (!t) return; delete TXM[k]; if (V.chD) delete V.chD[k]; CH.re = ''; CH.stick = true; CH.focus = true; commit(); if (typeof flushNow === 'function') flushNow(); };
document.addEventListener('submit', e => { const f = e.target.closest && e.target.closest('.ch-w'); if (!f || f.dataset.form === 'ch.dm') return; const i = f.querySelector('textarea'), id = (f.querySelector('[name=id]') || {}).value; if (!String(i.value).trim() && !(id && TXM[id])) { e.preventDefault(); e.stopPropagation(); return; } if (V.chD) delete V.chD[f.dataset.k]; CH.stick = true; CH.focus = true; }, true);
// A failed message goes again as a new one, so the server does not take it for the old one.
ACT['ch.retry'] = d => { const t = chT(d.id); if (!t || t.status !== 'failed') return; const n = Object.assign({}, t, { id: uid('x'), status: 'sending', error: '', ts: nowISO() }); delete n.mid; if (t.ch === 'ig' && !t.auto) { const g = chFind(txKey(t)); if (g && chAge(g) > 864e5) n.late = true; } S.texts = L('texts').filter(x => x !== t); S.texts.push(n); CH.stick = true; commit(); if (typeof flushNow === 'function') flushNow(); };
ACT['ch.lead'] = d => { const g = chFind(d.k); if (!g) return; ACT['lead.new']({}); const f = document.querySelector('#modal-root [name="phone"]'); if (f) f.value = g.last.dir === 'in' ? g.last.from : g.last.to; };
const chMoreShow = () => { const a = document.activeElement; if (a && a.id === 'ch-in') return; render(); };
ACT['ch.more'] = async () => { if (CH.more || !CH.next) return; CH.more = true; render(); try { const r = await api('POST', '/api/dm/more', { after: CH.next }); CH.next = r.after || ''; if (r.n) await flush(); if (r.more) chKeep(); if (!r.n && !CH.next) toast('Those are all your chats.'); } catch (e) { toast(e.message, 'bad'); } CH.more = false; render(); };
// Photos are copied a few at a time until there are none left to get.
async function chKeep() { if (CH.keep) return; CH.keep = true; try { for (let i = 0, r = { more: true }; i < 60 && r.more && chIg() && document.visibilityState === 'visible'; i++) { r = await api('POST', '/api/dm/keep', {}); if (r.n) await flush(); } } catch (e) { /* tried again the next time the inbox is open */ } CH.keep = false; }

/* ---------- small menus ---------- */
function chPopOff() { const p = document.getElementById('ch-pop'); if (p) p.remove(); if (CH.tap) { const m = document.querySelector('.ch-m.tap'); if (m) m.classList.remove('tap'); CH.tap = ''; } }
function chPop(el, html, cls = '') {
  const had = document.getElementById('ch-pop'), same = had && had._for === el; if (had) had.remove(); if (same) return null; const p = document.createElement('div'); p.id = 'ch-pop'; p.className = 'ch-pop ' + cls + (chDark() ? ' dark' : ''); p._for = el; p.dataset.nowords = ''; p.innerHTML = html; document.body.appendChild(p);
  const r = el.getBoundingClientRect(), W = p.offsetWidth, H = p.offsetHeight; p.style.left = Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8)) + 'px'; p.style.top = (r.bottom + 6 + H > window.innerHeight ? Math.max(8, r.top - H - 6) : r.bottom + 6) + 'px'; const b = p.querySelector('button'); if (b && cls !== 'em') b.focus({ preventScroll: true }); return p;
}
ACT['ch.menu'] = (d, el) => {
  const g = chFind(d.k), ig = String(d.k).startsWith('ig:'); if (!g) return; const inn = g.l.some(t => t.dir === 'in'), marks = ig ? `<span class="ch-ph">Mark as</span>${igCols().filter(c => !c.off || c.id === g.st.stage).map(c => `<button type="button" data-act="ch.mark" data-sub="${esc(g.sub)}" data-v="${esc(c.id)}"${c.id === g.st.stage ? ' class="on" aria-current="true"' : ''}><i style="background:${igDot(c.id)}"></i>${esc(c.name)}${c.id === g.st.stage ? '<em>✓</em>' : ''}</button>`).join('')}<button type="button" class="soft" data-act="ig.col" data-id="">+ New mark</button>` : '';
  chPop(el, d.only ? marks : `${ig ? marks + '<hr>' : ''}${inn ? `<button type="button" data-act="ch.unread" data-k="${esc(g.k)}">Mark as unread</button>` : ''}${ig ? `<button type="button" data-act="ch.pin" data-sub="${esc(g.sub)}">${g.w.pin ? 'Unpin' : 'Pin to the top'}</button>` : ''}${g.p ? `<button type="button" data-act="go" data-to="project-${g.p.id}">Open client</button>` : ig ? `<button type="button" data-act="dm.lead" data-sub="${esc(g.sub)}">Move to pipeline</button><button type="button" data-act="dm.link" data-sub="${esc(g.sub)}">Link to a client</button>` : ''}<button type="button" class="bad" data-act="ch.del" data-k="${esc(g.k)}">Delete chat</button>`);
};
ACT['ch.unread'] = d => { const g = chFind(d.k); if (!g) return; const t = g.l.filter(x => x.dir === 'in').slice(-1)[0]; if (!t) return; if (chKeyNow() === g.k) { V.f[chIg() ? 'ig' : 'tx'] = ''; V.chOpen = false; } t.read = false; commit(); };
ACT['ch.pin'] = d => { const w = igPersonOf(d.sub); if (w.pin) delete w.pin; else w.pin = 1; commit(); };
ACT['ch.mmenu'] = (d, el) => { const t = chT(d.id); if (!t) return; const ig = t.ch === 'ig'; chPop(el, `${t.body ? `<button type="button" data-act="ch.copy" data-id="${esc(t.id)}">Copy</button>` : ''}<button type="button" class="bad" data-act="ch.rm" data-id="${esc(t.id)}">Delete here</button>${ig ? '<p>It stays in the Instagram app. Instagram only lets you unsend there.</p>' : '<p>It stays on their phone.</p>'}`); };
ACT['ch.copy'] = d => { const t = chT(d.id); if (t) ACT.copy({ text: t.body }); };
// Where a chat stands is kept on its newest marked message, so it is put back when that message goes.
const chRemark = (sub, st) => { if (st.set && st.last) setIgStage(sub, st.stage, st.follow); };
ACT['ch.rm'] = d => {
  const t = chT(d.id); if (!t) return; const ig = t.ch === 'ig', st = ig ? igState(t.igSub) : null, keep = L('texts').slice(); S.texts = keep.filter(x => x !== t); if (ig) { chRemark(t.igSub, st); if (t.mid) { const w = igPersonOf(t.igSub); w.gone = (w.gone || []).concat(t.mid).slice(-400); } }
  commit(); toastUndo(ig ? 'Deleted here. It is still in the Instagram app.' : 'Deleted here.', () => { if (!chT(t.id)) L('texts').push(t); if (ig && t.mid) { const w = igPersonOf(t.igSub); w.gone = (w.gone || []).filter(x => x !== t.mid); if (!w.gone.length) delete w.gone; } commit(); });
};
ACT['ch.del'] = d => {
  const g = chFind(d.k); if (!g) return; const ig = !!g.sub, ids = new Set(g.l.map(t => t.id)), w = ig ? igPersonOf(g.sub) : null, was = w ? w.hid : ''; S.texts = L('texts').filter(t => !ids.has(t.id)); if (w) w.hid = g.last.ts; if (chKeyNow() === g.k) { V.f[ig ? 'ig' : 'tx'] = ''; V.chOpen = false; V.chInfo = false; }
  commit(); toastUndo(ig ? 'Chat deleted here. It is still in the Instagram app, and comes back if they write again.' : 'Chat deleted here.', () => { const have = new Set(L('texts').map(t => t.id)); g.l.forEach(t => { if (!have.has(t.id)) S.texts.push(t); }); if (w) { const n = igPersonOf(g.sub); if (was) n.hid = was; else delete n.hid; } commit(); });
};
const CH_RX = ['❤️', '😂', '😮', '😢', '😡', '👍'], CH_EM = '😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 🥳 😭 😢 😅 😉 🙃 😮 🤔 🙄 😴 🤯 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💕 💍 👍 🙌 👏 🙏 💪 🤝 👋 👀 🔥 ✨ 🎉 💯 ✅ 📸 🎥 📅 📍 💸'.split(' ');
ACT['ch.react'] = (d, el) => { const t = chT(d.id), me = t && chE(((t.rx || []).find(r => r.me) || {}).e); if (t) chPop(el, CH_RX.map(e => `<button type="button" class="${me === e ? 'on' : ''}" data-act="ch.rx" data-id="${esc(t.id)}" data-e="${e}" aria-label="React ${e}">${e}</button>`).join(''), 'em'); };
ACT['ch.rx'] = async d => { chPopOff(); const t = chT(d.id); if (!t) return; const was = clone(t.rx || []), mine = chE((was.find(r => r.me) || {}).e), e = mine === d.e ? '' : d.e, set = l => { const x = chT(d.id); if (!x) return; if (l.length) x.rx = l; else delete x.rx; commit(); }; set(was.filter(r => !r.me).concat(e ? [{ e, me: true }] : [])); try { await api('POST', '/api/dm/act', { do: 'react', id: d.id, emoji: e }); } catch (x) { set(was); toast(x.message, 'bad'); } };
ACT['ch.emoji'] = (d, el) => { const p = chPop(el, CH_EM.map(e => `<button type="button" data-act="ch.put" data-e="${e}">${e}</button>`).join(''), 'em grid'); if (p) { const r = el.getBoundingClientRect(); p.style.left = Math.max(8, Math.min(r.left, window.innerWidth - p.offsetWidth - 8)) + 'px'; } };
ACT['ch.put'] = d => { const i = document.getElementById('ch-in'); if (!i) return; const a = i.selectionStart, z = i.selectionEnd; i.value = i.value.slice(0, a) + d.e + i.value.slice(z); i.selectionStart = i.selectionEnd = a + d.e.length; i.dispatchEvent(new Event('input', { bubbles: true })); };
document.addEventListener('click', e => { const p = document.getElementById('ch-pop'); if (p && !p.contains(e.target) && !(p._for && p._for.contains(e.target))) chPopOff(); else if (p && e.target.closest('#ch-pop button') && !e.target.closest('[data-act="ch.put"]')) setTimeout(() => { const n = document.getElementById('ch-pop'); if (n === p) chPopOff(); }, 0);
  // On a phone there is no pointer to rest on a message, so a tap shows its buttons.
  if (e.target.closest('.ch-pop,a,button,video,audio')) return; const m = e.target.closest('.ch-m'), was = document.querySelector('.ch-m.tap'); if (was && was !== m) was.classList.remove('tap'); if (m && window.matchMedia('(hover:none)').matches) { m.classList.toggle('tap'); CH.tap = m.classList.contains('tap') ? m.dataset.id : ''; } });
document.addEventListener('dblclick', e => { const m = e.target.closest && e.target.closest('.ch-ig .ch-mc'); if (!m || e.target.closest('a,button,video,audio')) return; const id = m.closest('.ch-m').dataset.id, t = chT(id); if (t && t.mid && ME.config.igdm) { window.getSelection().removeAllRanges(); ACT['ch.rx']({ id, e: '❤️' }); } });
document.addEventListener('input', e => { if (e.target.id === 'ch-in') { V.chD = V.chD || {}; const k = e.target.closest('form').dataset.k; if (e.target.value) V.chD[k] = e.target.value; else delete V.chD[k]; chGrow(); } else if (e.target.id === 'ch-q') { CH.q = e.target.value; CH.at = 0; const r = document.getElementById('ch-rows'); if (r) { r.innerHTML = chRows(chAll(chIg()), chIg()); r.scrollTop = 0; } } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('ch-pop')) return chPopOff(); if (e.key === 'Escape' && CH.re && e.target.id === 'ch-in') return ACT['ch.reOff'](); if (e.key === 'Enter' && e.target.id === 'ch-in' && !e.shiftKey && !e.isComposing && !window.matchMedia('(hover:none)').matches) { e.preventDefault(); e.target.closest('form').requestSubmit(); } });
