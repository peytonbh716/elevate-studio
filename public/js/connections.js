'use strict';
/* Integrations: the other tools a studio uses, one closed row each. Press a row to open it.
   The parts that talk to another company's servers only work in the hosted app (hosted.js supplies those forms). */
const cnHosted = () => HOSTED && typeof ME !== 'undefined' && ME && ME.config;
const cnRow = (id, title, line, tone, state, body) => { const open = V.cnOpen === id;
  return `<div class="card cn${open ? ' open' : ''}" id="cn-${id}"><button type="button" class="cn-head" data-act="cn.open" data-id="${id}" aria-expanded="${open}"><span class="cn-name"><b>${title}</b><span class="small muted">${line}</span></span>${state ? pill(state, tone) : ''}<span class="cn-chev" aria-hidden="true"></span></button>${open ? `<div class="cn-body">${body}</div>` : ''}</div>`; };
// The booking link: Calendly's instead of the Scheduler's. Works with only a pasted link, so a free Calendly account can use it too.
const cnCal = linked => { const k = S.settings.calendly || {}, types = (k.types || []).filter(t => calLinkOk(t.url));
  return `<form data-form="cn.cal" class="stack tight cn-sub">${chk('Use Calendly instead of the Elevate Scheduler', 'on', k.on, { id: 'cal-on' })}
    ${fld('Your Calendly link', 'url', k.url || '', { id: 'cal-url', attrs: 'placeholder="https://calendly.com/your-name" autocomplete="off"' })}
    ${types.length ? `<div class="row">${types.map(t => `<button type="button" class="btn sm ghost" data-act="cn.calPick" data-u="${esc(t.url)}">${esc(t.name)}</button>`).join('')}</div>` : ''}
    <div class="row"><button class="btn primary">Save</button>${linked ? '<button type="button" class="btn" data-act="h.calLinks">Get my links from Calendly</button>' : ''}</div>
    <p class="small muted">When this is on, the booking link in your emails and workflows is your Calendly link, and the Scheduler page is hidden.</p></form>`; };
FORM['cn.cal'] = v => { const url = String(v.url || '').trim(), k = S.settings.calendly || (S.settings.calendly = {});
  if (v.on && !calLinkOk(url)) return toast('Paste your Calendly link. It starts with https://calendly.com/', 'bad');
  k.on = !!v.on; k.url = calLinkOk(url) ? url : ''; commit(); toast(k.on ? 'Booking links now use Calendly' : 'Booking links use the Elevate Scheduler'); render(); };
