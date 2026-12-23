/* Notifications on this phone or computer.
   The device subscribes with its own maker's notification service and gives the CRM the address (see "notifications" in src/worker.js).
   On an iPhone or iPad this only works after the CRM is added to the Home Screen and opened from that icon. */
const PUSH = { reg: null, key: null, sub: null, state: 'checking' };   // checking, unsupported, ios, blocked, off, on
const pushIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const pushCan = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushBytes = s => { const p = String(s).replace(/-/g, '+').replace(/_/g, '/'), raw = atob(p + '==='.slice((p.length + 3) % 4)); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
const pushSame = (buf, key) => { if (!buf) return false; const a = new Uint8Array(buf), b = pushBytes(key); return a.length === b.length && a.every((x, i) => x === b[i]); };
const pushShow = () => { if (V.route === 'studio-settings' && V.set === 'email' && !document.querySelector('.modal') && !(document.activeElement && (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || document.activeElement.isContentEditable))) render(); };   // never redraw under someone who is typing
// Called once when the app opens. A device that is already on tells the server again, so a new sign-in keeps its notifications.
async function pushInit() {
  if (typeof ME === 'undefined' || !ME || !ME.user || ME.user.role === 'crew') return;
  if (!pushCan()) { PUSH.state = pushIOS() ? 'ios' : 'unsupported'; return pushShow(); }
  try {
    PUSH.reg = await navigator.serviceWorker.register('/sw.js'); PUSH.sub = await PUSH.reg.pushManager.getSubscription();
    if (PUSH.sub) {
      await pushKey();
      if (Notification.permission !== 'granted' || !pushSame(PUSH.sub.options && PUSH.sub.options.applicationServerKey, PUSH.key)) { await PUSH.sub.unsubscribe().catch(() => { }); PUSH.sub = null; }
      else api('POST', '/api/push/subscribe', PUSH.sub.toJSON()).catch(() => { });
    }
    PUSH.state = Notification.permission === 'denied' ? 'blocked' : PUSH.sub ? 'on' : 'off';
  } catch (e) { PUSH.state = 'unsupported'; }
  pushShow();
}
async function pushKey() { if (!PUSH.key) PUSH.key = (await api('GET', '/api/push/key')).key; return PUSH.key; }
// The part of Settings, Email and notifications, that turns them on for this device.
function pushCard() {
  if (PUSH.state === 'off' && !PUSH.key) pushKey().catch(() => { });   // fetched ahead, so the tap below can ask for permission straight away
  const body = {
    checking: '<p class="small muted">Checking this device.</p>',
    unsupported: '<p class="small muted">This browser cannot show notifications.</p>',
    ios: `<ol class="howto"><li>Tap Share, then <b>Add to Home Screen</b>.</li><li>Open the CRM from the new icon and sign in.</li><li>Come back to this page and turn notifications on.</li></ol>`,
    blocked: '<p class="small muted">Notifications are blocked for the CRM on this device. Allow them in the device settings, then come back.</p>',
    off: '<button type="button" class="btn primary" data-act="push.on">Turn on notifications</button>',
    on: '<div class="row"><span class="pill good">On for this device</span><span class="grow"></span><button type="button" class="btn" data-act="push.test">Send a test</button><button type="button" class="btn" data-act="push.off">Turn off</button></div>'
  }[PUSH.state] || '';
  return `<div id="push-box" style="margin-top:16px;padding-top:14px;border-top:1px solid var(--line)"><h3 style="margin-bottom:8px">On this phone or computer</h3>${body}</div>`;
}
ACT['push.on'] = () => {
  if (!PUSH.reg || !PUSH.key) return toast('Still getting ready. Try again in a moment.', 'bad');
  // The permission question must come straight from this tap, so nothing is waited for before it.
  Notification.requestPermission().then(async perm => {
    if (perm !== 'granted') { PUSH.state = perm === 'denied' ? 'blocked' : 'off'; return pushShow(); }
    try {
      await navigator.serviceWorker.ready;
      PUSH.sub = await PUSH.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushBytes(PUSH.key) });
      await api('POST', '/api/push/subscribe', PUSH.sub.toJSON()); PUSH.state = 'on'; toast('Notifications are on for this device');
    } catch (e) { if (PUSH.sub) { await PUSH.sub.unsubscribe().catch(() => { }); PUSH.sub = null; } toast('Could not turn on notifications. ' + (e.message || ''), 'bad'); }
    pushShow();
  });
};
ACT['push.off'] = async () => {
  try { if (PUSH.sub) { await api('POST', '/api/push/unsubscribe', { endpoint: PUSH.sub.endpoint }); await PUSH.sub.unsubscribe(); } } catch (e) { }
  PUSH.sub = null; PUSH.state = 'off'; toast('Notifications are off for this device'); pushShow();
};
/* The test says what happened, step by step: refused by the notification service, never arrived, or arrived but this computer is not showing it.
   A device whose address went stale (a new browser profile, cleared data) signs up again by itself, once. */
ACT['push.test'] = async (d, el) => { if (el) { el.disabled = true; el.textContent = 'Sending…'; } const mac = /Mac/.test(navigator.platform), where = mac ? 'System Settings, Notifications, then your browser' : /Win/.test(navigator.platform) ? 'Settings, System, Notifications, then your browser' : 'your device settings, Notifications, then this app'; let got = false; const hear = e => { if (e.data && e.data.crmPush) got = true; };
  navigator.serviceWorker.addEventListener('message', hear);
  try { try { await api('POST', '/api/push/test', {}); } catch (e) { if (!PUSH.reg || !PUSH.key || Notification.permission !== 'granted') throw e; if (PUSH.sub) await PUSH.sub.unsubscribe().catch(() => { }); PUSH.sub = await PUSH.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushBytes(PUSH.key) }); await api('POST', '/api/push/subscribe', PUSH.sub.toJSON()); await api('POST', '/api/push/test', {}); }
    for (let i = 0; i < 24 && !got; i++) await new Promise(r => setTimeout(r, 500));
    openModal(got ? 'It arrived' : 'It was sent, but has not arrived', got ? `<div class="stack"><p>This device got the test. You should have seen a notification just now.</p><p class="small muted">Saw nothing? The device is hiding them. Turn them on in ${where}, and check that Do Not Disturb or Focus is off.</p></div>` : `<div class="stack"><p>The notification service took the test, but it did not reach this browser within 12 seconds.</p><ol class="howto"><li>Check that Do Not Disturb or Focus is off, and that notifications are allowed in ${where}.</li><li>Press Turn off, then Turn on notifications, and test again.</li><li>A VPN, a work network or a private window can block notifications. Try without it.</li></ol></div>`, { noFocus: true }); }
  catch (e) { toast(e.message, 'bad'); } finally { navigator.serviceWorker.removeEventListener('message', hear); if (el && el.isConnected) { el.disabled = false; el.textContent = 'Send a test'; } } };
// Signing out on this device stops its notifications.
{ const out = ACT['h.logout']; ACT['h.logout'] = async () => { try { if (PUSH.sub) await PUSH.sub.unsubscribe(); } catch (e) { } return out(); }; }
// Tapping a notification while the CRM is open goes to the page it is about.
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { const u = e.data && e.data.crmOpen; if (typeof u === 'string' && u.indexOf('/app#') === 0) location.hash = u.slice(5); });
