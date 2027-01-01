'use strict';
/* Hosted app only: the Status page (version, what is working, backups) and each person's sign-in security. */
let STATUS = null, SEC = null;
const mb = n => (n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB');
const minsAgo = iso => (iso ? Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 6e4)) : null);
async function statusLoad() { try { STATUS = await api('GET', '/api/status'); } catch (e) { STATUS = { error: e.message }; } if (V.route === 'status') render(); if (STATUS.error) return; const s = STATUS; try { s.db = await api('GET', '/api/status/db'); } catch (e) { s.db = { off: true }; } if (STATUS === s && V.route === 'status') render(); }
async function secLoad() { try { SEC = await api('GET', '/api/security'); } catch (e) { SEC = { error: e.message, logins: [] }; } if (V.route === 'studio-settings') render(); }
const okRow = (good, title, text, btn) => `<div class="item"><span class="stepdot ${good ? 'ok' : 'warn'}" aria-hidden="true">${good ? '✓' : '!'}</span><div class="grow"><b>${esc(title)}</b><div class="small ${good ? 'muted' : ''}">${text}</div></div>${btn || ''}</div>`;
// Cloudflare's names for the places a database can be, and the one nearest to a time zone. docs/index.html has the same list for the install page.
const DB_PLACES = { WNAM: 'Western North America', ENAM: 'Eastern North America', WEUR: 'Western Europe', EEUR: 'Eastern Europe', APAC: 'Asia-Pacific', OC: 'Oceania' };
function dbNear(tz) { tz = String(tz || ''); return /^America\/(Los_Angeles|Denver|Phoenix|Boise|Anchorage|Juneau|Sitka|Nome|Vancouver|Edmonton|Whitehorse|Yellowknife|Tijuana|Hermosillo|Mazatlan)$|^Pacific\/Honolulu$/.test(tz) ? 'WNAM' : /^America\/|^US\/|^Canada\/|^Atlantic\/Bermuda$/.test(tz) ? 'ENAM' : /^Europe\/(Athens|Bucharest|Helsinki|Kiev|Kyiv|Istanbul|Sofia|Warsaw|Vilnius|Riga|Tallinn|Moscow|Minsk|Chisinau|Budapest|Belgrade)$/.test(tz) ? 'EEUR' : /^(Europe|Africa|Atlantic)\//.test(tz) ? 'WEUR' : /^Asia\/|^Indian\//.test(tz) ? 'APAC' : /^(Australia|Pacific)\//.test(tz) ? 'OC' : ''; }
const DB_SLOW = 90;   // milliseconds for one question. Next door is under 30, across an ocean is 100 to 300.
function dbRow(d) {
  if (!d) return `<div class="item" id="st-db"><span class="stepdot" aria-hidden="true">…</span><div class="grow"><b>Database speed</b><div class="small muted">Checking…</div></div></div>`; if (d.off || d.ms == null) return '';
  const at = DB_PLACES[d.region] || '', best = dbNear((() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })()), slow = d.ms > DB_SLOW, where = at ? `Your database is in <b>${esc(at)}</b>. ` : '';
  return okRow(!slow, 'Database speed', slow ? `${where}It is far from where Elevate runs, so each lookup takes about ${d.ms} ms and pages open slower than they should.${best && best !== d.region ? ` <b>${esc(DB_PLACES[best])}</b> looks like the closest place for you.` : ''} Your data is safe and everything works. Please ask for help before you move it.` : `${where}Fast: each lookup takes ${d.ms < 1 ? 'less than 1' : 'about ' + d.ms} ms.`, slow ? '<button class="btn sm" data-act="help.menu">Get help</button>' : '').replace('<div class="item"', '<div class="item" id="st-db"');
}
const BK_KIND = { night: 'Nightly', manual: 'Made by you', update: 'Before an update', restore: 'Before a restore' };

