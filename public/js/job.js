'use strict';
/* Two pages with no login. /job/<link>: one person's page for one job. /share/<link>: one folder of team files. */
(async function () {
  const el = document.getElementById('content'), [, kind, tok] = location.pathname.split('/'), gone = m => { el.innerHTML = `<div class="card">${empty('This link does not open', m || 'It may have ended. Ask the studio for a new one.')}</div>`; };
  if (kind === 'share') {
    document.title = 'Shared files'; TF.w = tok; try { TF.me = localStorage.getItem('tf-me') || ''; } catch (e) { TF.me = ''; }
    try { const d = await tfApi('GET', 's/this'); S = { settings: { studio: { name: d.studio }, currency: 'USD' } }; applyLook(d.look); Object.assign(TF, { d, id: d.id }); document.title = d.name + ' · ' + d.studio;
      el.innerHTML = `${pageTop(d.studio)}<h1>${esc(d.name)}</h1><p class="muted" style="margin:4px 0 14px">${d.up && d.down ? 'Add files here, or download what is already here.' : d.up ? 'Add your files here. Only the files you add show below.' : 'Download the files you need.'}</p><div data-tf="this"></div>`; TF.id = 'this'; TFdraw(); } catch (e) { gone(e.message); } return;
  }
  const url = '/api/public/job/' + encodeURIComponent(tok || '');
  const draw = async () => { const r = await fetch(url, { credentials: 'omit' }), p = await r.json().catch(() => ({})); if (!r.ok) return gone(p.error); S = { settings: { studio: { name: p.studio }, currency: 'USD' } }; applyLook(p.look); document.title = p.couple + ' · ' + p.studio;
    el.innerHTML = `${pageTop(p.studio)}<p style="margin-bottom:12px">Hi ${esc(p.member)}, here is everything for this job.${p.from ? ` Questions? Ask ${esc(p.from)}${p.studioPhone ? ` at <a href="tel:${esc(p.studioPhone.replace(/[^\d+]/g, ''))}">${esc(p.studioPhone)}</a>` : ''}.` : ''}</p><div class="card">${jobHead(p)}${jobAsk(p)}${jobBody(p)}</div>`; };
  document.addEventListener('click', async e => { const b = e.target.closest && e.target.closest('[data-jb]'); if (!b) return; b.disabled = true; try { const r = await fetch(url, { method: 'POST', headers: { 'X-CRM': '1', 'Content-Type': 'application/json' }, credentials: 'omit', body: JSON.stringify({ yes: b.dataset.jb === 'yes' }) }); if (!r.ok) throw new Error(((await r.json().catch(() => ({}))).error) || 'That did not work. Try again.'); toast(b.dataset.jb === 'yes' ? 'Thank you. The studio knows you are coming.' : 'Thank you. The studio will find someone else.'); await draw(); } catch (x) { toast(x.message, 'bad'); b.disabled = false; } });
  try { await draw(); } catch (e) { gone('Check your connection and reload the page.'); }
})();
