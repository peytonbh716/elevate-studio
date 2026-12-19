'use strict';
/* Crew page: a team member's assigned weddings, read-only. */
(async function () {
  const el = document.getElementById('content');
  try {
    const r = await fetch('/api/crew', { credentials: 'same-origin' }); if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json(); S = { settings: { studio: { name: d.studio }, currency: 'USD' } }; document.title = 'My projects · ' + d.studio;
    const card = p => `<div class="card"><div class="row top nowrap">${dateBlock(p.eventDate)}<div class="grow"><h2>${esc(p.couple)}</h2><p class="muted">${esc(fmtLong(p.eventDate))} · ${esc([p.venue, p.city].filter(Boolean).join(', ') || 'Venue not set')}</p><p class="small muted">${esc(p.crew.join(' · '))}${p.phone ? ' · Client: ' + esc(p.phone) : ''}</p></div></div>
      <h4 style="margin:14px 0 4px">Timeline</h4>${p.timeline.map(t => `<div class="tl"><time>${hm12(hm(t.time))}</time><div><b>${esc(t.title)}</b>${t.notes ? `<div class="small muted">${esc(t.notes)}</div>` : ''}</div><span></span></div>`).join('') || '<p class="small muted">Not drafted yet.</p>'}
      <h4 style="margin:14px 0 4px">Must-have list</h4>${p.shots.map(s => `<div class="small" style="padding:2px 0">${s.done ? '✓ ' : '• '}${esc(s.text)}</div>`).join('') || '<p class="small muted">None listed.</p>'}
      <h4 style="margin:14px 0 4px">Vendors and key people</h4>${p.vendors.map(v => `<div class="small" style="padding:2px 0"><span class="tag">${esc(v.role)}</span> ${esc(v.name)} <span class="muted">${esc(v.contact)}</span></div>`).join('') || '<p class="small muted">None listed.</p>'}</div>`;
    applyLook(d.look);
    el.innerHTML = `<div class="pub-head"><div class="brand-mark">${esc((d.studio || 'S').charAt(0).toUpperCase())}</div><b style="font-family:var(--font-display);font-size:17px">${esc(d.studio)}</b><span class="grow"></span><span class="small muted">${esc(d.email)}</span><button class="btn sm" id="crew-out">Log out</button></div>
      <h1 style="margin-bottom:12px">My projects</h1><div class="stack">${d.projects.map(card).join('') || `<div class="card">${empty(d.member ? 'Nothing assigned yet' : 'Your login is not linked to a team member yet', d.member ? 'Projects you are assigned to appear here.' : 'Ask the studio owner to add your email to their Team list.')}</div>`}</div>`;
    document.getElementById('crew-out').addEventListener('click', async () => { await fetch('/api/logout', { method: 'POST', headers: { 'X-CRM': '1', 'Content-Type': 'application/json' }, credentials: 'same-origin', body: '{}' }); location.href = '/login'; });
  } catch (e) { el.innerHTML = `<div class="card">${empty('Could not load your projects', 'Reload the page to try again.')}</div>`; }
})();