const bkRow = b => `<div class="item"><div class="grow"><b>${esc(fmtDT(b.at))}</b><div class="small muted">${BK_KIND[b.kind] || ''} · ${mb(b.bytes)}</div></div><a class="btn sm" href="/api/backup/${encodeURIComponent(b.day)}" download>Download</a><button class="btn sm" data-act="st.restore" data-day="${esc(b.day)}" data-label="${esc(fmtDT(b.at))}">Restore</button></div>`;
VIEWS.status = () => {
  if (ME.user.role !== 'owner') return `<div class="page-head"><div><h1>Status</h1></div></div><div class="card"><p class="small muted">Only the account owner can see this page.</p></div>`;
  const s = STATUS; if (!s) { statusLoad(); return `<div class="page-head"><div><h1>Status</h1><p>Checking…</p></div></div>`; }
  if (s.error) return `<div class="page-head"><div><h1>Status</h1></div></div><div class="card">${empty('Status could not be loaded', s.error)}<div class="row"><button class="btn" data-act="st.reload">Try again</button></div></div>`;
  const cron = minsAgo(s.cronAt), up = s.update, bk = s.backups || [], lastNight = bk.find(b => b.kind === 'night');
  return `<div class="page-head"><div><h1>Status</h1><p>Whether everything is working, and your backups.</p></div><div class="row"><button class="btn" data-act="st.reload">Check again</button></div></div>
  <div class="stack narrow">
    <div class="card"><div class="card-head"><h2>Version</h2>${pill(up ? 'Version ' + up.version + ' is ready' : 'Up to date', up ? 'warn' : 'good')}</div>
      <p>You have version <b>${esc(s.version)}</b>.${s.updatedAt ? ` <span class="muted">Installed ${esc(fmtDT(s.updatedAt))}.</span>` : ''}</p>
      ${up ? `<div class="note" style="margin-top:10px"><b>Version ${esc(up.version)}</b>${up.date ? ` <span class="muted">(${esc(fmtD(up.date))})</span>` : ''}${up.notes ? `<p class="small" style="margin-top:4px">${esc(up.notes)}</p>` : ''}</div>` : ''}
      ${updatesBlock(s)}
      ${backBlock(s)}
      ${up && !(s.git && s.git.ci) ? `<ol class="howto" style="margin-top:10px"><li>${up.url ? `<a href="${esc(up.url)}" target="_blank" rel="noopener">Download the new version</a>.` : 'Download the new version from the page where you first got this CRM.'}</li><li>Follow the steps in <b>UPDATE.md</b>, a file inside the zip. If you use an AI assistant on your computer, you can hand it the zip and say <b>Update my CRM</b> instead.</li><li>Come back here and choose "Check again". It should show the new version number.</li></ol>` : ''}
      ${up ? `<p class="small muted" style="margin-top:8px">Your clients, projects and settings stay where they are. A backup is made before the update runs.</p>`
      : `<p class="small muted" style="margin-top:6px">${s.updateCheck ? `The CRM looks for a new version once a day${s.checkedAt ? ` (last looked ${esc(fmtDT(s.checkedAt))})` : ''}. It reads one small public file and sends nothing about your studio.` : 'This copy does not look for new versions.'}</p>`}
      ${s.updateCheck ? `<div class="row" style="margin-top:10px"><button class="btn sm" data-act="st.update">Look for a new version now</button></div>` : ''}</div>
    ${probCard(s)}
    <div class="card"><div class="card-head"><h2>What is working</h2></div><div class="list">
      ${okRow(cron != null && cron <= 15, 'Workflows, reminders and email sending', cron == null ? 'Have not run yet. They start by themselves a few minutes after Elevate is first put online.' : cron <= 15 ? `Running. Last ran ${cron < 1 ? 'less than a minute' : cron + (cron === 1 ? ' minute' : ' minutes')} ago.` : `Last ran ${esc(ago(s.cronAt))}. In Cloudflare, open your Elevate project, then Settings, then Trigger events, and check that a Cron Trigger is listed.`)}
      ${okRow(s.email.on && !mailBroken(), 'Email', s.email.on && mailBroken() ? `<span style="color:var(--bad)">Connected, but the last email did not go out.</span> ${esc(mailBroken())}` : s.email.on ? `Sending from ${esc(s.email.from || 'your address')}.${s.email.note ? ' <span style="color:var(--warn)">' + esc(s.email.note) + '</span>' : ''}` : 'Not connected. Emails are saved on each project but not sent.', s.email.on ? '<button class="btn sm" data-act="st.testmail">Send me a test</button>' : '<button class="btn sm" data-act="set.open" data-s="email">Set up</button>')}
      ${okRow(s.pay.stripe || s.pay.paypal || s.pay.square, 'Online payments', s.pay.stripe || s.pay.paypal || s.pay.square ? [s.pay.stripe && 'Stripe', s.pay.paypal && 'PayPal', s.pay.square && 'Square'].filter(Boolean).join(', ') + ' connected.' : s.pay.test ? 'Test payments are ON. A client who presses Pay is marked paid and nothing is charged. Turn this off under Settings, Payments before real clients use it.' : 'Not connected. Clients cannot pay online yet.', s.pay.stripe || s.pay.paypal || s.pay.square ? '' : '<button class="btn sm" data-act="set.open" data-s="payments">Set up</button>')}
      ${s.calendar.on ? okRow(!/^Could not/.test(s.calendar.note || ''), 'Calendar sync', `${esc(s.calendar.note || '')}${s.calendar.at ? '. Last checked ' + esc(fmtDT(s.calendar.at)) : ''}.`) : ''}
      ${s.hookFails ? okRow(false, 'Connected apps', `${s.hookFails} ${s.hookFails === 1 ? 'event was' : 'events were'} not accepted by a connected app in the last day.`, '<button class="btn sm" data-act="set.open" data-s="connect">Open</button>') : ''}
      ${dbRow(s.db)}
      ${okRow(s.https, 'Secure connection', s.https ? 'Everything between you, your clients and the CRM is encrypted (https).' : 'This copy is running on your own computer for testing.')}
    </div></div>
    <div class="card"><div class="card-head"><h2>Backups</h2>${pill(lastNight ? 'Last night: saved' : 'First one tonight', lastNight ? 'good' : '')}</div>
      <p class="small muted" style="margin-bottom:10px">A copy of your data is saved every night and kept for 14 nights. One more is saved before every update and before every restore.</p>
      ${bk.length ? `<div class="list">${bkRow(bk[0])}</div>${bk.length > 1 ? `<details class="bk-all" id="bk-all"><summary>Older backups (${bk.length - 1})</summary><div class="list">${bk.slice(1).map(bkRow).join('')}</div></details>` : ''}` : '<p class="small">No backups yet. The first one is made tonight, or make one now.</p>'}
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="st.backup">Back up now</button><a class="btn" href="/api/backup/now" download>Download a backup file</a><label class="btn" for="st-file">Restore from a file</label><input type="file" id="st-file" accept=".json,application/json" data-chg="st.upload" style="position:absolute;left:-9999px"></div>
      <p class="small muted" style="margin-top:10px">A backup holds your clients, projects, documents, messages, templates and settings. It does not hold uploaded files or proposal photos, and it never holds passwords or connection keys. Keep a downloaded backup file somewhere private.</p></div>
    <div class="card"><div class="card-head"><h2>Security</h2></div><div class="list">
      ${okRow(s.twoStep, '2-step sign-in', s.twoStep ? 'On. Signing in needs your password and a code from your phone.' : 'Off. Anyone who learns your password can sign in.', s.twoStep ? '' : '<button class="btn sm" data-act="set.open" data-s="security">Turn on</button>')}
      ${okRow(s.keyOutside, 'Saved passwords and connection keys', s.keyOutside ? 'Locked with a key that is kept outside the database.' : 'Locked with a key that is kept in the same database. That is fine for most studios.' + ((s.git || {}).ci ? '' : ' To move the key out, run <code>npm run lock-keys</code> once in your CRM folder.'))}
      <div class="item"><span class="stepdot" aria-hidden="true">i</span><div class="grow"><b>Your Cloudflare account</b><div class="small muted">Your data lives in your own Cloudflare account. Turn on 2-step sign-in there too: anyone who gets into that account can read everything.</div></div><a class="btn sm" href="https://dash.cloudflare.com/profile/authentication" target="_blank" rel="noopener">Open its sign-in settings</a></div>
    </div></div>
    <div class="card"><div class="card-head"><h2>Space used</h2></div>
      <div class="kvs"><div class="kv"><span>Clients, projects, documents and messages</span><b>${mb(s.usage.data)}</b></div><div class="kv"><span>Uploaded files</span><b>${mb(s.usage.files)} of ${mb(s.usage.fileMax)}</b></div><div class="kv"><span>Proposal photos</span><b>${mb(s.usage.photos)} of ${mb(s.usage.photoMax)}</b></div></div></div>
  </div>`;
};
/* How a new version reaches this copy. A copy made with the one-click install lives on GitHub and Cloudflare builds it. A nightly job
   in that copy installs new versions, but Cloudflare cannot copy that job in, so the owner adds it once: GitHub's own "new file" page,
   opened with the file's name and text filled in. Nothing is sent anywhere by this page; the owner presses Commit on GitHub. */