ACT['cn.calPick'] = d => { const el = document.getElementById('f-cal-url'); if (el) el.value = d.u; };
// Claude and Composio: the two ways to connect everything else. The address is this CRM's own; Claude signs the owner in before it gets anything.
const cnAdd = (name, url) => 'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=' + encodeURIComponent(name) + '&connectorUrl=' + encodeURIComponent(url);
const cnAddr = (id, url) => `<div class="row nowrap" style="align-items:flex-end"><label class="field grow"><span>Address</span><input id="${id}" readonly value="${esc(url)}"></label><button type="button" class="btn" data-act="copy" data-from="${id}">Copy</button></div>`;
const cnAsk = list => `<div class="cn-ask"><b>Big things to ask</b><ul class="plain-list">${list.map(t => `<li>"${esc(t)}"</li>`).join('')}</ul></div>`;
const cnDo = (title, list) => `<div class="cn-ask"><b>${title}</b><ul class="plain-list">${list.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
// ChatGPT, Grok and any other assistant that can add a custom connector use the same address as Claude. Each one asks the owner first.
// What assistants changed with full control, newest first, so the owner can see it without asking.
const aiLog = () => { const lg = ((S.settings || {}).aiLog || []).slice(-8).reverse(); return lg.length ? `<div class="cn-ask" id="cn-ai-log"><b>Recent changes by assistants</b><ul class="plain-list">${lg.map(x => `<li>${esc(x.app)}: ${esc(x.what)} <span class="small muted">${esc(fmtD(String(x.at).slice(0, 10)))}</span></li>`).join('')}</ul></div>` : ''; };
const cnOthers = (h, cl) => { const url = (h ? PORTAL_BASE : 'https://your-crm-address') + '/mcp', list = (cl.list || []).filter(x => x.app !== 'Claude');
  return `<p>Elevate works with any assistant that can add a custom connector. Claude is the one it is tested with most. Whichever you connect, Elevate asks you first, and you choose full control, standard or read only.</p>
    ${h ? `${cnAddr('cn-ai-url', url)}
    <div class="cn-ask"><b>ChatGPT</b><ol class="howto"><li>On chatgpt.com, open <b>Plugins</b>, press <b>+</b>, then <b>Add custom MCP server</b>.</li><li>Paste the address. Elevate asks if you allow it. Press <b>Allow</b>.</li></ol><p class="small muted">ChatGPT only lets some plans change things through a connector. On other plans it can read but not act.</p></div>
    <div class="cn-ask"><b>Grok</b><ol class="howto"><li>Open grok.com/connectors, press <b>New Connector</b>, then <b>Custom</b>.</li><li>Paste the address. Elevate asks if you allow it. Tick the box, then press <b>Allow</b>.</li></ol></div>
    <div class="cn-ask" id="cn-ai-list"><b>Connected now</b>${list.length ? `<div class="list" style="margin-top:6px">${list.map(x => `<div class="item"><div class="grow"><b>${esc(x.app)}</b><div class="small muted">${x.mode === 'read' ? 'Read only' : x.mode === 'all' ? 'Full control' : 'Standard'}${x.since ? ' · since ' + esc(fmtD(String(x.since).slice(0, 10))) : ''}</div></div><button type="button" class="btn sm danger" data-act="h.aiOff" data-id="${esc(x.id)}" data-app="${esc(x.app)}">Disconnect</button></div>`).join('')}</div>` : '<p class="small muted">None yet.</p>'}</div>${aiLog()}` : '<div class="note">This connects once the CRM is on your own Cloudflare account.</div>'}`; };
const cnClaude = (h, cl) => { const url = (h ? PORTAL_BASE : 'https://your-crm-address') + '/mcp';
  return `<p>Connect the Claude app you already use and it runs Elevate alongside you. Say what you want in plain words and Claude does it. It uses your own Claude plan, so there is nothing extra to pay.</p>
    ${h ? `<div class="row"><a class="btn primary" href="${esc(cnAdd('Elevate', url))}" target="_blank" rel="noopener">Add Elevate to Claude</a>${cl.on ? '<button type="button" class="btn danger" data-act="h.claudeOff">Disconnect Claude</button>' : ''}</div>
    <ol class="howto" style="margin-top:12px"><li>Press the button. Claude opens with Elevate filled in. Press <b>Add</b>.</li><li>Press <b>Connect</b>. Elevate asks if you allow it. Press <b>Allow</b>.</li></ol>
    <details class="small" style="margin-top:10px"><summary>The button did not work</summary><div class="stack tight" style="margin-top:8px"><p>In Claude, open <b>Customize</b>, then <b>Connectors</b>. Press <b>+</b>, then <b>Add custom connector</b>, and paste this address.</p>${cnAddr('cn-claude-url', url)}</div></details>` : '<div class="note">This connects once the CRM is on your own Cloudflare account.</div>'}
    ${cnDo('What Claude can do', ['Answer anything about your business: leads, bookings, money owed, what needs doing today', 'Go through your whole pipeline and tell you who to follow up with, and what to say', 'Write and send emails to your clients from your own address, using your templates',  'Add leads, tasks and notes, and move people from stage to stage', 'Build complete workflows from one sentence: emails, questionnaires, tasks, stage changes and Meta events', 'Write contract templates and designed proposal templates, including one built from your website', 'Pick up jobs your workflows leave for it, such as researching a new lead', 'Work across your other apps in the same request, using whatever else your Claude is connected to', 'Run on a schedule you set in Claude, such as a report every Monday morning'])}
    ${cnAsk(['Go through every lead that has not booked. Tell me who has gone quiet for a week and add a follow-up task for each one.', 'Build my booking workflow: welcome email when the contract is signed, the questionnaire 60 days before the event, and a Purchase event to Meta on the first payment.', 'I just got off a call with Sam and Alex. Add a note with what we covered, send them a thank-you email with the next steps, and remind me to check in on Friday.', 'Give me a Monday report: new leads, calls this week, payments overdue and anything I have left hanging.', 'Look at my leads from the last 90 days by source and tell me where my bookings really come from.'])}`; };
// Composio: the studio's own Composio account links Elevate to other apps. Workflows can then act in them, and events can come back.
const cnComposio = (h, c) => {
  const intro = '<p>Composio links Elevate to more than 1,000 other apps: Zoom, Slack, QuickBooks, Google Sheets and many more. Connect it once, sign in to the apps you use, and your workflows can act in them.</p>';
  if (!h) return intro + '<div class="note">This connects once the CRM is on your own Cloudflare account.</div>';
  if (!c.composio) return intro + (typeof hostedConnect === 'function' ? hostedConnect('composio') : '') + '<p class="small muted" style="margin-top:10px">Composio is a separate company. It has a free plan; heavy use is paid, and cheap. <a href="https://composio.dev/pricing" target="_blank" rel="noopener">See their prices</a></p>';
  if (!CMP.apps && !CMP.busy) { CMP.busy = true; cmpLoad().then(() => { CMP.busy = false; if (V.route === 'connections') render(); }); }
  const apps = CMP.apps || [], zoom = apps.find(a => a.slug.toLowerCase() === 'zoom' && a.account);
  return `${intro}
    ${c.composioEvents ? '' : '<div class="note" style="margin-bottom:12px">Events coming in from apps are off for this Composio project, so the ready-made connections cannot be switched on. Workflow steps still work. If this project is already used by another tool, make a new Composio project for Elevate and connect with its key.</div>'}
    <div class="cn-sub" style="margin-top:0;border-top:0;padding-top:0"><b>Ready-made</b>
      <label class="check" style="margin-top:8px"><input type="checkbox" id="cmp-zoom" data-chg="h.cmpRecipe" data-id="zoom_recordings" ${c.composioZoom ? 'checked' : ''} ${c.composioZoom || (zoom && c.composioEvents) ? '' : 'disabled'}><span>Put Zoom recordings on the lead<small class="muted" style="display:block">When a Zoom cloud recording is ready, its link (and transcript, if Zoom made one) is added to the call that started at that time. ${zoom ? '' : 'Connect Zoom below first.'}</small></span></label></div>
    <div class="cn-sub"><b>Your apps</b>
      <form data-form="h.cmpFind" class="row nowrap" style="margin:8px 0 10px"><input class="inp grow" name="q" id="cmp-q" value="${esc(CMP.find || '')}" placeholder="Find an app" aria-label="Find an app"><button class="btn">Find</button></form>
      ${CMP.err ? `<div class="note">${esc(CMP.err)}</div>` : !CMP.apps ? '<p class="small muted">Loading apps…</p>' : apps.length ? `<div class="cn-apps">${apps.map(a => `<div class="cn-app">${a.logo ? `<img src="${esc(a.logo)}" alt="" loading="lazy">` : '<i></i>'}<span class="grow">${esc(a.name)}${a.easy || a.account ? '' : '<small class="muted" style="display:block">Needs setup in Composio first</small>'}</span>${a.account ? `<button type="button" class="btn sm ghost" data-act="h.cmpDrop" data-id="${esc(a.account)}">Disconnect</button>` : `<button type="button" class="btn sm" data-act="h.cmpLink" data-app="${esc(a.slug)}">Connect</button>`}</div>`).join('')}</div>` : '<p class="small muted">No apps match.</p>'}</div>
    <p class="small muted" style="margin-top:12px">To use a connected app: Tools, then Workflows, and add the step "Do something in another app".</p>
    <div class="row" style="margin-top:10px"><button type="button" class="btn danger" data-act="h.composioOff">Disconnect Composio</button></div>`; };
VIEWS.connections = () => {
  try { const back = sessionStorage.getItem('cn-open'); if (back) { sessionStorage.removeItem('cn-open'); V.cnOpen = back; } } catch (e) { /* coming back from an app's sign-in page: reopen the row it was started from */ }
  const h = cnHosted(), c = h ? ME.config : {}, on = v => (v ? 'Connected' : 'Not connected'), tone = v => (v ? 'good' : ''), form = name => (h && typeof hostedConnect === 'function' ? hostedConnect(name) : '<div class="note">This connects once the CRM is on your own Cloudflare account.</div>');
  const gmail = h ? !!c.gmail : ((S.settings || {}).email || {}).mode === 'gmail', cl = (h && ME.claude) || {}; if (h && !ME.claude && typeof claudeLoad === 'function') claudeLoad();
  return `<div class="page-head"><div><h1>Integrations</h1><p>Connect the tools you use. Email and card payments matter most. The rest is optional.</p></div></div>
  <div class="stack tight cn-list">
    <h2 class="cn-h">Start here</h2>
    ${cnRow('gmail', 'Gmail', 'Send email from your own address', tone(gmail), on(gmail), `<p>${gmail && c.gmailUser ? `Emails send from <b>${esc(c.gmailUser)}</b>.` : 'Emails to clients send from your Gmail address, and their replies show up in the project.'}</p><div class="row"><button class="btn sm" data-act="set.open" data-s="email">Open email settings</button></div>`)}
    ${typeof outlookRow === 'function' ? outlookRow() : ''}
    ${cnRow('pay', 'Card payments', 'Stripe, PayPal or Square', tone(c.stripe || c.paypal || c.square), h ? on(c.stripe || c.paypal || c.square) : '', `<p>Clients pay by card from their own page and the invoice marks itself paid. The money goes straight to your account.</p><div class="row"><button class="btn sm" data-act="set.open" data-s="payments">Open payment settings</button></div>`)}
    ${cnRow('calendar', 'Calendar', 'Google, Apple or Outlook', '', '', `<p>See your CRM dates in Google, Apple or Outlook calendar.</p><div class="row"><button class="btn sm" data-act="set.open" data-s="calendar">Open calendar settings</button></div>`)}
    <h2 class="cn-h">Talk to clients</h2>
    ${typeof textRow === 'function' ? textRow() : cnRow('text', 'Text messages', 'Not built in yet', '', '', `<p>Texting is not built in yet. The lowest-cost way to add it is <b>Twilio</b>, which charges per text (around a cent each) and has no monthly plan. US carriers ask businesses to register once before automated texts go out.</p><div class="row"><a class="btn sm" href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener">Open a Twilio account</a><a class="btn sm ghost" href="https://www.twilio.com/en-us/sms/pricing/us" target="_blank" rel="noopener">See current prices</a></div>`)}
    ${typeof igRow === 'function' ? igRow() : ''}
    ${cnRow('calendly', 'Calendly', 'Bookings show up here', tone(c.calendly), on(c.calendly), `<p>Bookings and cancellations in Calendly show up here, and the lead moves to "Call booked".</p>${form('calendly')}${cnCal(h && c.calendly)}`)}
    <h2 class="cn-h">Ads</h2>
    ${cnRow('meta', 'Meta ads', 'Send Lead, Schedule and Purchase events', tone(c.meta), on(c.meta), `<p>Workflows send these events to Meta, so your ads learn from real bookings.</p>${form('meta')}`)}
    ${cnRow('tags', 'Google tag and Meta Pixel', 'Count visits and leads from your forms and website', tone(tagsOn()), on(tagsOn()), tagsForm())}
    <h2 class="cn-h">Assistants and other apps</h2>
    ${cnRow('claude', 'Claude', 'Your CRM manager. Ask for anything in plain words', tone(cl.on), h ? (cl.loading ? '' : on(cl.on)) : '', cnClaude(h, cl))}
    ${cnRow('ai', 'Other assistants', 'ChatGPT, Grok and others, through the same connection', tone((cl.list || []).some(x => x.app !== 'Claude')), h && (cl.list || []).some(x => x.app !== 'Claude') ? on(true) : '', cnOthers(h, cl))}
    ${cnRow('composio', 'Composio', 'Connect Elevate to 1,000+ other apps', tone(c.composio), h ? on(c.composio) : '', V.cnOpen === 'composio' ? cnComposio(h, c) : '')}
  </div>`;
};
ACT['cn.open'] = d => { V.cnOpen = V.cnOpen === d.id ? '' : d.id; render(); };
