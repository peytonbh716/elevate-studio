// Sets a new password when someone is locked out. Run on the computer that deploys the CRM:
//   node scripts/reset-password.mjs you@yourstudio.com "your new password"
// It prints one command. Run that command and the new password works straight away.
// The command also turns off 2-step sign-in for that person and signs them out everywhere, so a lost phone cannot lock them out.
// They can turn 2-step sign-in back on in Settings, then Security.
const [email, pw] = process.argv.slice(2);
if (!email || !pw || pw.length < 10) { console.error('Use: node scripts/reset-password.mjs EMAIL "NEW PASSWORD" (at least 10 characters)'); process.exit(1); }
if (!/^[^@\s']+@[^@\s']+\.[^@\s']+$/.test(email)) { console.error('That does not look like an email address.'); process.exit(1); }
const salt = crypto.getRandomValues(new Uint8Array(16)), b64 = b => Buffer.from(b).toString('base64url');
const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
const stored = `pbkdf2$100000$${b64(salt)}$${b64(hash)}`;
// The database's name is whatever this folder's wrangler.jsonc says (older installs: wedding-studio-crm).
let db = 'elevate'; try { const m = /"database_name"\s*:\s*"([A-Za-z0-9_-]{1,64})"/.exec((await import('node:fs')).readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8')); if (m) db = m[1]; } catch (e) { /* no file: use the usual name */ }
console.log('\nRun this command:\n');
console.log(`npx wrangler d1 execute ${db} --remote --command "update users set pass='${stored}', totp='', totp_on=0, totp_step=0, recovery='' where email='${email.toLowerCase()}'; delete from sessions where user_id in (select id from users where email='${email.toLowerCase()}'); delete from push_subs where user_id in (select id from users where email='${email.toLowerCase()}'); delete from oauth_tokens where user_id in (select id from users where email='${email.toLowerCase()}'); delete from lr_keys where user_id in (select id from users where email='${email.toLowerCase()}'); delete from attempts where key like 'e:${email.toLowerCase()}%'"\n`);