// Going back a version is Cloudflare's own Rollback. /previous has the same steps on a plain page that opens even when the app does not.
const backBlock = s => `<details class="bk-all" id="st-back"><summary>Something broke after an update?</summary><p class="small">You can go back to the version you had before${s.before ? `, <b>${esc(s.before)}</b>` : ''}. It takes about a minute, and your clients, documents and settings stay as they are.</p><div class="row" style="margin-top:8px"><a class="btn sm" id="st-prev" href="/previous" target="_blank" rel="noopener">Go back to the last version</a></div><p class="small muted" style="margin-top:8px">Elevate will not open at all? Add <b>/previous</b> to your Elevate address: <b>${esc(location.host)}/previous</b></p></details>`;
// What broke inside Elevate itself. The list stays in this copy until the owner sends one.
const PR_AT = { app: 'In Elevate', client: 'On a page your clients use', server: 'On the server', job: 'In workflows and reminders' };
const probCard = s => { const l = s.problems || []; return l.length ? `<div class="card" id="st-prob"><div class="card-head"><h2>Problems Elevate noticed</h2><button type="button" class="btn sm" data-act="st.probClear">Clear the list</button></div><p class="small muted" style="margin-bottom:8px">Sending one helps get it fixed. It holds the error and the version, and no client details.</p><div class="list">${l.slice(0, 20).map(p => `<div class="item"><div class="grow"><b>${esc(PR_AT[p.kind] || 'In Elevate')}</b><div class="small muted">${esc(fmtDT(p.at))} · ${p.n === 1 ? 'once' : p.n + ' times'} · version ${esc(p.v)}</div><code class="st-code">${esc(p.text)}</code></div>${p.sent ? pill('Sent', 'good') : `<button type="button" class="btn sm" data-act="st.probSend" data-id="${esc(p.id)}">Send</button>`}</div>`).join('')}</div></div>` : ''; };
ACT['st.probSend'] = async d => { try { const r = await api('POST', '/api/problem/send', { id: d.id }); STATUS.problems = r.problems || []; toast('Sent. Thank you.'); render(); } catch (e) { toast(e.message, 'bad'); } };
ACT['st.probClear'] = async () => { try { STATUS.problems = (await api('POST', '/api/problem/clear', {})).problems; render(); } catch (e) { toast(e.message, 'bad'); } };
// The test group: a copy with the file early-updates.txt gets each version the night it comes out. GitHub's own pages add and remove the file.
const EARLY = 'early-updates.txt', ghPath = (g, how) => 'https://github.com/' + g.repo + '/' + how + '/' + String(g.branch || 'main').split('/').map(encodeURIComponent).join('/');
const earlyBlock = g => (g.early ? `<p class="small" style="margin-top:8px"><b>You are in the beta group.</b> You get every new version the night it comes out, before everyone else. <a id="upd-late" href="${esc(ghPath(g, 'delete') + '/' + EARLY)}" target="_blank" rel="noopener">Leave the beta group</a>: GitHub opens, press <b>Commit changes</b> twice.</p>`
  : `<details class="small" style="margin-top:8px"><summary>In Peyton's Elevate beta channel on Slack?</summary><p style="margin-top:6px">Members of that channel get each version the night it comes out, and report anything that breaks. Everyone else gets it about 3 days later.</p><div class="row" style="margin-top:8px"><a class="btn sm" id="upd-early" href="${esc(ghPath(g, 'new') + '?filename=' + EARLY + '&value=' + encodeURIComponent('This copy of Elevate gets new versions early. Delete this file to stop.\n'))}" target="_blank" rel="noopener">Get updates right away</a></div><p class="muted" style="margin-top:6px">GitHub opens with a small file filled in. Press <b>Commit changes</b>, then <b>Commit changes</b> again.</p></details>`);
