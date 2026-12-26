/* Upload from Lightroom: download the add-on, how to install it, and the copies in use. The add-on's own files are in public/lightroom.
   Each download is put together here with this Elevate's address and a key of its own, so there is nothing to type in Lightroom. */
const LRP = { d: null }, LR_FILES = ['Info.lua', 'Service.lua', 'Api.lua', 'Sizes.lua', 'Json.lua', 'sizes.ps1', 'icon.png'];
// A plain zip of a few small files, with nothing squeezed.
function lrZip(files) {
  const enc = new TextEncoder(), out = [], dir = []; let at = 0; const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const rec = (sig, nums) => { const b = new DataView(new ArrayBuffer(4 + nums.reduce((n, x) => n + x[0], 0))); b.setUint32(0, sig, true); let o = 4; nums.forEach(([s, v]) => { if (s === 2) b.setUint16(o, v, true); else b.setUint32(o, v >>> 0, true); o += s; }); return new Uint8Array(b.buffer); };
  files.forEach(([name, bytes]) => { const n = enc.encode(name), crc = (galCrcAdd(0xFFFFFFFF, bytes) ^ 0xFFFFFFFF) >>> 0, same = [[2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, bytes.length], [4, bytes.length], [2, n.length], [2, 0]];
    dir.push(rec(0x02014b50, [[2, 20], [2, 20]].concat(same, [[2, 0], [2, 0], [2, 0], [4, 0], [4, at]])), n); const head = rec(0x04034b50, [[2, 20]].concat(same)); out.push(head, n, bytes); at += head.length + n.length + bytes.length; });
  const size = dir.reduce((n, x) => n + x.length, 0); return new Blob(out.concat(dir, [rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])]), { type: 'application/zip' });
}
function lrWin() {
  const d = LRP.d, keys = d ? d.keys.filter(k => k.last) : [], step = (n, t, p) => `<li class="gs-step"><span class="gs-n" aria-hidden="true">${n}</span><div><b>${t}</b><p class="small muted">${p}</p></div></li>`;
  return `<div id="lr-win" class="stack"><p>Send photos from Lightroom Classic straight into a gallery. Edit a photo later and send it again, and it replaces the one your client sees.</p>
    <ol class="gs">${step(1, 'Download the add-on', 'It is already connected to your Elevate. Open the download to unzip it, then move the Elevate folder somewhere it can stay, such as Documents.')}${step(2, 'Add it to Lightroom Classic', 'Choose File, then Plug-in Manager, then Add. Pick the Elevate folder and press Done.')}${step(3, 'Send photos', 'Select your photos and choose File, then Export. At the top, set Export To to Elevate. Pick a gallery and press Export.')}</ol>
    <div class="row"><button type="button" class="btn primary" data-act="lr.get" id="lr-get">Download the add-on</button></div>
    <details><summary>Keep a gallery up to date</summary><div class="stack" style="margin-top:10px"><p class="small">In Lightroom, find Publish Services on the left and set up Elevate there. Right-click it and choose Create Gallery. Drag photos in and press Publish. When you edit one, Lightroom marks it, and Publish sends the new version.</p><p class="small muted">Taking a photo out of that gallery in Lightroom also takes it off your client's page the next time you press Publish.</p></div></details>
    <details><summary>Good to know</summary><div class="stack" style="margin-top:10px"><p class="small">It works with Lightroom Classic on a Mac or Windows computer. The other Lightroom, the one that keeps photos in Adobe's cloud, does not take add-ons. There, export to a folder and drag the photos into the gallery here.</p><p class="small">The download is for you only. Anyone who has it can add photos to your galleries. It cannot open your leads, emails or invoices.</p><p class="small">Films still go in here, not through Lightroom.</p></div></details>
    ${keys.length ? `<div class="stack tight"><b>In use</b><div class="list">${keys.map(k => `<div class="item"><div class="grow">${esc(k.label)}<div class="small muted">Last used ${fmtD(String(k.last).slice(0, 10))}</div></div><button type="button" class="btn sm ghost" data-act="lr.off" data-id="${esc(k.id)}">Turn off</button></div>`).join('')}</div></div>` : ''}</div>`;
}
const lrDraw = () => { const w = document.getElementById('lr-win'); if (w) w.outerHTML = lrWin(); };
ACT['lr.open'] = async () => { openModal('Upload from Lightroom', lrWin(), { wide: true, noFocus: true }); try { LRP.d = await api('GET', '/api/lightroom'); lrDraw(); } catch (e) { /* the steps still show */ } };
ACT['lr.off'] = async d => { try { const r = await api('DELETE', '/api/lightroom/key/' + d.id); LRP.d.keys = r.keys; lrDraw(); toast('Turned off. That copy can no longer send photos.'); } catch (e) { toast(e.message, 'bad'); } };
ACT['lr.get'] = async (d, el) => {
  if (LRP.busy) return; LRP.busy = true; if (el) el.disabled = true;
  try {
    const files = await Promise.all(LR_FILES.map(async f => { const r = await fetch('/lightroom/' + f, { cache: 'no-cache' }); if (!r.ok) throw new Error('The add-on did not download. Try again.'); return ['Elevate.lrplugin/' + f, new Uint8Array(await r.arrayBuffer())]; }));
    const pc = /Win/i.test(navigator.platform || navigator.userAgent) ? 'Windows' : /Mac/i.test(navigator.platform || navigator.userAgent) ? 'Mac' : 'Computer', { key } = await api('POST', '/api/lightroom/key', { label: `${pc}, added ${fmtD(today())}` });
    if (!/^[\w-]+$/.test(key)) throw new Error('The add-on did not download. Try again.');
    files.push(['Elevate.lrplugin/Connection.lua', new TextEncoder().encode(`-- Made for you by your Elevate. Keep this file to yourself.\nreturn { url = '${location.origin.replace(/[^\w.:/-]/g, '')}', key = '${key}' }\n`)]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(lrZip(files)); a.download = 'Elevate for Lightroom.zip'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); toast('Downloaded. Follow steps 2 and 3.');
  } catch (e) { toast(e.message, 'bad'); }
  LRP.busy = false; const b = document.getElementById('lr-get'); if (b) b.disabled = false;
};
/* Photos Lightroom could not finish. Their small copies are made here, with the gallery's watermark, when the gallery is open. */
async function lrFinish() {
  const g = GAL.cur; if (!g || LRP.fin) return; LRP.fin = true; let n = 0, bad = 0;
  try {
    const { items } = await api('GET', `/api/galleries/${g.id}/unfinished`); if (!items.length) return; toast(`Finishing ${items.length === 1 ? '1 photo' : items.length + ' photos'} from Lightroom. Keep this open.`); const mk = (g.design || {}).watermark || '', few = GAL.small;
    for (const it of items) { if (!GAL.cur || GAL.cur.id !== g.id) break; try {
      const r = await fetch(`/api/galleries/${g.id}/unfinished/${it.id}`, { credentials: 'same-origin' }); if (!r.ok) throw new Error('file'); const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'from-image' }), small = await galShrink(bmp, 560, 0.8), mid = await galShrink(bmp, few ? 2048 : 2400, few ? 0.82 : 0.86, mk), w = bmp.width, h = bmp.height; if (bmp.close) bmp.close();
      await galPut(g.id, it.id, 't', small, 'image/jpeg'); await galPut(g.id, it.id, 'm', mid, 'image/jpeg'); await api('POST', `/api/galleries/${g.id}/unfinished/${it.id}`, { rev: it.rev, w, h, crcM: await galCrc(mid) }); n++; } catch (e) { bad++; } }
    if (GAL.cur && GAL.cur.id === g.id && n) { await galFresh(); toast(bad ? `${n} finished. ${bad} did not work. Send ${bad === 1 ? 'it' : 'them'} again from Lightroom.` : 'Photos from Lightroom are ready'); }
  } catch (e) { /* tried again the next time it is opened */ } finally { LRP.fin = false; }
}
(() => { const open = ACT['gal.open']; ACT['gal.open'] = async d => { await open(d); lrFinish(); }; })();