const GH_JOB = '.github/workflows/update-elevate.yml';
const ghNew = g => 'https://github.com/' + g.repo + '/new/' + String(g.branch || 'main').split('/').map(encodeURIComponent).join('/') + '?filename=' + encodeURIComponent(GH_JOB) + '&value=' + encodeURIComponent(g.flow || '');
const ghRun = g => 'https://github.com/' + g.repo + '/actions/workflows/update-elevate.yml';
function updatesBlock(s) {
  const g = s.git || {}, up = s.update; if (!g.ci) return '';
  const now = up && g.repo ? `<p class="small" style="margin-top:8px">To get version ${esc(up.version)} now: <a href="${esc(ghRun(g))}" target="_blank" rel="noopener">open the update job on GitHub</a>, press <b>Run workflow</b>, then the green <b>Run workflow</b>. It is live a few minutes later.</p>` : '';
  if (g.on || (!g.repo && !g.flow)) return `<div class="note upd-how" id="upd-how" data-state="${g.on ? 'on' : 'unknown'}" style="margin-top:10px">${g.on ? '<b>Automatic updates are on.</b> A new version installs by itself ' + (g.early ? 'the night it comes out.' : 'once the beta group has used it for about 3 days.') : 'New versions arrive through your copy of Elevate on GitHub.'}${now}${g.on ? earlyBlock(g) : ''}</div>`;
  const steps = g.repo ? `<div class="row" style="margin-top:10px"><a class="btn primary" id="upd-on" href="${esc(ghNew(g))}" target="_blank" rel="noopener">Turn on automatic updates</a></div>
    <ol class="howto" style="margin-top:10px"><li>Press the button. GitHub opens with the file already filled in. Sign in to GitHub if it asks.</li><li>Press <b>Commit changes</b>, then <b>Commit changes</b> again.</li><li>Come back in about 5 minutes and press "Check again". It then says automatic updates are on.</li></ol>`
    : `<ol class="howto" style="margin-top:10px"><li>Open your copy of Elevate on GitHub. Cloudflare shows the link on your Elevate project, under Settings, then Build.</li><li>Press <b>Add file</b>, then <b>Create new file</b>, and name it <code>${GH_JOB}</code></li><li>Press this, paste into the big box on GitHub, and press <b>Commit changes</b>: <button type="button" class="btn sm" data-act="copy" data-from="upd-flow">Copy the file's text</button><textarea id="upd-flow" readonly hidden>${esc(g.flow || '')}</textarea></li></ol>`;
  return `<div class="note warn upd-how" id="upd-how" data-state="off" style="margin-top:10px"><b>Automatic updates are off.</b> Elevate can install new versions by itself every night. It needs one small file in your copy on GitHub, and only you can add it. You do it once.${steps}${now ? now.replace('To get version', 'After that, to get version') : ''}</div>`;
}
ACT['st.reload'] = () => { STATUS = null; render(); };
ACT['st.update'] = async () => { try { const r = await api('POST', '/api/status/check-update', {}); ME.update = r.update; toast(r.error || (r.update ? 'Version ' + r.update.version + ' is ready' : 'You are up to date'), r.error ? 'bad' : ''); STATUS = null; render(); } catch (e) { toast(e.message, 'bad'); } };
ACT['st.testmail'] = async () => { try { const r = await api('POST', '/api/status/test-email', {}); toast('Test sent to ' + r.to); } catch (e) { toast(e.message, 'bad'); } };
ACT['st.backup'] = async () => { try { await flushNow(); const r = await api('POST', '/api/backup', {}); STATUS.backups = r.backups; toast('Backup made'); render(); } catch (e) { toast(e.message, 'bad'); } };
ACT['st.restore'] = d => confirmModal('Restore this backup?', `Everything goes back to how it was at this backup (${d.label}). Anything added or changed since then is replaced. What you have now is saved first, so you can undo this.`, 'st.restore2', { day: d.day }, 'Restore');
ACT['st.restore2'] = async d => { closeModal(); try { await flushNow(); await api('POST', '/api/backup/' + encodeURIComponent(d.day) + '/restore', {}); location.reload(); } catch (e) { toast(e.message, 'bad'); } };
CHG['st.upload'] = (v, d, el) => { const f = el.files && el.files[0]; if (!f) return; ST_FILE = f; el.value = ''; confirmModal('Restore from this file?', `Everything is replaced with what is in the file ${f.name}. What you have now is saved first, so you can undo this.`, 'st.upload2', {}, 'Restore'); };
let ST_FILE = null;
ACT['st.upload2'] = async () => {
  closeModal(); const f = ST_FILE; ST_FILE = null; if (!f) return;
  try {
    await flushNow();
    const r = await fetch('/api/backup-upload', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-CRM': '1' }, credentials: 'same-origin', body: f }), j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'That file could not be restored.'); location.reload();
  } catch (e) { toast(e.message, 'bad'); }
};

/* ---------- Settings, Security: password, 2-step sign-in, recent sign-ins ---------- */
function securityCard() {
  const s = SEC; if (!s) { secLoad(); return `<!--s:security--><div class="card"><div class="card-head"><h2>Sign-in security</h2></div><p class="small muted">Loading…</p></div>`; }
  return `<!--s:security--><div class="card"><div class="card-head"><h2>2-step sign-in</h2>${pill(s.twoStep ? 'On' : 'Off', s.twoStep ? 'good' : 'warn')}</div>
      ${s.twoStep ? `<p>Signing in needs your password and a 6-digit code from the authenticator app on your phone.</p><p class="small muted" style="margin-top:6px">You have ${s.recoveryLeft} recovery ${s.recoveryLeft === 1 ? 'code' : 'codes'} left for when your phone is not with you.${s.recoveryLeft < 3 ? ' Turn 2-step sign-in off and on again to get a new set.' : ''}</p>
        <div class="row" style="margin-top:12px"><button class="btn danger" data-act="sec.off">Turn off</button></div>`
      : `<p>Adds a second step when you sign in: a 6-digit code from an app on your phone. Someone who learns your password still cannot get in.</p>
        <div class="row" style="margin-top:12px"><button class="btn primary" data-act="sec.on">Turn on 2-step sign-in</button></div>`}</div>
    <!--s:security--><div class="card"><div class="card-head"><h2>Password</h2></div>
      <form data-form="h.password" class="fgrid">${fld('Current password', 'current', '', { type: 'password', req: 1, attrs: 'autocomplete="current-password"', id: 'pw-current' })}${fld('New password', 'next', '', { type: 'password', req: 1, attrs: 'autocomplete="new-password" minlength="10"', id: 'pw-next', help: 'At least 10 characters. A few unrelated words is strong and easy to remember.' })}<div class="full"><button class="btn">Change password</button></div></form>
      <p class="small muted" style="margin-top:8px">Changing your password signs you out everywhere else.</p></div>
    <!--s:security--><div class="card"><div class="card-head"><h2>Recent sign-ins</h2><span class="small muted">${s.sessions > 1 ? s.sessions + ' browsers signed in now' : 'Only this browser is signed in'}</span></div>
      ${s.logins.length ? `<div class="list">${s.logins.map(l => `<div class="item"><div class="grow"><b>${esc(l.device)}</b><div class="small muted">${esc(fmtDT(l.at))} · ${esc(l.ip)}</div></div></div>`).join('')}</div>` : '<p class="small muted">Sign-ins are listed here from now on.</p>'}
      <p class="small muted" style="margin-top:10px">You get an email when someone signs in from a browser that has not been used before${ME.config.email ? '' : ' (once email is connected)'}.</p>
      ${s.sessions > 1 ? `<div class="row" style="margin-top:10px"><button class="btn" data-act="sec.clear">Sign out everywhere else</button></div>` : ''}</div>`;
}
ACT['sec.on'] = () => openModal('Turn on 2-step sign-in', `<form data-form="sec.start" class="stack"><p class="small muted">First, type your password to show it is you.</p>${fld('Your password', 'password', '', { type: 'password', req: 1, attrs: 'autocomplete="current-password"', id: 'sec-pw' })}<div class="row"><button class="btn primary">Continue</button></div></form>`);
FORM['sec.start'] = async v => {
  try {
    const r = await api('POST', '/api/2fa/start', { password: v.password });
    openModal('Add the CRM to your authenticator app', `<form data-form="sec.confirm" class="stack"><ol class="howto"><li>Open an authenticator app on your phone. Google Authenticator, Microsoft Authenticator, 1Password and the Passwords app on iPhone all work.</li><li>Add a new account and choose "Enter a setup key". Type this key:</li></ol>
      <input class="inp" id="sec-key" readonly value="${esc(r.secret)}" style="font:600 15px/1.4 ui-monospace,monospace;letter-spacing:.04em" aria-label="Setup key">
      <div class="row"><button type="button" class="btn sm" data-act="copy" data-from="sec-key">Copy key</button><a class="btn sm" href="${esc(r.uri)}">Open my authenticator app</a></div>
      <p class="small muted">Reading this on your phone? "Open my authenticator app" adds it for you.</p>
      ${fld('3. Type the 6-digit code the app shows', 'code', '', { req: 1, attrs: 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123456"', id: 'sec-code' })}
      <div class="row"><button class="btn primary">Turn on</button></div></form>`);
  } catch (e) { toast(e.message, 'bad'); }
};
FORM['sec.confirm'] = async v => {
  try {
    const r = await api('POST', '/api/2fa/confirm', { code: v.code }); SEC = r; ME.user.twoStep = true; STATUS = null;
    openModal('Save your recovery codes', `<p>2-step sign-in is on. If you ever lose your phone, one of these codes gets you in. Each code works once.</p>
      <textarea class="inp" id="sec-codes" readonly style="min-height:150px;font:600 15px/1.7 ui-monospace,monospace;margin-top:10px" aria-label="Recovery codes">${esc(r.codes.join('\n'))}</textarea>
      <p class="small muted" style="margin-top:8px">Keep them in your password manager or print them. They are not shown again.</p>
      <div class="row" style="margin-top:12px"><button class="btn" data-act="copy" data-from="sec-codes">Copy codes</button><button class="btn primary" data-act="sec.done">I saved them</button></div>`);
  } catch (e) { toast(e.message, 'bad'); }
};
ACT['sec.done'] = () => { closeModal(); render(); };
ACT['sec.off'] = () => openModal('Turn off 2-step sign-in', `<form data-form="sec.off" class="stack"><p class="small muted">After this, signing in needs only your password.</p>${fld('Your password', 'password', '', { type: 'password', req: 1, attrs: 'autocomplete="current-password"', id: 'sec-pw' })}<div class="row"><button class="btn danger">Turn off</button></div></form>`);
FORM['sec.off'] = async v => { try { SEC = await api('POST', '/api/2fa/off', { password: v.password }); ME.user.twoStep = false; STATUS = null; closeModal(); toast('2-step sign-in is off'); render(); } catch (e) { toast(e.message, 'bad'); } };
ACT['sec.clear'] = async () => { try { SEC = await api('POST', '/api/sessions/clear', {}); toast('Signed out everywhere else'); render(); } catch (e) { toast(e.message, 'bad'); } };

/* A line across the top when a new version is out. Only the owner sees it. */
function hostedBanners() { if (!(ME && ME.update && ME.user.role === 'owner' && V.route !== 'status')) return ''; const g = ME.git || {};
  return `<div class="banner info"><span><b>Version ${esc(ME.update.version)} of Elevate is ${g.on ? 'out' : 'ready'}.</b> ${g.on ? 'It installs by itself, usually within a day.' : g.copy ? 'Automatic updates are off for your copy.' : 'Your data stays where it is.'}</span><button class="btn sm" data-act="go" data-to="status">${g.on ? 'Get it now' : g.copy ? 'Turn them on' : 'See how to update'}</button></div>`; }
