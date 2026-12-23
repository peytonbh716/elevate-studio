/* The studio's own website, drawn here from what the studio typed on the Website page. It is content only: every word is
   escaped, photos can only be ones the studio uploaded to this CRM, and no code a studio typed ever runs on the page.
   The site answers at /s/<studio> and, once a domain is attached, at that domain's front page. */
import { moreTemplates } from './site-templates.js';
import { drawCanvas, col, fontOk, canvasFonts, sitePalette } from './canvas.js';
export const SITE_SQL2 = [`alter table site_domains add column live integer not null default 0`];
export const SITE_SQL = [`create table if not exists site_domains(host text primary key, studio_id text not null, created_at text not null)`];
export const TEMPLATES = { editorial: 'Editorial', cinema: 'Cinema', airy: 'Airy', wild: 'Wild', mono: 'Mono', ivory: 'Ivory', noir: 'Noir', sand: 'Sand', sea: 'Sea', pop: 'Pop', dusk: 'Dusk', atelier: 'Atelier', reel: 'Reel', sunday: 'Sunday', summit: 'Summit', afterparty: 'After party' };
const NEW6 = {};   // the twenty in src/site-templates.js: looks with a second stylesheet, site6.css
const NEW5 = { atelier: 1, reel: 1, sunday: 1, summit: 1, afterparty: 1 };   // these five have their own stylesheet (site5.css)
const FONTS = {
  editorial: 'family=Fraunces:opsz,wght@9..144,300..600&family=Figtree:wght@400..600',
  cinema: 'family=Syne:wght@500..800&family=DM+Sans:opsz,wght@9..40,400..600',
  airy: 'family=Instrument+Serif:ital@0;1&family=Manrope:wght@400..600',
  wild: 'family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Public+Sans:wght@400..600',
  mono: 'family=Hanken+Grotesk:wght@300..700',
  ivory: 'family=Cormorant+Garamond:ital,wght@0,400..600;1,400..600&family=Jost:wght@400..600',
  noir: 'family=Anton&family=Archivo:wght@400..700',
  sand: 'family=DM+Serif+Display:ital@0;1&family=Nunito+Sans:opsz,wght@6..12,400..700',
  sea: 'family=Playfair+Display:ital,wght@0,400..700;1,400..700&family=Work+Sans:wght@400..600',
  pop: 'family=Unbounded:wght@500..800&family=Space+Grotesk:wght@400..600',
  dusk: 'family=Gloock&family=Outfit:wght@300..600',
  // The five designed templates. Where a look uses a width axis it asks twice: a plain request first, then one with the axis, so a
  // refused second request still leaves the family loaded.
  atelier: ['family=Bodoni+Moda:ital,wght@0,400..900;1,400..900&family=Hanken+Grotesk:wght@300..700'],
  reel: ['family=Big+Shoulders+Display:wght@400..900&family=Instrument+Sans:wght@400..700'],
  sunday: ['family=Fraunces:ital,opsz,wght,SOFT@0,9..144,300..700,100;1,9..144,300..700,100&family=Figtree:wght@400..700&family=Caveat:wght@400..700'],
  summit: ['family=Bricolage+Grotesque:opsz,wght@12..96,400..800&family=Public+Sans:wght@400..700', 'family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,400..800'],
  afterparty: ['family=Archivo:wght@400..900&family=Space+Grotesk:wght@400..700', 'family=Archivo:wdth,wght@62..125,400..900']
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cut = (v, n) => String(v == null ? '' : v).replace(/[\x00-\x08\x0b-\x1f]+/g, ' ').trim().slice(0, n);
const para = (t, n) => cut(t, n).split(/\n{2,}/).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
let demoOk = false;   // true only while the owner's preview is drawn: sample pictures and clips are then allowed, never on the public page
const img = v => { const u = String((v && v.url) || v || ''); return /^\/api\/public\/asset\/[\w.-]{10,120}$/.test(u) || (demoOk && /^\/site-demo\/[pc]\d\d\.jpg$/.test(u)) ? { url: u, w: Math.max(1, Math.min(9000, Number(v && v.w) || 3)), h: Math.max(1, Math.min(9000, Number(v && v.h) || 2)) } : null; };
const pic = (v, cls, alt, eager) => { const i = img(v); return i ? `<img class="${cls || ''}" src="${i.url}" width="${i.w}" height="${i.h}" alt="${esc(alt || '')}"${eager ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>` : ''; };
// A film link becomes a player from YouTube or Vimeo, the only two places a film may come from.
const film = u => { u = String(u || ''); let m = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,20})/.exec(u); if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1]; m = /vimeo\.com\/(?:video\/)?(\d{5,14})/.exec(u); return m ? 'https://player.vimeo.com/video/' + m[1] + '?dnt=1' : ''; };
const social = u => { u = cut(u, 200); return /^https:\/\/(www\.)?(instagram|facebook|tiktok|youtube|pinterest|vimeo)\.com\/[\w@./-]{1,150}$/.test(u) ? u : ''; };
export const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; media-src 'self'; frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

/* Sample words and stand-in pictures. They are shown only to the owner, in the builder's preview, wherever a part of the
   site is still empty, so a new site looks finished from the first minute. They are never sent to a visitor: the public
   page leaves an empty part out. The words are written plainly on purpose (who, where, what, for whom) as a pattern to
   rewrite in the owner's own voice, not as copy to keep. */
const SAMPLE = {
  editorial: { headline: 'Wedding photos for people who would rather be at the party', sub: 'I photograph weddings in your city and wherever you are getting married. You have fun. I make sure you remember it.', words: 'Weddings, Elopements, Engagements', about: { title: 'Hi, I am your name', text: 'Say it the way you would say it over coffee. Where you live, how long you have done this, and what a wedding day with you is like.\n\nTwo or three short lines beat a long story.' } },
  cinema: { headline: 'Wedding films you will actually rewatch', sub: 'Full-day coverage, both of you on a mic, and your film in eight weeks. Based in your city.', words: 'Wedding films, Highlight films, Full ceremony', about: { title: 'The person behind the camera', text: 'Tell couples who is showing up on the day. A short video of you talking works even better than words here.\n\nKeep it to a few lines.' } },
  airy: { headline: 'Calm, honest wedding photos in your city', sub: 'No shot lists and no awkward posing. I stay close, keep things easy, and photograph what happens.', words: 'Weddings, Elopements, Families', about: { title: 'Nice to meet you', text: 'Write this like a note to a friend. Who you are, where you are, and what couples say about working with you.\n\nShort is good.' } },
  wild: { headline: 'You are eloping. I take the photos. Let us go.', sub: 'Elopements and small weddings in the mountains near your city, for two people up to thirty.', words: 'Elopements, Small weddings, Adventure sessions', about: { title: 'I will hike anywhere', text: 'Say plainly what you do and who it is for. Where you are based, how far you travel, and what a day out with you is like.\n\nA few lines is plenty.' } },
  mono: { headline: 'Wedding photography in your city, for couples who care about the photos', sub: 'Ten years, two hundred weddings, one photographer from the first email to the final gallery.', words: 'Weddings, Editorials, Portraits', about: { title: 'About', text: 'Who you are, where you work, and why couples pick you over the next tab they have open.\n\nKeep it short. People skim.' } }
};
const SAMPLE_ALL = { place: 'Your city, State', pointsTitle: 'Why couples book me', points: [{ t: 'You get me, not a team', d: 'I answer every email and I am the one who shows up.' }, { t: 'Photos in six weeks', d: 'A preview within three days, the full gallery in six weeks.' }, { t: 'No stiff posing', d: 'I give easy direction, then get out of the way.' }],
  reviews: [{ name: 'A couple you photographed', text: 'Paste a real review here. Short ones that say why they picked you work best.' }, { name: 'Another couple', text: 'Use their words exactly as they wrote them.' }],
  faq: [{ q: 'Do you travel?', a: 'Say where you go and whether travel costs extra.' }, { q: 'How do we book?', a: 'Fill out the form below. I reply within a day, we talk, and a signed agreement and first payment hold your date.' }, { q: 'When do we get our photos?', a: 'Give a real number of weeks.' }] };
const TONES = { editorial: ['#dfe5e8', '#9aa7b0', '#4a1f3d', '#10161c'], cinema: ['#222a3c', '#0f1420', '#ffb35c', '#f4efe6'], airy: ['#eef1ea', '#c3cfc0', '#5f7a63', '#2a2e29'], wild: ['#2f5a4b', '#12261f', '#9fd0e6', '#ece6d6'], mono: ['#ececec', '#a9a9a9', '#111111', '#0a0a0a'] };
// A stand-in picture drawn in the look's own colors: a sky, a low sun and two ridgelines. It is a data: image, so nothing is fetched.
function demoPic(t, i, w, h) { const c = TONES[t] || TONES.mono, sx = 18 + (i * 29) % 64, sy = 22 + (i * 17) % 30, r1 = 46 + (i * 13) % 22, r2 = 60 + (i * 7) % 18;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${Math.round(100 * h / w)}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="${i % 2 ? 1 : 0}" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs><rect width="100" height="200" fill="url(#g)"/><circle cx="${sx}" cy="${sy}" r="${9 + i % 5}" fill="${c[2]}" opacity=".5"/><path d="M0 ${r1} L${20 + i % 9} ${r1 - 12} L${44 + i % 13} ${r1 + 3} L${68 - i % 7} ${r1 - 16} L100 ${r1 - 2} L100 200 L0 200Z" fill="${c[3]}" opacity=".16"/><path d="M0 ${r2 + 8} L${28 - i % 6} ${r2 - 4} L${55 + i % 11} ${r2 + 9} L${80 + i % 5} ${r2 - 2} L100 ${r2 + 6} L100 200 L0 200Z" fill="${c[3]}" opacity=".26"/></svg>`;
  return { url: 'data:image/svg+xml,' + encodeURIComponent(svg), w, h }; }
const demoTag = (p, cls, eager) => `<img class="${cls || ''}" src="${p.url}" width="${p.w}" height="${p.h}" alt=""${eager ? '' : ' loading="lazy"'}>`;

// The template pictures and clips (public/site-demo): the product owner's own work, shown to studios as stand-ins while they build.
const DP = n => ({ url: '/site-demo/p' + String(n).padStart(2, '0') + '.jpg', w: [0, 4, 12, 34, 35, 37, 40].includes(n) ? 1500 : 1000, h: [0, 4, 12, 34, 35, 37, 40].includes(n) ? 1000 : 1500 });
const DSET = { editorial: [3, 6, 33, 2, 36, 8, 38, 41, 44], cinema: [12, 21, 19, 26, 13, 22, 15, 27, 18], airy: [44, 8, 7, 41, 3, 2, 43, 33, 36], wild: [21, 12, 22, 19, 26, 27, 2, 18, 15], mono: [0, 1, 5, 35, 45, 39, 24, 40, 28], ivory: [6, 3, 36, 33, 2, 8, 7, 38, 34], noir: [39, 28, 24, 13, 31, 32, 45, 1, 40], sand: [37, 41, 43, 44, 3, 38, 33, 8, 34], sea: [44, 7, 8, 19, 15, 12, 2, 18, 6], pop: [37, 33, 41, 38, 43, 36, 3, 34, 5], dusk: [7, 8, 36, 38, 3, 26, 27, 2, 12] };
// What an empty block shows in the preview when the site was not started from a template (or the template says nothing for it).
function DEF(type, t, SM) { const ps = DSET[t] || DSET.editorial;
  return ({ hero: { headline: SM.headline, sub: SM.sub, image: DP(ps[0]), clip: '/site-demo/c17.mp4' }, band: { words: SM.words }, work: { photos: ps.map(DP) }, stories: { items: [{ title: 'Ava & Ryan', place: 'A venue name, city', image: DP(ps[1]) }, { title: 'Maya & Daniel', place: 'A venue name, city', image: DP(ps[2]) }, { title: 'Chloe & Ben', place: 'A venue name, city', image: DP(ps[3]) }] },
    films: { items: [{ clip: '/site-demo/c18.mp4', title: 'A beach wedding with forty guests. Add your YouTube or Vimeo link.' }, { clip: '/site-demo/c19.mp4', title: 'Say what kind of day it was, so people press play.' }] }, reel: { clip: '/site-demo/c17.mp4', title: 'Watch a wedding' }, points: { items: SAMPLE_ALL.points }, steps: { items: [{ t: 'Send your date', d: 'Fill out the form. I reply within a day.' }, { t: 'We talk', d: 'A short call to hear your plans and answer questions.' }, { t: 'You book', d: 'A signed agreement and first payment hold your date.' }] },
    stats: { items: [{ n: '10', l: 'years photographing weddings' }, { n: '200+', l: 'weddings' }, { n: '14', l: 'states' }] }, press: { names: 'The Knot, Brides, Junebug Weddings, Style Me Pretty' }, about: { title: SM.about.title, text: SM.about.text, image: DP(ps[4]) }, reviews: { items: SAMPLE_ALL.reviews }, faq: { items: SAMPLE_ALL.faq },
    text: { title: 'A headline that says one thing', text: 'A few plain lines. Say it the way you would say it out loud.' }, photo: { image: DP(ps[5]) } })[type] || {}; }
Object.assign(SAMPLE, {
  ivory: { headline: 'Wedding photographs that still look good in thirty years', sub: 'Photographing weddings in your city and abroad since 2015.', words: 'Weddings, Destination, Editorial', about: { title: 'About', text: 'Who you are, where you work, and what a day with you is like. Two or three short lines.' } },
  noir: { headline: 'Loud weddings. Honest photos.', sub: 'For couples who would rather dance than pose. Based in your city.', words: 'Weddings, Parties, Elopements', about: { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how you work, and why couples pick you.' } },
  sand: { headline: 'Relaxed wedding photos for people who feel awkward in photos', sub: 'I keep it easy, keep it moving, and keep you laughing. Based in your city.', words: 'Weddings, Elopements, Engagements', about: { title: 'Hey, I am your name', text: 'Write this like a text to a friend. Who you are, where you are, and what couples say about you.' } },
  sea: { headline: 'Coastal weddings, photographed the way they felt', sub: 'Your city and anywhere with salt in the air.', words: 'Weddings, Elopements, Destination', about: { title: 'Nice to meet you', text: 'A few plain lines about you, where you work, and what the day is like with you there.' } },
  pop: { headline: 'Not your mother\'s wedding photos', sub: 'Color, flash and a dance floor that does not quit. Based in your city.', words: 'Weddings, Parties, City Hall', about: { title: 'The one with the camera', text: 'Tell them who is showing up. Keep it short and sound like yourself.' } },
  dusk: { headline: 'Photo and film, one team, the whole story', sub: 'We photograph and film weddings together, so nothing is missed and nobody is in the way. Based in your city.', words: 'Photo, Film, Both', about: { title: 'The two of us', text: 'Who you are, how you work together on the day, and where you are based.' } }
});
Object.assign(SAMPLE, { atelier: { headline: 'Quietly beautiful wedding photographs', sub: 'Considered, unhurried photography for couples who care how it all looked and how it all felt.', words: 'Weddings, Celebrations, Portraits', about: { title: 'A note from your name', text: 'A few lines about who you are and how you work. Keep it short and say it the way you would say it out loud.' } },
  reel: { headline: 'Wedding films that sound like you', sub: 'Real audio, honest moments and none of the cheese.', words: 'Vows, Toasts, First looks, The whole day', about: { title: 'Who is behind the camera', text: 'Tell couples who is showing up on the day, and why you stay out of the way.' } },
  sunday: { headline: 'Wedding photos that feel like a really good Sunday', sub: 'Easy, unposed and full of the people you love.', words: 'Weddings, Elopements, Families', about: { title: 'Hey, I am your name', text: 'Write this like a text to a friend. Who you are, where you are, and what a wedding day with you is like.' } },
  summit: { headline: 'Elope somewhere that takes your breath away', sub: 'I help you plan the day, find the place and photograph all of it.', words: 'Elopements, Small weddings, Adventure sessions', about: { title: 'Your photographer and trail guide', text: 'Say plainly what you do and who it is for. Where you are based and how far you travel.' } },
  afterparty: { headline: 'Weddings that turn into a party', sub: 'Flash, movement and the photos your friends will actually repost.', words: 'First kisses, Bad dancing, Last call', about: { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how you work, and why couples pick you.' } } });
Object.assign(DSET, { atelier: [6, 3, 33, 2, 36, 8, 7, 38, 34], reel: [38, 8, 7, 3, 36, 44, 2, 5, 33], sunday: [41, 3, 44, 38, 43, 5, 33, 8, 37], summit: [21, 19, 26, 2, 13, 18, 22, 12, 15], afterparty: [37, 39, 28, 24, 32, 31, 45, 1, 40] });
// Fully built starting points. A template is a look, pages, the blocks on each page in order, each block's layout, and sample
// content for the preview. Taking one copies the pages and blocks (not the samples) into the owner's draft. Nobody has to use one.
const B = (id, type, v, s, c) => ({ id, type, v: v || '', s: s || {}, c: c || {} }), CP = (n, w, h) => ({ url: '/site-demo/c' + String(n).padStart(2, '0') + '.jpg', w: w || 1280, h: h || 540 }), CL = n => '/site-demo/c' + String(n).padStart(2, '0') + '.mp4', ST = (a, b, c) => [{ title: a[0], place: a[1], image: DP(a[2]) }, { title: b[0], place: b[1], image: DP(b[2]) }, { title: c[0], place: c[1], image: DP(c[2]) }], CONTACT = B('contact', 'contact');
export const TPL = {
  atelier: { name: 'Atelier', note: 'Luxury and editorial. A collage opening, weddings listed like a magazine index, and investment as a quiet list.', look: 'atelier', pages: [
    { slug: '', title: 'Home', blocks: [
      B('hero', 'hero', 'collage', { image: DP(6), images: [DP(3), DP(34)], meta: 'Weddings and celebrations, At home and abroad, A limited number each year' }, { headline: 'Quietly beautiful wedding photographs', sub: 'Considered, unhurried photography for couples who care how it all looked and how it all felt.', button: 'Inquire' }),
      B('press', 'press', 'line', { names: 'Vogue, Brides, Martha Stewart Weddings, Over The Moon' }, { title: 'As seen in' }),
      B('belief', 'text', 'statement', {}, { title: 'A wedding is not a photo shoot.', text: 'It is one day with the people you love most, and it goes quickly. I work quietly and stay close, so you can be in it instead of performing it. The photographs come from what really happened.', button: 'The experience', link: 'experience' }),
      B('stories', 'stories', 'index', { items: [{ title: 'Ava & Ryan', place: 'The Ashcombe Estate', image: DP(33), text: 'A candlelit ceremony, a brass band, and a dress that needed two people to carry.' }, { title: 'Maya & Daniel', place: 'Fernwood House', image: DP(6), text: 'Fog all morning. They got married in it anyway, and it was perfect.' }, { title: 'Chloe & Ben', place: 'Hollow Creek Falls', image: DP(2), text: 'Forty guests, one long table, and a first dance by the water.' }, { title: 'Emma & Jack', place: 'The Old Cloister', image: DP(36), text: 'A weekend with every person they love under one roof.' }] }, { kick: 'Portfolio', title: 'Selected weddings', intro: 'A few recent celebrations, each one told from the first look to the last dance.' }),
      B('work', 'work', 'collage', { photos: [3, 36, 35, 7, 5, 38, 34, 8].map(DP) }, { title: 'In frame' }),
      B('about', 'about', 'letter', { title: 'A note from your name', text: 'I have photographed weddings for ten years, from mountain estates to city halls.\n\nI believe the best photographs happen when you forget I am there. So I plan carefully, keep the timeline calm, and step in only when it helps.\n\nYou will hear from me, not an assistant, from the first email to the day your gallery arrives.', image: DP(8), sign: 'Your name' }, { kick: 'The photographer' }),
      B('words', 'reviews', 'photo', { image: DP(7), items: [{ text: 'We look at our photographs every single week. They feel exactly like the day did.', name: 'Ava & Ryan' }] }, { title: 'Kind words' }),
      B('collections', 'packs', 'list', {}, { kick: 'Investment', title: 'Collections', intro: 'Every collection includes a planning call, a timeline review and a private online gallery.' }),
      B('close', 'cta', 'full', { image: DP(2) }, { title: 'Now booking a limited number of weddings', text: 'Tell me about your plans and I will reply personally.', button: 'Inquire' }),
      B('contact', 'contact', 'photo', { image: DP(35) }, { title: 'Begin here', text: 'Share your date, your venue and anything you are dreaming up. I read every note myself.' })] },
    { slug: 'portfolio', title: 'Portfolio', blocks: [
      B('f1', 'text', 'pagehead', {}, { title: 'Portfolio', text: 'Real weddings, start to finish. No styled shoots and no models.' }),
      B('f2', 'stories', 'index', { items: [{ title: 'Ava & Ryan', place: 'The Ashcombe Estate', image: DP(33), text: 'A candlelit ceremony, a brass band, and a dress that needed two people to carry.' }, { title: 'Maya & Daniel', place: 'Fernwood House', image: DP(6), text: 'Fog all morning. They got married in it anyway.' }, { title: 'Chloe & Ben', place: 'Hollow Creek Falls', image: DP(2), text: 'Forty guests, one long table, and a first dance by the water.' }] }, { title: 'Weddings' }),
      B('f3', 'work', 'collage', { photos: [5, 34, 7, 3, 38, 36, 8, 35, 2, 33].map(DP) }, { title: 'Frames' }),
      B('f4', 'cta', 'full', { image: DP(7) }, { title: 'Yours could be next', button: 'Inquire' })] },
    { slug: 'experience', title: 'Experience', blocks: [
      B('e1', 'text', 'pagehead', {}, { title: 'The experience', text: 'What working together looks like, from the first note to the finished gallery.' }),
      B('e2', 'steps', 'rows', {}, { title: 'How it unfolds', items: [{ t: 'Inquire', d: 'Tell me your date and your plans. I reply personally and we set up a call.' }, { t: 'Plan', d: 'We build the timeline together so the light, the travel and the family photos all have room.' }, { t: 'The day', d: 'I arrive early, work quietly and stay until the story is told.' }, { t: 'Your gallery', d: 'A preview first, then the complete gallery, ready to share and print.' }] }),
      B('e3', 'about', 'letter', { title: 'A note from your name', text: 'A few lines about who you are and how you work. Keep it short and say it the way you would say it out loud.', image: DP(38), sign: 'Your name' }),
      B('e4', 'faq', 'side', {}, { title: 'Questions' }),
      B('e5', 'contact', '', {}, { title: 'Begin here' })] },
    { slug: 'investment', title: 'Investment', blocks: [
      B('i1', 'text', 'pagehead', {}, { title: 'Investment', text: 'Clear collections, no hidden fees. Most couples add an engagement session or an album.' }),
      B('i2', 'packs', 'list', {}, { title: 'Collections' }),
      B('i3', 'reviews', 'photo', { image: DP(5), items: [{ text: 'Worth every dollar. We would book again tomorrow.', name: 'Maya & Daniel' }] }),
      B('i4', 'contact', '', {}, { title: 'Check your date' })] }] },

  reel: { name: 'Reel', note: 'For filmmakers. Opens on a moving film, lists your films like a programme, and closes on one.', look: 'reel', pages: [
    { slug: '', title: 'Home', blocks: [
      B('hero', 'hero', 'reel', { clip: CL(4), image: CP(4), meta: 'Wedding films, Your city and anywhere, Booking now' }, { headline: 'Wedding films that sound like you', sub: 'Real audio, honest moments and none of the cheese. Filmed so you can go back whenever you want.', button: 'Check your date' }),
      B('band', 'band', '', {}, { words: 'Vows, Toasts, First looks, Bad dancing, Happy tears, The whole day' }),
      B('films', 'films', 'rows', { items: [{ clip: CL(2), title: 'Stacey & Rob', place: 'St. John, US Virgin Islands' }, { clip: CL(5), title: 'Grayson & Jared', place: 'The Florida coast' }, { clip: CL(8), title: 'Jazmine & Gabriella', place: 'A castle in the Carolinas' }, { clip: CL(13), title: 'Bailey & Logan', place: 'A garden in Tennessee' }] }, { kick: 'Now showing', title: 'Recent films', intro: 'Press play on a few favorites. Every film is cut from scratch around the two of you.' }),
      B('why', 'points', 'cols', { items: [{ t: 'Both of you on a mic', d: 'Your vows and toasts, clear enough to hear the shake in your voice.' }, { t: 'The whole day', d: 'From getting ready to the last song. Nothing important happens off camera.' }, { t: 'A teaser in a week', d: 'One minute to send your family while the full film is being cut.' }] }, { title: 'What you get' }),
      B('feature', 'reel', 'wide', { clip: CL(16), line: 'Alex & Jake. Sparklers, a string quartet, and a dance floor that never emptied.' }, { title: 'Feature film' }),
      B('about', 'about', 'crew', { title: 'Who is behind the camera', text: 'Tell couples who is showing up on the day. How long you have filmed weddings, how you work, and why you stay out of the way.\n\nA short video of you talking works even better than words here.', image: DP(38) }, { kick: 'The filmmaker' }),
      B('numbers', 'stats', 'bar', { items: [{ n: '250+', l: 'weddings filmed' }, { n: '8', l: 'weeks to your film' }, { n: '12', l: 'states and 4 countries' }, { n: '5.0', l: 'on Google' }] }),
      B('words', 'reviews', 'single', { items: [{ text: 'I have watched it forty times. I hear my dad\'s toast and I am right back in that room.', name: 'Stacey & Rob' }] }, { title: 'After the premiere' }),
      B('collections', 'packs', 'list', {}, { kick: 'Investment', title: 'Film collections', intro: 'Every collection is filmed in 4K with clean audio from both of you.' }),
      B('close', 'cta', 'film', { clip: CL(1), image: CP(1) }, { title: 'Let us film it', text: 'Send your date and I will tell you if it is open.', button: 'Check your date' }),
      B('contact', 'contact', '', {}, { title: 'Check your date', text: 'Tell me where and when. I reply to every inquiry myself.' })] },
    { slug: 'films', title: 'Films', blocks: [
      B('f1', 'text', 'pagehead', {}, { title: 'Films', text: 'Full weddings, not highlight reels of strangers. Pick one and watch.' }),
      B('f2', 'films', 'rows', { items: [{ clip: CL(2), title: 'Stacey & Rob', place: 'St. John, US Virgin Islands' }, { clip: CL(5), title: 'Grayson & Jared', place: 'The Florida coast' }, { clip: CL(8), title: 'Jazmine & Gabriella', place: 'A castle in the Carolinas' }, { clip: CL(13), title: 'Bailey & Logan', place: 'A garden in Tennessee' }, { clip: CL(11), title: 'Kristen & Morgan', place: 'A quarry lake in the mountains' }, { clip: CL(15), title: 'Alex & Jake', place: 'Cancun, Mexico' }] }, { title: 'All films' }),
      B('f3', 'cta', 'film', { clip: CL(18), image: CP(18) }, { title: 'Yours is next', button: 'Check your date' })] },
    { slug: 'about', title: 'About', blocks: [
      B('a1', 'text', 'pagehead', {}, { title: 'About', text: 'One filmmaker, start to finish.' }),
      B('a2', 'about', 'crew', { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how you work, and why couples pick you.', image: DP(38) }),
      B('a3', 'steps', 'rows', {}, { title: 'How it works', items: [{ t: 'Send your date', d: 'Fill out the form. You hear back from me, not a booking system.' }, { t: 'We talk', d: 'A short call about your day and what matters most to you.' }, { t: 'I film it', d: 'Quietly, all day, with audio on both of you.' }, { t: 'Premiere', d: 'A teaser first. Then the full film, yours to keep and share.' }] }),
      B('a4', 'faq', 'side', {}, { title: 'Questions' }),
      B('a5', 'contact', '', {}, { title: 'Check your date' })] },
    { slug: 'investment', title: 'Investment', blocks: [
      B('i1', 'text', 'pagehead', {}, { title: 'Investment', text: 'Straightforward collections. Add a second filmmaker, drone or the full ceremony edit.' }),
      B('i2', 'packs', 'list', {}, { title: 'Film collections' }),
      B('i3', 'contact', '', {}, { title: 'Check your date' })] }] },

  sunday: { name: 'Sunday', note: 'Warm and personal. Photo prints, handwritten notes, and you front and centre.', look: 'sunday', pages: [
    { slug: '', title: 'Home', blocks: [
      B('hero', 'hero', 'stack', { image: DP(41), images: [DP(3), DP(44)], note: 'this could be you two' }, { headline: 'Wedding photos that feel like a really good Sunday', sub: 'Easy, unposed and full of the people you love. I keep it relaxed so you can actually enjoy your wedding.', button: 'Say hello' }),
      B('why', 'points', 'cards', { items: [{ t: 'Awkward in photos? Good.', d: 'Most of my couples are. I give you things to do, not poses to hold.' }, { t: 'You get me all day', d: 'One photographer who knows your names, your plan and your people.' }, { t: 'Photos in six weeks', d: 'With a sneak peek in your inbox before the honeymoon is over.' }] }, { title: 'Why couples pick me' }),
      B('about', 'about', 'hello', { title: 'Hey, I am your name', text: 'I live in your city with my partner and a very spoiled dog. I have photographed weddings for eight years and I still tear up at the toasts.\n\nI am the photographer who fixes your veil, finds your uncle for the family photo, and reminds you to eat.', image: DP(43), sign: 'xo, your name', facts: 'Dog person, Iced coffee all year, Cries at toasts, First on the dance floor' }),
      B('work', 'work', 'prints', { photos: [37, 3, 44, 38, 5, 33, 8, 43, 2].map(DP) }, { title: 'A few favorites', intro: 'Real couples, real weddings, and nobody told to look at the camera.' }),
      B('words', 'reviews', 'notes', { items: [{ text: 'We forgot she was taking photos. Then we got the gallery and cried for an hour.', name: 'Ava & Ryan' }, { text: 'My husband hates photos. He asked if we could hire her again for our anniversary.', name: 'Maya & Daniel' }, { text: 'It felt like having a friend there who happened to have a camera.', name: 'Chloe & Ben' }] }, { title: 'Nice things people said' }),
      B('how', 'steps', 'path', {}, { title: 'How this works', items: [{ t: 'Say hello', d: 'Fill out the form and tell me about your day.' }, { t: 'We hop on a call', d: 'Twenty minutes to see if we get along. No pressure.' }, { t: 'You book', d: 'A signed agreement and a deposit hold your date.' }, { t: 'I have got you', d: 'Timeline help, family photo lists and answers whenever you need them.' }] }),
      B('stories', 'stories', 'cards', { items: [{ title: 'Ava & Ryan', place: 'a backyard in June', image: DP(3) }, { title: 'Maya & Daniel', place: 'rain, umbrellas, zero regrets', image: DP(5) }, { title: 'Chloe & Ben', place: 'the beach at golden hour', image: DP(8) }] }, { title: 'Recent weddings' }),
      B('collections', 'packs', 'cards', {}, { title: 'What it costs', intro: 'Simple collections. No hidden fees and no pressure.' }),
      B('faq', 'faq', 'pills', {}, { title: 'Good questions' }),
      B('close', 'cta', 'card', { image: DP(44) }, { title: 'Let us be friends first', text: 'Tell me about your day and I will write back myself.', button: 'Say hello' }),
      B('contact', 'contact', '', {}, { title: 'Say hello', text: 'The more you tell me, the better. Pets, playlists, the uncle who will not stop talking.' })] },
    { slug: 'about', title: 'About', blocks: [
      B('a1', 'about', 'hello', { title: 'Hey, I am your name', text: 'Write this like a text to a friend. Who you are, where you are, and what a wedding day with you is like.', image: DP(41), sign: 'xo, your name', facts: 'Dog person, Iced coffee all year, Cries at toasts' }),
      B('a2', 'points', 'cards', { items: [{ t: 'Calm', d: 'I keep the day moving without anyone feeling rushed.' }, { t: 'Kind', d: 'To you, your grandma and the venue coordinator.' }, { t: 'Honest', d: 'Photos of what happened, the way it happened.' }] }, { title: 'What I am like to work with' }),
      B('a3', 'work', 'prints', { photos: [43, 38, 37, 2, 33, 8].map(DP) }, { title: 'More favorites' }),
      B('a4', 'contact', '', {}, { title: 'Say hello' })] },
    { slug: 'pricing', title: 'Pricing', blocks: [
      B('p1', 'text', 'pagehead', {}, { title: 'Pricing', text: 'Here is exactly what it costs and what you get.' }),
      B('p2', 'packs', 'cards', {}, { title: 'Collections' }),
      B('p3', 'faq', 'pills', {}, { title: 'Good questions' }),
      B('p4', 'contact', '', {}, { title: 'Say hello' })] }] },

  summit: { name: 'Summit', note: 'For elopements and adventure weddings. A big landscape, your numbers, a trail of steps, and a hidden guide page for ads.', look: 'summit', pages: [
    { slug: '', title: 'Home', blocks: [
      B('hero', 'hero', 'summit', { image: DP(21), meta: 'Elopements and small weddings, Two people or thirty, Anywhere a trail goes' }, { headline: 'Elope somewhere that takes your breath away', sub: 'I help you plan the day, find the place and photograph all of it.', button: 'Start planning' }),
      B('numbers', 'stats', 'bar', { items: [{ n: '300+', l: 'elopements photographed' }, { n: '14', l: 'states and 6 countries' }, { n: '9', l: 'years on the trail' }, { n: '5.0', l: 'from 120 reviews' }] }),
      B('belief', 'text', 'statement', {}, { title: 'You do not need 150 guests to make it count.', text: 'You need a place that means something, a plan with room to breathe, and someone who knows where the light will be at seven. I handle locations, permits and the timeline. You two show up and get married.' }),
      B('stories', 'stories', 'places', { items: [{ title: 'Kyle & Lindsey', place: 'Reynisfjara, Iceland', image: DP(19), text: 'Black sand, sideways rain, and the biggest smiles I saw all year.' }, { title: 'Steve & Maria', place: 'Skogafoss, Iceland', image: DP(26), text: 'They read their vows with the waterfall drowning out everything else.' }, { title: 'Josh & Savannah', place: 'A waterfall near home', image: DP(2), text: 'Twelve guests, a picnic, and a swim in the dress.' }] }, { kick: 'Recent trips', title: 'Where couples have taken me' }),
      B('how', 'steps', 'trail', {}, { kick: 'How it works', title: 'From first email to last light', items: [{ t: 'We talk', d: 'A call to hear what you are picturing, even if it is only a feeling so far.' }, { t: 'We pick the place', d: 'I send locations that fit your season, your guests and how far you want to walk.' }, { t: 'I build the plan', d: 'Permits, timeline, vendors and a backup for weather, all in one guide.' }, { t: 'You get married', d: 'A whole day outside with no rush. I photograph it start to finish.' }, { t: 'Your gallery arrives', d: 'A preview first, then every photo, ready to print.' }] }),
      B('work', 'work', 'strip', { photos: [12, 22, 10, 21, 18, 27, 15, 13, 26].map(DP) }, { title: 'Wild places, real days' }),
      B('film', 'reel', 'wide', { clip: CL(10), line: 'Kristen & Morgan, married beside a quarry lake with their dog as ring bearer.' }, { title: 'See a day' }),
      B('about', 'about', 'guide', { title: 'Your photographer and trail guide', text: 'I am your name. I have hiked, driven and flown to more than three hundred elopements.\n\nI carry snacks, a first aid kit and a headlamp, and I know which overlooks are empty at sunrise.', image: DP(13) }, { kick: 'About' }),
      B('words', 'reviews', 'single', { items: [{ text: 'We had no plan and no idea where to start. She built the whole day, and it was the best day of our lives.', name: 'Kyle & Lindsey' }] }, { title: 'From the trail' }),
      B('collections', 'packs', 'cards', {}, { kick: 'Pricing', title: 'Elopement collections', intro: 'Planning help and a location guide are part of every one.' }),
      B('faq', 'faq', 'side', {}, { title: 'Questions' }),
      B('close', 'cta', 'full', { image: DP(18) }, { title: 'Pick a date. I will help with everything else.', text: 'Tell me the season and a place you have been dreaming about.', button: 'Start planning' }),
      B('contact', 'contact', '', {}, { title: 'Start planning', text: 'Tell me your season, your guest count and a place you have been dreaming about.' })] },
    { slug: 'about', title: 'About', blocks: [
      B('a1', 'about', 'guide', { title: 'Your photographer and trail guide', text: 'Say plainly what you do and who it is for. Where you are based, how far you travel, and what a day outside with you is like.', image: DP(10) }),
      B('a2', 'stats', 'bar', { items: [{ n: '300+', l: 'elopements photographed' }, { n: '14', l: 'states' }, { n: '9', l: 'years' }] }),
      B('a3', 'work', 'strip', { photos: [26, 19, 22, 12, 15, 27].map(DP) }, { title: 'Recent days out' }),
      B('a4', 'contact', '', {}, { title: 'Start planning' })] },
    { slug: 'pricing', title: 'Pricing', blocks: [
      B('p1', 'text', 'pagehead', {}, { title: 'Pricing', text: 'Every collection includes planning help, a location guide and a full gallery.' }),
      B('p2', 'packs', 'cards', {}, { title: 'Elopement collections' }),
      B('p3', 'faq', 'side', {}, { title: 'Questions' }),
      B('p4', 'contact', '', {}, { title: 'Start planning' })] },
    { slug: 'elopement-guide', title: 'Free guide', nav: false, blocks: [
      B('g1', 'hero', 'summit', { image: DP(22) }, { headline: 'The free elopement planning guide', sub: 'How to choose a place, a season and a plan you will not regret. Sent straight to your inbox.', button: 'Send me the guide' }),
      B('g2', 'points', 'cols', {}, { title: 'What is inside', items: [{ t: 'Where to go', d: 'How to pick a location that fits your season and your guests.' }, { t: 'What it costs', d: 'Real budgets for two people and for thirty.' }, { t: 'What to do first', d: 'The order to book things so nothing falls through.' }] }),
      B('g3', 'contact', '', {}, { title: 'Send me the guide', text: 'Fill this out and it is yours.' })] }] },

  afterparty: { name: 'After party', note: 'Loud, black and white, and built for couples who want a party. Huge type, a wall of photos and one bright color.', look: 'afterparty', pages: [
    { slug: '', title: 'Home', blocks: [
      B('hero', 'hero', 'loud', { image: DP(37), note: 'Now booking' }, { headline: 'Weddings that turn into a party', sub: 'Flash, movement and the photos your friends will actually repost.', button: 'Check your date' }),
      B('band', 'band', '', {}, { words: 'First kisses, Bad dancing, Champagne showers, Grandma on the dance floor, Last call' }),
      B('work', 'work', 'wall', { photos: [39, 28, 24, 13, 31, 32, 45, 1, 40, 10, 0, 35].map(DP) }, { title: 'Proof' }),
      B('why', 'points', 'big', { items: [{ t: 'No stiff posing', d: 'I give you something to do and photograph what happens.' }, { t: 'Flash on the dance floor', d: 'Direct, loud and sweaty, the way it felt.' }, { t: 'Photos in four weeks', d: 'A preview the same week, so you can post before you are back at work.' }] }, { title: 'How I work' }),
      B('film', 'reel', 'wide', { clip: CL(9), line: 'Jazmine & Gabriella. The floor was full before dinner was cleared.' }, { title: 'The dance floor' }),
      B('stories', 'stories', 'wide', { items: [{ title: 'Jazmine & Gabriella', place: 'A castle, a brass band', image: DP(33), text: 'Two hundred guests and not one of them sat down.' }, { title: 'Nora & Eli', place: 'City hall, then the bar', image: DP(1), text: 'Eleven people, one very long night.' }] }, { title: 'Recent weddings' }),
      B('words', 'reviews', 'loud', { items: [{ text: 'Every photo looks the way the night felt. Loud.', name: 'Jazmine & Gabriella' }, { text: 'Our friends keep stealing them for their profile pictures.', name: 'Nora & Eli' }] }, { title: 'Word of mouth' }),
      B('about', 'about', 'side', { title: 'Who is behind the camera', text: 'I am your name. I shoot weddings like a night out with my favorite people, because for one day you are.\n\nBased in your city. Up for anywhere.', image: DP(32) }),
      B('collections', 'packs', 'list', {}, { title: 'Pricing', intro: 'Pick how long you want me there. Everything else is included.' }),
      B('faq', 'faq', 'side', {}, { title: 'Questions' }),
      B('close', 'cta', 'solid', {}, { title: 'Got a date? Tell me.', text: 'I reply to every inquiry myself, usually the same day.', button: 'Check your date' }),
      B('contact', 'contact', '', {}, { title: 'Check your date', text: 'Date, venue and how big the party is. That is all I need to start.' })] },
    { slug: 'work', title: 'Work', blocks: [
      B('w1', 'text', 'pagehead', {}, { title: 'Work', text: 'Whole weddings, not the six best frames.' }),
      B('w2', 'work', 'wall', { photos: [28, 45, 39, 40, 24, 31, 13, 32, 1, 0, 10, 35].map(DP) }, { title: 'Recent' }),
      B('w3', 'cta', 'solid', {}, { title: 'Yours next?', button: 'Check your date' })] },
    { slug: 'about', title: 'About', blocks: [
      B('a1', 'about', 'side', { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how you work, and why couples pick you.', image: DP(32) }),
      B('a2', 'points', 'big', {}, { title: 'What to expect', items: [{ t: 'A fast reply', d: 'You hear from me, not a booking system.' }, { t: 'A real plan', d: 'We build the timeline together so the party starts on time.' }, { t: 'All of it', d: 'Getting ready to last call.' }] }),
      B('a3', 'contact', '', {}, { title: 'Check your date' })] },
    { slug: 'pricing', title: 'Pricing', blocks: [
      B('p1', 'text', 'pagehead', {}, { title: 'Pricing', text: 'No packages named after gemstones. Hours, a price and what you get.' }),
      B('p2', 'packs', 'list', {}, { title: 'Collections' }),
      B('p3', 'faq', 'side', {}, { title: 'Questions' }),
      B('p4', 'contact', '', {}, { title: 'Check your date' })] }] }
};
// The inner pages of each template, set here so each page reads on its own. `ORDER` is the order they take in the menu.
const HP = (id, image, headline, sub, button) => B(id, 'hero', 'page', { image }, Object.assign({ headline, sub }, button ? { button } : {}));
const setPage = (t, pg) => { const i = TPL[t].pages.findIndex(p => p.slug === pg.slug); if (i < 0) TPL[t].pages.push(pg); else TPL[t].pages[i] = pg; };
const ST4 = [{ title: 'Ava & Ryan', place: 'The Ashcombe Estate', image: DP(33), text: 'A candlelit ceremony, a brass band, and a dress that needed two people to carry.' }, { title: 'Maya & Daniel', place: 'Fernwood House', image: DP(6), text: 'Fog all morning. They got married in it anyway.' }, { title: 'Chloe & Ben', place: 'Hollow Creek Falls', image: DP(2), text: 'Forty guests, one long table, and a first dance by the water.' }, { title: 'Emma & Jack', place: 'The Old Cloister', image: DP(38), text: 'A weekend with every person they love under one roof.' }];
setPage('atelier', { slug: 'portfolio', title: 'Portfolio', blocks: [HP('f0', DP(36), 'Portfolio', 'Real weddings, start to finish. No styled shoots and no models.', 'Inquire'),
  B('f2', 'stories', 'index', { items: ST4 }, { kick: 'Weddings', title: 'Recent celebrations', intro: 'Each one is shown the way it unfolded, not as a highlight reel.' }),
  B('f3', 'work', 'collage', { photos: [5, 34, 7, 3, 38, 36, 8, 35, 2, 33].map(DP) }, { title: 'Frames', intro: 'Single photographs I keep coming back to.' }),
  B('f5', 'reviews', 'photo', { image: DP(5), items: [{ text: 'She saw things we never would have noticed. Our gallery feels like a film of the day.', name: 'Maya & Daniel' }] }, { title: 'Kind words' }),
  B('f4', 'cta', 'full', { image: DP(7) }, { title: 'Yours could be next', text: 'Tell me about your plans and I will reply personally.', button: 'Inquire' })] });
setPage('atelier', { slug: 'about', title: 'About', blocks: [HP('ab0', DP(8), 'About', 'The person you will spend your wedding day with.'),
  B('ab1', 'about', 'letter', { title: 'A note from your name', text: 'I have photographed weddings for ten years, from mountain estates to city halls.\n\nI believe the best photographs happen when you forget I am there. So I plan carefully, keep the timeline calm, and step in only when it helps.', image: DP(7), sign: 'Your name' }, { kick: 'The photographer' }),
  B('ab2', 'stats', 'bar', { items: [{ n: '10', l: 'years photographing weddings' }, { n: '200+', l: 'celebrations' }, { n: '12', l: 'countries' }] }),
  B('ab3', 'text', 'statement', {}, { title: 'What I believe', text: 'Photographs should look like the day felt. That means real light, real moments and very little direction. If something matters to you, it matters to me.' }),
  B('ab4', 'press', 'line', { names: 'Vogue, Brides, Martha Stewart Weddings, Over The Moon' }, { title: 'As seen in' }),
  B('ab5', 'work', 'collage', { photos: [36, 3, 35, 5, 34, 2].map(DP) }, { title: 'Recent work' }),
  B('ab6', 'cta', 'full', { image: DP(6) }, { title: 'I would love to hear your plans', text: 'Tell me about your day and I will reply personally.', button: 'Inquire' })] });
setPage('atelier', { slug: 'experience', title: 'Experience', blocks: [HP('e0', DP(3), 'The experience', 'What working together looks like, from the first note to the finished gallery.', 'Inquire'),
  B('e2', 'steps', 'rows', {}, { kick: 'The process', title: 'How it unfolds', items: [{ t: 'Inquire', d: 'Tell me your date and your plans. I reply personally and we set up a call.' }, { t: 'Plan', d: 'We build the timeline together so the light, the travel and the family photographs all have room.' }, { t: 'The day', d: 'I arrive early, work quietly and stay until the story is told.' }, { t: 'Your gallery', d: 'A preview first, then the complete gallery, ready to share and print.' }] }),
  B('e6', 'text', 'statement', {}, { title: 'Calm is part of the service.', text: 'A wedding day has enough moving parts. I keep mine simple: a clear plan, a short list of family photographs, and room in the timeline for the day to breathe.' }),
  B('e3', 'about', 'letter', { title: 'A note from your name', text: 'A few lines about who you are and how you work. Keep it short and say it the way you would say it out loud.', image: DP(38), sign: 'Your name' }, { kick: 'The photographer' }),
  B('e4', 'faq', 'side', {}, { title: 'Questions' }),
  B('e7', 'cta', 'full', { image: DP(2) }, { title: 'Begin with a conversation', text: 'Share your date and I will reply personally.', button: 'Inquire' }),
  B('e5', 'contact', '', {}, { title: 'Begin here', text: 'Share your date, your venue and anything you are dreaming up.' })] });
setPage('atelier', { slug: 'investment', title: 'Investment', blocks: [HP('i0', DP(35), 'Investment', 'Clear collections and no hidden fees.', 'Inquire'),
  B('i2', 'packs', 'list', {}, { kick: 'Collections', title: 'Choose your coverage', intro: 'Every collection includes a planning call, a timeline review and a private online gallery.', note: 'Albums, engagement sessions and additional hours can be added to any collection.' }),
  B('i5', 'points', 'cols', { items: [{ t: 'A planning call', d: 'We go through the day together well before it arrives.' }, { t: 'A private gallery', d: 'Every finished photograph, ready to download, share and print.' }, { t: 'One photographer', d: 'You work with me from the first email to the final image.' }] }, { title: 'Included in every collection' }),
  B('i3', 'reviews', 'photo', { image: DP(5), items: [{ text: 'Worth every dollar. We would book again tomorrow.', name: 'Maya & Daniel' }] }, { title: 'Kind words' }),
  B('i6', 'faq', 'side', {}, { title: 'Questions about booking' }),
  B('i4', 'contact', 'photo', { image: DP(34) }, { title: 'Check your date', text: 'Tell me the date and the venue and I will let you know if I am available.' })] });
setPage('atelier', { slug: 'contact', title: 'Contact', blocks: [B('c1', 'text', 'pagehead', {}, { title: 'Inquire', text: 'Share your date, your venue and anything you are dreaming up. I read every note myself.' }),
  B('c2', 'contact', 'photo', { image: DP(35) }, { title: 'Begin here', text: 'The more you tell me, the better I can help.' }), B('c3', 'faq', 'side', {}, { title: 'Before you write' })] });

const FILMS7 = [{ clip: CL(2), title: 'Stacey & Rob', place: 'St. John, US Virgin Islands' }, { clip: CL(5), title: 'Grayson & Jared', place: 'The Florida coast' }, { clip: CL(8), title: 'Jazmine & Gabriella', place: 'A castle in the Carolinas' }, { clip: CL(13), title: 'Bailey & Logan', place: 'A garden in Tennessee' }, { clip: CL(11), title: 'Kristen & Morgan', place: 'A quarry lake in the mountains' }, { clip: CL(15), title: 'Alex & Jake', place: 'Cancun, Mexico' }, { clip: CL(6), title: 'Ryley & Drachel', place: 'A castle in the fog' }];
setPage('reel', { slug: 'films', title: 'Films', blocks: [B('f0', 'hero', 'reel', { clip: CL(2), image: CP(2), meta: 'Highlight films, Full ceremonies, Toasts and vows' }, { headline: 'The films', sub: 'Full weddings, cut around the two of you. Pick one and watch.', button: 'Check your date' }),
  B('f2', 'films', 'rows', { items: FILMS7 }, { kick: 'Now showing', title: 'All films', intro: 'Every film here is a real wedding. No actors and no styled shoots.' }),
  B('f4', 'reviews', 'single', { items: [{ text: 'We cried at our own wedding film. Twice. In front of our parents.', name: 'Grayson & Jared' }] }, { title: 'After the premiere' }),
  B('f3', 'cta', 'film', { clip: CL(18), image: CP(18) }, { title: 'Yours is next', text: 'Send your date and I will tell you if it is open.', button: 'Check your date' })] });
setPage('reel', { slug: 'about', title: 'About', blocks: [HP('a0', CP(14), 'About', 'One filmmaker, start to finish.'),
  B('a2', 'about', 'crew', { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how long you have filmed weddings, and why you stay out of the way.\n\nCouples book the person as much as the film.', image: DP(38) }, { kick: 'The filmmaker' }),
  B('a6', 'points', 'cols', { items: [{ t: 'I stay out of the way', d: 'Long lenses, small cameras and no shouting directions across the room.' }, { t: 'Sound comes first', d: 'A microphone on each of you and one on whoever is giving the toast.' }, { t: 'You get a story', d: 'Cut around what was said, not around a song.' }] }, { title: 'How I film' }),
  B('a3', 'steps', 'rows', {}, { kick: 'The process', title: 'How it works', items: [{ t: 'Send your date', d: 'Fill out the form. You hear back from me, not a booking system.' }, { t: 'We talk', d: 'A short call about your day and what matters most to you.' }, { t: 'I film it', d: 'Quietly, all day, with audio on both of you.' }, { t: 'Premiere', d: 'A teaser first. Then the full film, yours to keep and share.' }] }),
  B('a7', 'reel', 'wide', { clip: CL(12), line: 'Bailey & Logan. A glass house, a garden, and a first look on the floor.' }, { title: 'A recent favorite' }),
  B('a4', 'faq', 'side', {}, { title: 'Questions' }),
  B('a5', 'contact', '', {}, { title: 'Check your date', text: 'Tell me where and when. I reply to every inquiry myself.' })] });
setPage('reel', { slug: 'investment', title: 'Investment', blocks: [HP('i0', CP(5), 'Investment', 'Straightforward collections. Add what you need and nothing you do not.'),
  B('i2', 'packs', 'list', {}, { kick: 'Collections', title: 'Film collections', intro: 'Every collection is filmed in 4K with clean audio from both of you.', note: 'A second filmmaker, drone footage and a full ceremony edit can be added to any collection.' }),
  B('i4', 'stats', 'bar', { items: [{ n: '250+', l: 'weddings filmed' }, { n: '8', l: 'weeks to your film' }, { n: '5.0', l: 'on Google' }] }),
  B('i5', 'faq', 'side', {}, { title: 'Questions about booking' }),
  B('i6', 'cta', 'film', { clip: CL(1), image: CP(1) }, { title: 'Let us film it', text: 'Send your date and I will tell you if it is open.', button: 'Check your date' }),
  B('i3', 'contact', '', {}, { title: 'Check your date', text: 'Date, venue and what matters most. That is enough to start.' })] });
setPage('reel', { slug: 'contact', title: 'Contact', blocks: [B('c1', 'text', 'pagehead', {}, { title: 'Check your date', text: 'Tell me where and when. You hear back from me, not a booking system.' }),
  B('c2', 'contact', '', {}, { title: 'Start here', text: 'The more you tell me about the day, the better.' }), B('c3', 'faq', 'side', {}, { title: 'Before you write' })] });

setPage('sunday', { slug: 'weddings', title: 'Weddings', blocks: [B('w1', 'text', 'pagehead', {}, { title: 'Weddings', text: 'Whole days, told the way they happened.' }),
  B('w2', 'stories', 'cards', { items: [{ title: 'Ava & Ryan', place: 'a backyard in June', image: DP(3) }, { title: 'Maya & Daniel', place: 'rain, umbrellas, zero regrets', image: DP(5) }, { title: 'Chloe & Ben', place: 'the beach at golden hour', image: DP(8) }, { title: 'Emma & Jack', place: 'a castle and a brass band', image: DP(33) }, { title: 'Nora & Eli', place: 'city hall, then tacos', image: DP(38) }, { title: 'Liv & Sam', place: 'a waterfall and twelve guests', image: DP(2) }] }, { title: 'Recent weddings' }),
  B('w3', 'work', 'prints', { photos: [37, 44, 43, 41, 36, 34, 35, 7, 5].map(DP) }, { title: 'A few favorites', intro: 'Real couples and nobody told to look at the camera.' }),
  B('w4', 'cta', 'card', { image: DP(44) }, { title: 'Let us be friends first', text: 'Tell me about your day and I will write back myself.', button: 'Say hello' })] });
setPage('sunday', { slug: 'about', title: 'About', blocks: [B('a0', 'text', 'pagehead', {}, { title: 'Hi, nice to meet you', text: 'Here is who shows up with the camera.' }),
  B('a1', 'about', 'hello', { title: 'Hey, I am your name', text: 'Write this like a text to a friend. Who you are, where you are, and what a wedding day with you is like.\n\nPeople book people. Let them meet you here.', image: DP(41), sign: 'xo, your name', facts: 'Dog person, Iced coffee all year, Cries at toasts, First on the dance floor' }),
  B('a2', 'points', 'cards', { items: [{ t: 'Calm', d: 'I keep the day moving without anyone feeling rushed.' }, { t: 'Kind', d: 'To you, your grandma and the venue coordinator.' }, { t: 'Honest', d: 'Photos of what happened, the way it happened.' }] }, { title: 'What I am like to work with' }),
  B('a5', 'reviews', 'notes', { items: [{ text: 'She calmed my nerves before I even put the dress on.', name: 'Emma & Jack' }, { text: 'Our families still ask about her.', name: 'Ava & Ryan' }, { text: 'Zero awkward posing. Promise kept.', name: 'Chloe & Ben' }] }, { title: 'What couples say about me' }),
  B('a3', 'work', 'prints', { photos: [43, 38, 37, 2, 33, 8].map(DP) }, { title: 'More favorites' }),
  B('a6', 'cta', 'card', { image: DP(3) }, { title: 'Sound like your kind of person?', text: 'Tell me about your day and I will write back myself.', button: 'Say hello' }),
  B('a4', 'contact', '', {}, { title: 'Say hello', text: 'Tell me about the two of you.' })] });
setPage('sunday', { slug: 'pricing', title: 'Pricing', blocks: [B('p1', 'text', 'pagehead', {}, { title: 'Pricing', text: 'Here is exactly what it costs and what you get. No surprises.' }),
  B('p2', 'packs', 'cards', {}, { title: 'Collections', intro: 'Pick the one that fits your day. I am happy to help you choose.', note: 'Need something different? Tell me about your day and I will put it together.' }),
  B('p5', 'steps', 'path', {}, { title: 'How booking works', items: [{ t: 'Say hello', d: 'Fill out the form and tell me about your day.' }, { t: 'We hop on a call', d: 'Twenty minutes to see if we get along.' }, { t: 'You book', d: 'A signed agreement and a deposit hold your date.' }, { t: 'I have got you', d: 'Timeline help and answers whenever you need them.' }] }),
  B('p3', 'faq', 'pills', {}, { title: 'Good questions' }),
  B('p6', 'cta', 'card', { image: DP(8) }, { title: 'Ready when you are', text: 'Tell me your date and I will let you know if it is open.', button: 'Say hello' }),
  B('p4', 'contact', '', {}, { title: 'Say hello', text: 'Your date, your venue, and anything else you want me to know.' })] });
setPage('sunday', { slug: 'contact', title: 'Contact', blocks: [B('c1', 'text', 'pagehead', {}, { title: 'Say hello', text: 'I read every message myself and I love the long ones.' }),
  B('c2', 'contact', '', {}, { title: 'Tell me everything', text: 'Pets, playlists, the uncle who will not stop talking.' }), B('c3', 'faq', 'pills', {}, { title: 'Before you write' })] });

setPage('summit', { slug: 'places', title: 'Places', blocks: [HP('l0', DP(12), 'Places', 'Where couples have taken me, and where I would love to go next.'),
  B('l1', 'stories', 'places', { items: [{ title: 'Kyle & Lindsey', place: 'Reynisfjara, Iceland', image: DP(19), text: 'Black sand, sideways rain, and the biggest smiles I saw all year.' }, { title: 'Steve & Maria', place: 'Skogafoss, Iceland', image: DP(26), text: 'They read their vows with the waterfall drowning out everything else.' }, { title: 'Josh & Savannah', place: 'A waterfall near home', image: DP(2), text: 'Twelve guests, a picnic, and a swim in the dress.' }, { title: 'Nina & Tom', place: 'The basalt coast', image: DP(10), text: 'Two people, one cliff, and a thermos of coffee.' }, { title: 'Ana & Luis', place: 'Under the falls', image: DP(27), text: 'Soaked to the knees and laughing the whole time.' }, { title: 'Mia & Cole', place: 'Vik, Iceland', image: DP(15), text: 'Wind so strong the veil flew straight up.' }] }, { kick: 'Recent trips', title: 'Elopements by place' }),
  B('l2', 'work', 'strip', { photos: [21, 12, 22, 18, 13].map(DP) }, { title: 'More from the trail' }),
  B('l3', 'cta', 'full', { image: DP(18) }, { title: 'Have somewhere in mind?', text: 'Tell me the place and I will tell you what it takes.', button: 'Start planning' })] });
setPage('summit', { slug: 'about', title: 'About', blocks: [HP('a0', DP(10), 'About', 'Photographer, planner and the one carrying the snacks.'),
  B('a1', 'about', 'guide', { title: 'Your photographer and trail guide', text: 'Say plainly what you do and who it is for. Where you are based, how far you travel, and what a day outside with you is like.\n\nMention the practical things too: you scout, you check the weather, you bring the headlamp.', image: DP(13) }, { kick: 'About' }),
  B('a2', 'stats', 'bar', { items: [{ n: '300+', l: 'elopements photographed' }, { n: '14', l: 'states' }, { n: '9', l: 'years' }, { n: '6', l: 'countries' }] }),
  B('a5', 'text', 'statement', {}, { title: 'A good day outside takes planning.', text: 'Light, weather, crowds, permits and how far everyone can walk in their shoes. I think about all of it so you do not have to.' }),
  B('a3', 'work', 'strip', { photos: [26, 19, 22, 12, 15, 27].map(DP) }, { title: 'Recent days out' }),
  B('a6', 'cta', 'full', { image: DP(21) }, { title: 'Tell me where you are dreaming of', text: 'I will tell you what it takes to get married there.', button: 'Start planning' }),
  B('a4', 'contact', '', {}, { title: 'Start planning', text: 'Your season, your guest count and a place you have in mind.' })] });
setPage('summit', { slug: 'pricing', title: 'Pricing', blocks: [HP('p0', DP(22), 'Pricing', 'Planning help, a location guide and a full gallery are part of every collection.'),
  B('p2', 'packs', 'cards', {}, { kick: 'Collections', title: 'Elopement collections', intro: 'Choose by how long you want me with you.', note: 'Travel is quoted once we know where you are going.' }),
  B('p5', 'points', 'cols', { items: [{ t: 'Location scouting', d: 'A short list of places that fit your season and your guests.' }, { t: 'A planning guide', d: 'Permits, timeline and a weather backup in one document.' }, { t: 'A full gallery', d: 'Every finished photograph, ready to print.' }] }, { title: 'Included in every collection' }),
  B('p3', 'faq', 'side', {}, { title: 'Questions' }),
  B('p6', 'cta', 'full', { image: DP(15) }, { title: 'Pick a date. I will help with everything else.', text: 'Tell me the season and a place you have been dreaming about.', button: 'Start planning' }),
  B('p4', 'contact', '', {}, { title: 'Start planning', text: 'Your season, your guest count and a place you have in mind.' })] });
setPage('summit', { slug: 'contact', title: 'Contact', blocks: [B('c1', 'text', 'pagehead', {}, { title: 'Start planning', text: 'Tell me your season, your guest count and a place you have been dreaming about.' }),
  B('c2', 'contact', '', {}, { title: 'Tell me the idea', text: 'Even if it is only a feeling so far.' }), B('c3', 'faq', 'side', {}, { title: 'Before you write' })] });

setPage('afterparty', { slug: 'work', title: 'Work', blocks: [B('w1', 'text', 'pagehead', {}, { title: 'Work', text: 'Whole weddings, not the six best frames.' }),
  B('w2', 'work', 'wall', { photos: [28, 45, 39, 40, 24, 31, 13, 32, 1, 0, 10, 35].map(DP) }, { title: 'Recent' }),
  B('w4', 'stories', 'wide', { items: [{ title: 'Jazmine & Gabriella', place: 'A castle, a brass band', image: DP(33), text: 'Two hundred guests and not one of them sat down.' }, { title: 'Nora & Eli', place: 'City hall, then the bar', image: DP(1), text: 'Eleven people, one very long night.' }, { title: 'Ava & Ryan', place: 'A warehouse downtown', image: DP(3), text: 'The band played three encores.' }, { title: 'Liv & Sam', place: 'A rooftop in July', image: DP(38), text: 'It rained. Nobody went inside.' }] }, { title: 'Full weddings' }),
  B('w5', 'reel', 'wide', { clip: CL(16), line: 'Alex & Jake. Sparklers and a floor that never emptied.' }, { title: 'In motion' }),
  B('w3', 'cta', 'solid', {}, { title: 'Yours next?', text: 'Send the date. I reply myself.', button: 'Check your date' })] });
setPage('afterparty', { slug: 'about', title: 'About', blocks: [B('a0', 'text', 'pagehead', {}, { title: 'About', text: 'One photographer. No assistant, no call center.' }),
  B('a1', 'about', 'side', { title: 'Who is behind the camera', text: 'Say it plainly. Where you live, how you work, and why couples pick you.\n\nIf you dance at weddings, say so.', image: DP(32) }),
  B('a2', 'points', 'big', {}, { title: 'What to expect', items: [{ t: 'A fast reply', d: 'You hear from me, not a booking system.' }, { t: 'A real plan', d: 'We build the timeline together so the party starts on time.' }, { t: 'All of it', d: 'Getting ready to last call.' }] }),
  B('a4', 'reviews', 'loud', { items: [{ text: 'He was on the dance floor more than my cousins.', name: 'Ava & Ryan' }, { text: 'Booked him for our anniversary party on the spot.', name: 'Liv & Sam' }] }, { title: 'Word of mouth' }),
  B('a5', 'work', 'wall', { photos: [39, 24, 28, 31, 45, 40, 13, 32].map(DP) }, { title: 'Lately' }),
  B('a6', 'cta', 'solid', {}, { title: 'Got a date? Tell me.', text: 'I reply to every inquiry myself.', button: 'Check your date' }),
  B('a3', 'contact', '', {}, { title: 'Check your date', text: 'Date, venue and how big the party is.' })] });
setPage('afterparty', { slug: 'pricing', title: 'Pricing', blocks: [B('p1', 'text', 'pagehead', {}, { title: 'Pricing', text: 'Hours, a price and what you get. Nothing named after a gemstone.' }),
  B('p2', 'packs', 'list', {}, { title: 'Collections', intro: 'Pick how long you want me there. Everything else is included.', note: 'Travel outside the city is quoted on request.' }),
  B('p5', 'points', 'big', {}, { title: 'How booking works', items: [{ t: 'Send the date', d: 'I tell you the same day if it is open.' }, { t: 'Quick call', d: 'Fifteen minutes to make sure we get along.' }, { t: 'Sign and hold', d: 'An agreement and a deposit hold the date.' }] }),
  B('p3', 'faq', 'side', {}, { title: 'Questions' }),
  B('p6', 'cta', 'solid', {}, { title: 'Check your date', text: 'It takes one minute.', button: 'Check your date' }),
  B('p4', 'contact', '', {}, { title: 'Check your date', text: 'Date, venue and how big the party is.' })] });
setPage('afterparty', { slug: 'contact', title: 'Contact', blocks: [B('c1', 'text', 'pagehead', {}, { title: 'Check your date', text: 'Send the date. I reply myself, usually the same day.' }),
  B('c2', 'contact', '', {}, { title: 'Start here', text: 'Date, venue and how big the party is.' }), B('c3', 'faq', 'side', {}, { title: 'Before you write' })] });
const ORDER = { atelier: ['', 'portfolio', 'about', 'experience', 'investment', 'contact'], reel: ['', 'films', 'about', 'investment', 'contact'], sunday: ['', 'weddings', 'about', 'pricing', 'contact'], summit: ['', 'places', 'about', 'pricing', 'contact', 'elopement-guide'], afterparty: ['', 'work', 'about', 'pricing', 'contact'] };
Object.keys(ORDER).forEach(t => TPL[t].pages.sort((a, b) => ORDER[t].indexOf(a.slug) - ORDER[t].indexOf(b.slug)));

// The twenty more in src/site-templates.js. Each brings its own look, so its name, type, sample words and photos are added to the lists above.
const FONTS6 = { vow: 'family=Italiana&family=Mulish:wght@400..700', grove: 'family=Gilda+Display&family=Karla:wght@400..700', folio: 'family=Schibsted+Grotesk:wght@400..900', golden: 'family=Young+Serif&family=Instrument+Sans:wght@400..700', mm35: 'family=Familjen+Grotesk:wght@400..700&family=Courier+Prime:wght@400;700', manor: 'family=Cormorant+Infant:wght@400;500;600&family=Lato:wght@400;700', matinee: 'family=Abril+Fatface&family=Work+Sans:wght@400..700', signal: 'family=Geologica:wght@300..700', nocturne: 'family=Marcellus&family=Figtree:wght@400..700', super8: 'family=Shrikhand&family=Rubik:wght@400..700', cutroom: 'family=Oswald:wght@400..700&family=IBM+Plex+Sans:wght@400;500;600', velvet: 'family=Playfair+Display+SC:wght@400;700&family=Jost:wght@400..600', coastline: 'family=Fahkwang:wght@400;500;600&family=Nunito+Sans:opsz,wght@6..12,400..700', pair: 'family=Red+Hat+Display:wght@400..800&family=Red+Hat+Text:wght@400..700', almanac: 'family=Newsreader:ital,opsz,wght@0,6..72,400..600;1,6..72,400..600&family=Public+Sans:wght@400..700', citrus: 'family=Gabarito:wght@400..900', hotel: 'family=DM+Serif+Text&family=DM+Sans:opsz,wght@9..40,400..700', canyon: 'family=Archivo+Narrow:wght@400..700&family=Archivo:wght@400..700', north: 'family=Sora:wght@300..600', encore: 'family=Bowlby+One&family=Space+Grotesk:wght@400..700' };
{ const more = moreTemplates({ DP, CP, CL }), find = (t, k) => { for (const p of t.pages) for (const x of p.blocks) if (x.type === k) return x; return { s: {}, c: {} }; };
  Object.keys(more).forEach(id => { const t = more[id], h = find(t, 'hero').c, a = find(t, 'about').s; TPL[id] = t; TEMPLATES[id] = t.name; NEW5[id] = NEW6[id] = 1; FONTS[id] = FONTS6[id]; DSET[id] = t.set; SAMPLE[id] = { headline: h.headline, sub: h.sub, words: t.words, about: { title: a.title, text: a.text } }; }); }
const KIND = { atelier: 'photo', reel: 'video', sunday: 'photo', summit: 'photo', afterparty: 'photo' };

// What the builder needs to offer and apply a template: names, looks, pages and blocks, without the samples.
export const tplList = () => Object.keys(TPL).map(id => ({ id, name: TPL[id].name, kind: TPL[id].kind || KIND[id], note: TPL[id].note, look: TPL[id].look, pages: TPL[id].pages.map(p => ({ slug: p.slug, title: p.title, nav: p.nav !== false, blocks: p.blocks.map(b => Object.assign({ id: b.id, type: b.type, v: b.v }, b.c)) })) }));
// A site made only of a template, for the pictures in the template gallery.
export const tplSite = id => (TPL[id] ? { template: TPL[id].look, tpl: id, pages: tplList().find(x => x.id === id).pages.map((p, i) => Object.assign({ id: 'p' + i }, p)) } : null);

/* A site is pages, and a page is a list of blocks (sections) in the order the owner dragged them into. An older site that
   was saved as fixed fields is read as one page with the blocks it had, so nothing is lost and nothing needs converting. */
export const BLOCKS = { hero: 'Opening', band: 'Scrolling words', work: 'Photos', stories: 'Featured weddings', films: 'Films', reel: 'One big film', points: 'Reasons', steps: 'How it works', stats: 'Numbers', press: 'Featured in', about: 'About you', packs: 'Collections', reviews: 'Kind words', faq: 'Questions', text: 'Words and a button', photo: 'One wide photo', cta: 'Closing photo and button', contact: 'Contact', free: 'Canvas', photos: 'The client\'s photos', gfilms: 'The client\'s films', dpacks: 'Packages', dterms: 'The agreement' };
import { docPacks, docTerms, docSay, docClean } from './docs.js';
const slugOk = v => /^[a-z0-9][a-z0-9-]{0,39}$/.test(String(v || ''));
export function pagesOf(s) {
  if (Array.isArray(s.pages) && s.pages.length) return s.pages.filter(p => p && typeof p === 'object').slice(0, 30).map((p, i) => ({ id: cut(p.id, 40) || 'p' + i, slug: i === 0 ? '' : slugOk(p.slug) ? p.slug : 'page-' + i, title: cut(p.title, 60) || (i === 0 ? 'Home' : 'Page ' + (i + 1)), nav: p.nav !== false, seo: p.seo || {}, blocks: (Array.isArray(p.blocks) ? p.blocks : []).filter(b => b && BLOCKS[b.type]).slice(0, 40) }));
  const h = s.hero || {}, c = s.contact || {};
  return [{ id: 'home', slug: '', title: 'Home', nav: true, seo: s.seo || {}, blocks: [
    { id: 'hero', type: 'hero', headline: h.headline, sub: h.sub, button: h.button, image: h.image }, { id: 'band', type: 'band', words: s.words }, { id: 'work', type: 'work', title: s.workTitle, photos: s.portfolio },
    { id: 'films', type: 'films', title: s.filmsTitle, items: (Array.isArray(s.films) ? s.films : []).map(f => (typeof f === 'string' ? { url: f } : f)) }, { id: 'why', type: 'points', title: s.pointsTitle, items: s.points },
    Object.assign({ id: 'about', type: 'about' }, s.about || {}), { id: 'collections', type: 'packs', title: s.packsTitle }, { id: 'reviews', type: 'reviews', title: s.reviewsTitle, items: s.reviews }, { id: 'faq', type: 'faq', items: s.faq }, { id: 'contact', type: 'contact', title: c.title, text: c.text }] }];
}

/* The studio's own choice of fonts for the site: any Google Font, by name, for headings and for text. The name can only hold
   letters, numbers and spaces, so it is safe inside the link and the style. The older Google address is used on purpose: it
   sends whichever weights a font has and skips the ones it lacks, where the newer one fails on a weight a font lacks. */
const fontName = v => { const n = String(v || '').trim().replace(/\s+/g, ' '); return /^[A-Za-z0-9 ]{2,50}$/.test(n) ? n : ''; };
function ownFonts(s, mine, more) {
  const f = s.fonts || {}, head = fontName(f.head), body = fontName(f.body); if (!head && !body && !(more || []).length) return '';
  // A font the studio uploaded is served from this address; any other name is asked of Google.
  const up = (Array.isArray(mine) ? mine : []).filter(m => m && fontName(m.name) === m.name && /^\/api\/public\/asset\/[\w.-]+$/.test(m.url || '')), own = n => up.find(m => m.name === n), names = [...new Set([head, body].concat(more || []).filter(Boolean))];
  const link = n => `<link rel="stylesheet" href="https://fonts.googleapis.com/css?family=${n.replace(/ /g, '+')}:300,400,500,600,700,400italic&display=swap">`;
  return '\n' + names.filter(n => !own(n)).map(link).join('\n') + `\n<style>${names.filter(own).map(n => `@font-face{font-family:'${n}';src:url('${own(n).url}');font-display:swap}`).join('')}${head || body ? 'html[data-t]:root{' : ''}${head ? `--display:'${head}',Georgia,serif;` : ''}${body ? `--text:'${body}',system-ui,sans-serif;` : ''}${head || body ? '}' : ''}</style>`;
}
/* The part of a gallery design where the client's own photos go. On the real page gallery.js fills it; in the builder it shows this
   gallery's photos, or samples, laid out the same way. */
const PH_LAYOUT = ['rows', 'columns', 'grid', 'story', 'big'], PH_FRAME = ['none', 'mat', 'print'], PH_TABS = ['pills', 'words', 'line'], pn = (v, lo, hi, dflt) => { const n = v === '' || v == null ? NaN : Number(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };
function photosHtml(b, G, pv, esc) {
  const pick = (v, l) => (l.includes(v) ? v : l[0]), css = [col(b.bg) ? `background:${col(b.bg)};--secbg:${col(b.bg)}` : '', col(b.c) ? `--ink:${col(b.c)};color:${col(b.c)}` : '', `--pg:${pn(b.gap, 0, 80, 8)}px`, `--pr:${pn(b.r, 0, 60, 0)}px`, `--pc:${Math.round(pn(b.cols, 1, 6, 3))}`, `--pcm:${Math.round(pn(b.mcols, 1, 3, 2))}`, `--ph:${Math.round(pn(b.rh, 120, 600, 280))}px`, `--pt:${pn(b.top, 0, 300, 40)}px`, `--pb:${pn(b.bot, 0, 300, 80)}px`, `--ps:${pn(b.side, 0, 200, 24)}px`, `--pw:${b.wide ? '100%' : Math.round(pn(b.width, 600, 2400, 1400)) + 'px'}`, fontOk(b.hf) ? `--phf:'${fontOk(b.hf)}'` : ''].filter(Boolean).join(';');
  const at = `data-layout="${pick(b.layout, PH_LAYOUT)}" data-frame="${pick(b.frame, PH_FRAME)}" data-tabs="${pick(b.tabs, PH_TABS)}"${b.ta === 'center' ? ' data-center' : ''}`;
  const demo = !pv ? '' : `<nav class="g-bar" aria-hidden="true"><span class="g-pill on">All</span>${(G.real || (G.sections && G.sections.length) ? G.sections : ['Getting ready', 'Ceremony', 'Party']).slice(0, 5).map(x => `<span class="g-pill">${esc(x)}</span>`).join('')}<span class="g-pill">Favorites</span><span class="sp"></span><span class="g-pill">Slideshow</span><span class="g-pill go">Download all</span></nav><section class="g-sec"><h2>${esc((G.sections || [])[0] || 'Getting ready')}</h2><div class="g-grid">${(G.nP ? G.photos : []).slice(0, 24).map(p => { const ar = p.w / p.h; return `<div class="g-it ${ar < 1 ? 'pt' : 'ls'}" style="--ar:${ar.toFixed(3)};flex-grow:${Math.round(ar * 100)}"><img class="in" src="${esc(p.url)}" alt="" loading="lazy"></div>`; }).join('')}</div></section>`;
  return `<section class="gphotos" id="${esc(b.id)}"${pv ? ` data-b="${esc(b.id)}" data-type="photos"` : ''} style="${css}"><div id="g-photos" ${at}>${demo}</div></section>`;
}
/* Where the client's films go: one in a player, the rest beside or under it. gallery.js fills it on the real page; the builder gets a still picture of it. */
const FM_LAYOUT = ['stage', 'edge', 'side', 'list', 'strip', 'posters'], FM_FRAME = ['none', 'mat', 'line', 'glow'];
export const PLAY_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5.200v13.600a.7.700 0 0 0 1.070.590l10.700-6.800a.7.700 0 0 0 0-1.180L9.070 4.610A.7.700 0 0 0 8 5.200z"/></svg>';
const bright = h => { const m = /^#([0-9a-f]{6})/i.exec(h || ''); if (!m) return false; const n = parseInt(m[1], 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };
function filmsHtml(b, G, pv, esc) {
  const pick = (v, l) => (l.includes(v) ? v : l[0]), css = [col(b.bg) ? `background:${col(b.bg)};--secbg:${col(b.bg)}` : '', col(b.c) ? `--ink:${col(b.c)};color:${col(b.c)}` : '', col(b.pc) ? `--playc:${col(b.pc)};--playi:${bright(col(b.pc)) ? '#111111' : '#ffffff'}` : '', `--pr:${pn(b.r, 0, 60, 0)}px`, `--pg:${pn(b.gap, 0, 80, 20)}px`, `--pt:${pn(b.top, 0, 300, 40)}px`, `--pb:${pn(b.bot, 0, 300, 80)}px`, `--ps:${pn(b.side, 0, 200, 24)}px`, `--pw:${b.wide ? '100%' : Math.round(pn(b.width, 600, 2400, 1180)) + 'px'}`].filter(Boolean).join(';');
  const fl = G.films || [], pic = f => (f.url ? `<img alt="" src="${esc(f.url)}" loading="lazy">` : '<span class="gf-blank"></span>'), more = cut(b.more, 60) || 'More films', now = fl[0];
  const demo = !pv ? '' : !now ? '<p class="g-empty">Films you add to a gallery show here.</p>' : `<section class="gf-main"><div class="gf-player">${b.frame === 'glow' && now.url ? `<img class="gf-glow" alt="" src="${esc(now.later || now.url)}">` : ''}${pic(now.later ? { url: now.later } : now)}<span class="gf-big">${PLAY_MARK}</span></div><div class="gf-now"><h2>${esc(now.title)}</h2><span class="g-pill">Download</span></div></section>${fl.length > 1 ? `<section class="gf-more"><h2>${esc(more)}</h2><div class="gf-grid">${fl.slice(1, 5).map(f => `<div class="gf-card"><span class="gf-th">${pic(f)}<span class="gf-play"></span></span><div class="gf-meta"><b>${esc(f.title)}</b><span class="gf-acts"><span class="g-pill">Watch</span></span></div></div>`).join('')}</div></section>` : ''}`;
  return `<section class="gphotos gfilms" id="${esc(b.id)}"${pv ? ` data-b="${esc(b.id)}" data-type="gfilms"` : ''} style="${css}"><div id="g-films" data-film="${pick(b.layout, FM_LAYOUT)}" data-frame="${pick(b.frame, FM_FRAME)}"${b.ta === 'center' ? ' data-center' : ''}${b.noname ? ' data-noname' : ''} data-more="${esc(more)}">${demo}</div></section>`;
}
// A design written for photos, on a gallery that only has films: the template's own words are swapped for the right ones. Words a studio typed are left alone.
const AS_FILM = { 'See the photos': 'See the films', 'Go to the photos': 'Go to the films', 'Photographed by {studio}': 'Filmed by {studio}', '{count} photographs': '{films}', '{count} photos by {studio}': '{films} by {studio}', '{count} photos inside': '{films} inside', '{count} photos. No regrets.': '{films}. No regrets.', 'Every photo in this issue is yours to keep. Tell me which ones made the front page.': 'Every film in this issue is yours to keep.', 'Get every photo': 'Get every film', 'Every photo is yours. Save them, print them, send them to your grandmother.': 'Every film is yours. Save them, share them, send them to your grandmother.', 'Please do take the photographs home.': 'Please do take the films home.', 'Download all {count}': 'Download all', 'Mark your favorites with the heart, then send them to me. Download everything and keep a copy somewhere safe.': 'Download everything and keep a copy somewhere safe.', 'Pick the ones you love. I will do the rest.': 'Press play whenever you miss it.', '{date}\nPhotographs, {count}\n{studio}': '{date}\n{films}\n{studio}' }, asFilm = t => (Object.hasOwn(AS_FILM, t) ? AS_FILM[t] : t);
// What the gallery builder shows: the open gallery's own photos, or the sample ones when a design is made with no gallery open.
const GAL_DEMO = [12, 6, 33, 36, 8, 41, 4, 2, 38, 44, 0, 3, 43, 7, 26, 34, 18, 15, 37, 13, 31, 19, 40, 1];
/* What a design is drawn from. Photos when there are any; a gallery of films gives its thumbnails and stills instead, so "photo 3" still
   finds a picture. A locked film shows only its thumbnail. `at` turns an item and a size into an address. */
export function galleryParts(list, cover, main, at) {
  const seen = i => i.w > 0 && i.h > 0, pics = list.filter(i => i.kind === 'photo' && seen(i)).map(i => at(i, 'm')), vids = list.filter(i => i.kind === 'video'), open = vids.filter(f => !f.locked), first = open.find(f => f.id === main) || open[0] || vids[0], order = first ? [first].concat(vids.filter(f => f !== first)) : [];
  const films = order.map(f => Object.assign(seen(f) ? at(f, 'm') : { id: f.id, url: '', w: 16, h: 9 }, { film: f.locked ? '' : f.id, title: f.title || '', locked: !!f.locked, later: !f.locked && f.stills >= 3 ? at(f, 's3').url : '' })), stills = order.filter(seen).flatMap(f => [at(f, 'm')].concat(f.locked ? [] : Array.from({ length: Math.min(6, Number(f.stills) || 0) }, (x, n) => at(f, 's' + (n + 1)))));
  const photos = pics.length ? pics : stills, nP = list.filter(i => i.kind === 'photo').length, nF = vids.length;
  return { photos, films, nP, nF, cover: photos.find(p => p.id === cover) || films.find(p => p.id === cover && p.url) || photos[0] || null, words: { count: String(nP || list.length), films: nF ? nF + (nF === 1 ? ' film' : ' films') : '', film: first ? first.title || '' : '' } };
}

const FILM_STILLS = ['c13', 'c15', 'c08', 'c09', 'c04', 'c18', 'c16', 'c11', 'c17', 'c19', 'c02', 'c05', 'c12', 'c03', 'c01'];
const FILM_DEMO = [['c13', 'The wedding film'], ['c15', 'The ceremony'], ['c16', 'The last dance'], ['c17', 'The teaser']];
function galSample(g, studio) {
  const w = g.words || {}, ok = v => /^[\w-]{1,40}$/.test(String(v || '')), num = v => Math.max(0, Math.min(60000, Number(v) || 0)), own = ok(g.id) ? (Array.isArray(g.items) ? g.items : []).filter(p => p && ok(p.id)).slice(0, 80).map(p => ({ id: String(p.id), kind: p.kind === 'video' ? 'video' : 'photo', w: num(p.w), h: num(p.h), title: cut(p.title, 80), stills: num(p.stills), locked: p.locked === true })) : [];
  const real = !!own.length, kind = ['photo', 'film', 'both'].includes(g.show) ? g.show : 'both', demo = () => { const turn = Math.round(num(g.turn)) % 60, spin = l => l.slice(turn % l.length).concat(l.slice(0, turn % l.length)), clips = turn ? spin(FILM_STILLS.slice(0, 12)) : FILM_DEMO.map(f => f[0]), films = FILM_DEMO.map((f, i) => [clips[i], f[1]]).map(f => ({ url: `/site-demo/${f[0]}.jpg`, clip: `/site-demo/${f[0]}.mp4`, later: `/site-demo/${f[0]}b.jpg`, w: 1600, h: 900, title: f[1] })), stills = spin(FILM_STILLS).map(c => ({ url: `/site-demo/${c}.jpg`, w: 1600, h: 900 })), photos = kind === 'film' ? stills : spin(GAL_DEMO).map(DP); return { photos, films: kind === 'photo' ? [] : films, nP: kind === 'film' ? 0 : 412, nF: kind === 'photo' ? 0 : films.length, cover: photos[0], words: { count: '412', films: kind === 'photo' ? '' : '4 films', film: films[0].title } }; };
  const G = real ? galleryParts(own, g.cover, g.main, (i, v) => ({ id: i.id, url: `/api/galleries/${g.id}/i/${i.id}/${v}`, w: i.w, h: i.h })) : demo();   // a real gallery shows what its client will see, blanks and all
  return Object.assign(G, { real, sections: (Array.isArray(g.sections) ? g.sections : []).map(x => cut(x, 60)).filter(Boolean).slice(0, 8), words: Object.assign({ name: cut(w.name, 120) || 'Ava & Ryan', first: cut(w.first, 60) || 'Ava', second: cut(w.second, 60) || (cut(w.first, 60) ? '' : 'Ryan'), last: cut(w.last, 60), date: cut(w.date, 60) || (real ? '' : 'October 9, 2027'), studio: cut(studio, 80) || 'Your studio' }, G.words) });
}
export function siteHtml(d, url, o) {
  o = o || {}; const pv = !!o.preview, s = d.site || {}, t = TEMPLATES[s.template] ? s.template : 'editorial', name = cut(d.name, 80) || 'Studio', SM = SAMPLE[t], pages = pagesOf(s), page = pages.find(p => p.slug === (o.page || '')); if (!page) return null;
  const D = o.doc || null, G = o.gallery || null;   // a gallery's page: the same canvases, drawn round one client's photos
  const base = o.base == null ? '' : o.base, href = p => (p.slug ? base + (o.sub || '/') + p.slug : base || '/'), place = cut(s.place, 80), // "The contact form" is a contact section, or a canvas with a form on it, on this page or on another.
    formOn = p => p.blocks.find(b => !b.off && (b.type === 'contact' || (b.type === 'free' && (b.els || []).some(e => e && e.t === 'form')))), cHere = formOn(page), cPage = cHere ? page : pages.find(formOn) || pages[0], cId = b => (b ? (/^[\w-]{1,40}$/.test(String(b.id || '')) ? String(b.id) : 'contact') : 'contact'), toForm = cHere ? '#' + cId(cHere) : G ? '#g-photos' : o.doc ? (o.doc.kind === 'contract' ? '#dd-sign' : page.blocks.some(b => b.type === 'dpacks' && !b.off) ? '#dd-packs' : '#dd-email') : href(cPage) + '#' + cId(formOn(cPage));
  const packs = (d.packages || []).slice(0, 6), from = packs.map(p => p.price).filter(Boolean)[0]; let btnText = 'Check your date', firstPic = null, n = 0;
  page.blocks.concat(pages[0].blocks).map(b => { if (b.type !== 'free' || !b.over) return b; const el = (b.els || []).find(e => e && e.t === 'btn'); return { type: 'hero', button: el && el.text }; }).forEach(b => { if (b.type === 'hero' && cut(b.button, 30) && btnText === 'Check your date') btnText = cut(b.button, 30); });
  // In the owner's preview every block is marked so the builder can find it, and every piece of text says where it is saved.
  const E = (b, k, ml) => (pv ? ` data-e="${esc(b.id)}:${k}"${ml ? ' data-ml' : ''}` : ''), SE = k => (pv ? ` data-e="@:${k}"` : ''), sam = on => (pv && on ? ' data-s' : ''), P = (b, k) => (pv ? ` data-pic="${esc(b.id)}:${k}"` : '');
  const VV = b => (/^[a-z0-9-]{1,16}$/.test(String(b.v || '')) ? ' v-' + b.v : '');
  const H = (b, def, mx) => `${cut(b.kick, 60) ? `<p class="sec-kick" data-in${E(b, 'kick')}>${esc(cut(b.kick, 60))}</p>` : ''}<h2 data-in${E(b, 'title')}>${esc(cut(b.title, mx || 60) || def)}</h2>${cut(b.intro, 300) ? `<p class="sec-intro" data-in${E(b, 'intro', 1)}>${esc(cut(b.intro, 300))}</p>` : ''}`;
  const open = (b, cls, sample) => `<section class="${cls}${VV(b)}" id="${esc(b.id)}"${pv ? ` data-b="${esc(b.id)}" data-type="${b.type}"` : ''}${pv && sample ? ' data-sample' : ''}>${pv && sample ? '<span class="sample-tag" aria-hidden="true">Sample. Yours goes here.</span>' : ''}`;
  const next = `<p class="next" data-in><a class="btn ghost" href="${toForm}">${esc(btnText)}</a></p>`, list = v => (Array.isArray(v) ? v : []);
  const HV = { split: 1, full: 1, center: 1, type: 1, film: 1 }, WV = { grid: 1, masonry: 1, strip: 1 }, clip = v => (demoOk && /^\/site-demo\/c\d\d\.mp4$/.test(String(v || '')) ? String(v) : ''), yt = src => { const m = /youtube-nocookie\.com\/embed\/([\w-]+)/.exec(src); return m ? `${src}?autoplay=1&mute=1&loop=1&controls=0&playsinline=1&playlist=${m[1]}` : src + '&background=1&autoplay=1&loop=1&muted=1'; };
  const player = (src, title) => `<div class="film"><iframe src="${src}" title="${esc(title || 'Wedding film')}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>`, demoFilm = c => `<div class="film"><video src="${c}" poster="${c.replace('.mp4', '.jpg')}" muted loop playsinline autoplay></video></div>`;
  const cx = { pv, esc, cut, img, film, pages, page: page.id, href, toForm, forms: d.forms, styles: s.styles, embed: '/s/' + encodeURIComponent(d.slug || '') + '/embed/' };
  if (D) { cx.say = t => docSay(t, D.words || {}); cx.hash = D.hash || {}; }
  if (G) {
    const W = Object.assign({}, G.words), only = G.nF && !G.nP; W.initials = [W.first, W.second || W.last].map(w => String(w || '').trim().charAt(0).toUpperCase()).filter(Boolean).join(' & ');
    cx.has = k => (k === 'films' ? G.nF > 0 : k === 'photos' ? G.nP > 0 : true);
    cx.say = t => { t = String(t); if (only) t = asFilm(t); if (!G.nF) t = t.replace(/\s*(and|&|\+|,)\s*\{films\}/gi, '').replace(/\{films\}\s*(and|&|\+|,)\s*/gi, ''); if (only) t = t.replace(/\{count\} (photos|photographs|pictures)\s*(and|&|\+|,)\s*/gi, '').replace(/\s*(and|&|\+|,)\s*\{count\} (photos|photographs|pictures)/gi, '').replace(/\{count\} (photos|photographs|pictures)/gi, '{films}');
      return (W.second ? t : t.replace(/(^|\s)(and|&|\+)\s*\{second\}/gi, '').replace(/\{second\}/gi, () => W.last || '')).replace(/\{(name|first|second|date|studio|count|films|film|initials)\}/gi, (m, k) => W[k.toLowerCase()] || ''); };
    const ph = G.photos || [], fl = G.films || []; cx.auto = v => { const f = /^film(\d?)$/.exec(String(v)); if (f) return fl.length ? fl[(Number(f[1] || 1) - 1) % fl.length] : G.cover || ph[0] || null; return v === 'cover' ? G.cover || ph[0] || null : /^\d{1,3}$/.test(String(v)) && ph.length ? ph[(Number(v) - 1) % ph.length] : null; };
  }
  const draw = {
    dpacks: b => (D ? docPacks(b, D, pv) : ''), dterms: b => (D ? docTerms(b, D, pv) : ''),
    photos: b => (G && !(G.live && !G.nP && G.nF && page.blocks.some(x => x.type === 'gfilms' && !x.off)) ? photosHtml(b, G, pv, esc) : ''),   // nothing but films: the films section has them
    gfilms: b => (G && !(G.live && !G.nF) ? filmsHtml(b, G, pv, esc) : ''),
    hero: b => { const head = cut(b.headline, 120) || name, sub = cut(b.sub, 240), pic0 = img(b.image), pl = place || (pv ? SAMPLE_ALL.place : ''), v = HV[b.v] ? b.v : '', bg = film(b.video), cl = clip(b.clip), wantFilm = /^(film|reel|screen|letter|duo|frame|card|window|low)$/.test(b.v || ''), xs = list(b.images).map((x, i) => ({ i, p: img(x) })).filter(x => x.p).slice(0, 3), meta = cut(b.meta, 200).split(',').map(w => w.trim()).filter(Boolean).slice(0, 4), note = cut(b.note, 60); if (pic0 && !firstPic && !b._s.image) firstPic = pic0;
      const media = wantFilm && (cl || bg) ? (cl ? `<video src="${cl}" poster="${cl.replace('.mp4', '.jpg')}" muted loop playsinline autoplay></video>` : `<iframe src="${yt(bg)}" title="" tabindex="-1" allow="autoplay; fullscreen" aria-hidden="true"></iframe>`) : pic0 ? pic(b.image, '', '', true) : '';
      return `${open(b, 'hero' + (media ? '' : ' bare') + (v ? ' hv hv-' + v : ''), b._s.headline)}<div class="hero-media" data-drift${P(b, 'image')}>${media}</div>${xs.length ? `<div class="hero-extra">${xs.map((x, k) => `<div class="hx hx-${k + 1}"${b._s.images ? '' : P(b, 'images.' + x.i)}>${pic(x.p, '', '')}</div>`).join('')}</div>` : ''}<div class="hero-copy">${pl ? `<p class="kicker"${SE('place')}${sam(!place)}>${esc(pl)}</p>` : ''}<h1 data-len="${head.length > 36 ? 'l' : head.length > 20 ? 'm' : 's'}"${E(b, 'headline')}${sam(b._s.headline)}>${esc(head)}</h1>${sub || pv ? `<p class="lede"${E(b, 'sub', 1)}${sam(b._s.sub || !sub)}>${esc(sub || 'One or two lines under it.')}</p>` : ''}<a class="btn" href="${toForm}"${E(b, 'button')}>${esc(cut(b.button, 30) || btnText)}</a>${note ? `<p class="hero-note"${E(b, 'note')}${sam(b._s.note)}>${esc(note)}</p>` : ''}</div>${meta.length ? `<ul class="hero-meta"${sam(b._s.meta)}>${meta.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}</section>`; },
    band: b => { const words = cut(b.words, 200).split(',').map(w => w.trim()).filter(Boolean).slice(0, 8); return words.length ? `<div class="band"${pv ? ` data-b="${esc(b.id)}" data-type="band"` : ''} aria-hidden="true"><div class="band-run">${[0, 1].map(() => words.map(w => `<span>${esc(w)}</span>`).join('')).join('')}</div></div>` : ''; },
    work: b => { const work = list(b.photos).map(img).filter(Boolean).slice(0, 30), smp = b._s.photos; if (!work.length) return '';
      return `${open(b, 'work', smp)}${H(b, 'Recent work')}<div class="work-grid${WV[b.v] ? ' wv wv-' + b.v : ''}">${work.map((w, i) => (smp ? `<div class="shot" data-in style="--ar:${(w.w / w.h).toFixed(3)}">${pic(w, '', '')}</div>` : `<button class="shot" data-in data-full="${w.url}" style="--ar:${(w.w / w.h).toFixed(3)}" aria-label="Open photo ${i + 1}">${pic(w, '', '')}</button>`)).join('')}</div></section>`; },
    stories: b => { const its = list(b.items).map((x, i) => ({ i, title: cut(x && x.title, 80), place: cut(x && x.place, 80), text: cut(x && x.text, 200), pic: img(x && x.image) })).filter(x => x.title && (x.pic || pv)).slice(0, 6), smp = b._s.items; if (!its.length) return '';
      return `${open(b, 'stories', smp)}${H(b, 'Featured weddings')}<div class="story-grid">${its.map((x, k) => `<article class="story" data-in><span class="story-n" aria-hidden="true">${String(k + 1).padStart(2, '0')}</span><div class="story-pic"${smp ? '' : P(b, `items.${x.i}.image`)}>${x.pic ? pic(x.pic, '', x.title) : ''}</div><div class="story-txt"><h3${E(b, `items.${x.i}.title`)}${sam(smp)}>${esc(x.title)}</h3>${x.place || pv ? `<p class="story-place"${E(b, `items.${x.i}.place`)}${sam(smp)}>${esc(x.place || 'Where it was')}</p>` : ''}${x.text ? `<p class="story-text"${E(b, `items.${x.i}.text`, 1)}${sam(smp)}>${esc(x.text)}</p>` : ''}</div></article>`).join('')}</div></section>`; },
    films: b => { const films = list(b.items).map(f => ({ src: film(f && f.url ? f.url : f), cl: clip(f && f.clip), title: cut(f && f.title, 90), place: cut(f && f.place, 80) })).filter(f => f.src || f.cl).slice(0, 6); if (!films.length) return '';
      return `${open(b, 'films', b._s.items)}${H(b, 'Films')}<div class="film-grid">${films.map((f, k) => `<figure class="film-item" data-in><span class="film-n" aria-hidden="true">${String(k + 1).padStart(2, '0')}</span>${f.cl ? demoFilm(f.cl) : player(f.src, f.title)}${f.title ? `<figcaption><b class="film-title">${esc(f.title)}</b>${f.place ? `<span class="film-place">${esc(f.place)}</span>` : ''}</figcaption>` : ''}</figure>`).join('')}</div></section>`; },
    reel: b => { const src = film(b.video), cl = clip(b.clip), line = cut(b.line, 160); if (!src && !cl) return '';
      return `${open(b, 'reel', b._s.clip)}${cut(b.title, 60) || pv ? `<h2 data-in${E(b, 'title')}${sam(b._s.title)}>${esc(cut(b.title, 60) || 'Watch')}</h2>` : ''}<figure class="reel-item" data-in>${cl ? demoFilm(cl) : player(src, cut(b.title, 60))}${line || pv ? `<figcaption${E(b, 'line')}${sam(b._s.line || !line)}>${esc(line || 'A line about the day, so people have a reason to press play.')}</figcaption>` : ''}</figure></section>`; },
    points: b => { const pts = list(b.items).map((p, i) => ({ i, t: cut(p && p.t, 70), d: cut(p && p.d, 220) })).filter(p => p.t).slice(0, 4), smp = b._s.items; if (!pts.length) return '';
      return `${open(b, 'points', smp)}${H(b, SAMPLE_ALL.pointsTitle)}<div class="point-grid">${pts.map((p, k) => `<div class="point" data-in><span class="point-n" aria-hidden="true">${k + 1}</span><h3${E(b, `items.${p.i}.t`)}${sam(smp)}>${esc(p.t)}</h3>${p.d || pv ? `<p${E(b, `items.${p.i}.d`, 1)}${sam(smp)}>${esc(p.d || 'One line about it.')}</p>` : ''}</div>`).join('')}</div></section>`; },
    steps: b => { const pts = list(b.items).map((p, i) => ({ i, t: cut(p && p.t, 70), d: cut(p && p.d, 220) })).filter(p => p.t).slice(0, 5), smp = b._s.items; if (!pts.length) return '';
      return `${open(b, 'steps', smp)}${H(b, 'How it works')}<ol class="step-list">${pts.map((p, k) => `<li class="step" data-in><span class="step-n" aria-hidden="true">${k + 1}</span><div><h3${E(b, `items.${p.i}.t`)}${sam(smp)}>${esc(p.t)}</h3>${p.d || pv ? `<p${E(b, `items.${p.i}.d`, 1)}${sam(smp)}>${esc(p.d || 'One line about it.')}</p>` : ''}</div></li>`).join('')}</ol>${next}</section>`; },
    stats: b => { const its = list(b.items).map((x, i) => ({ i, n: cut(x && x.n, 14), l: cut(x && x.l, 60) })).filter(x => x.n).slice(0, 4), smp = b._s.items; if (!its.length) return '';
      return `${open(b, 'stats', smp)}<div class="stat-grid">${its.map(x => `<div class="stat" data-in><b${E(b, `items.${x.i}.n`)}${sam(smp)}>${esc(x.n)}</b><span${E(b, `items.${x.i}.l`)}${sam(smp)}>${esc(x.l || 'what it counts')}</span></div>`).join('')}</div></section>`; },
    press: b => { const names = cut(b.names, 240).split(',').map(w => w.trim()).filter(Boolean).slice(0, 8); if (!names.length) return '';
      return `${open(b, 'press', b._s.names)}<p class="press-label" data-in${E(b, 'title')}>${esc(cut(b.title, 40) || 'Featured in')}</p><p class="press-names" data-in${E(b, 'names')}${sam(b._s.names)}>${names.map(esc).join(', ')}</p></section>`; },
    about: b => { const vid = film(b.video), pic0 = img(b.image), txt = cut(b.text, 2400); if (!txt && !pic0 && !vid) return '';
      return `${open(b, 'about', b._s.text)}<div class="about-pic" data-in${vid ? '' : P(b, 'image')}>${vid ? player(vid, 'A video from ' + (cut(d.owner, 80) || name)) : pic0 ? pic(b.image, '', cut(d.owner, 80)) : ''}</div>${img(b.image2) ? `<div class="about-pic2" data-in${P(b, 'image2')}>${pic(b.image2, '', '')}</div>` : ''}<div class="about-copy" data-in>${cut(b.kick, 60) ? `<p class="sec-kick"${E(b, 'kick')}>${esc(cut(b.kick, 60))}</p>` : ''}<h2${E(b, 'title')}${sam(b._s.title)}>${esc(cut(b.title, 80) || 'About')}</h2>${pv ? `<div class="pv-text"${E(b, 'text', 1)}${sam(b._s.text)}>${esc(txt)}</div>` : para(txt, 2400)}${cut(b.sign, 60) ? `<p class="about-sign"${E(b, 'sign')}${sam(b._s.sign)}>${esc(cut(b.sign, 60))}</p>` : ''}${cut(b.facts, 240) ? `<ul class="about-facts"${sam(b._s.facts)}>${cut(b.facts, 240).split(',').map(w => w.trim()).filter(Boolean).slice(0, 6).map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}${next}</div></section>`; },
    packs: b => (packs.length ? `${open(b, 'packs')}${H(b, 'Collections')}<div class="pack-grid">${packs.map(p => `<article class="pack" data-in><h3>${esc(cut(p.name, 80))}</h3>${p.price ? `<p class="price">From ${esc(p.price)}</p>` : ''}<p>${esc(cut(p.desc, 400))}</p></article>`).join('')}</div>${cut(b.note, 240) ? `<p class="pack-note" data-in${E(b, 'note', 1)}>${esc(cut(b.note, 240))}</p>` : ''}${next}</section>` : ''),
    reviews: b => { const rs = list(b.items).map((r, i) => ({ i, name: cut(r && r.name, 80), text: cut(r && r.text, 600) })).filter(r => r.text).slice(0, 6), smp = b._s.items; if (!rs.length) return '';
      const rp0 = img(b.image); return `${open(b, 'reviews' + (b.v === 'single' ? ' rv-single' : ''), smp)}${rp0 ? `<div class="review-pic" data-in${P(b, 'image')}>${pic(b.image, '', '')}</div>` : ''}${H(b, 'Kind words')}<div class="review-grid">${rs.map(r => `<figure class="review" data-in><blockquote${E(b, `items.${r.i}.text`, 1)}${sam(smp)}>${esc(r.text)}</blockquote>${r.name || pv ? `<figcaption${E(b, `items.${r.i}.name`)}${sam(smp)}>${esc(r.name || 'Who said it')}</figcaption>` : ''}</figure>`).join('')}</div></section>`; },
    faq: b => { const fs = list(b.items).map((f, i) => ({ i, q: cut(f && f.q, 160), a: cut(f && f.a, 900) })).filter(f => f.q && (f.a || pv)).slice(0, 10), smp = b._s.items; if (!fs.length) return '';
      return `${open(b, 'faq', smp)}${H(b, 'Questions')}<div class="faq-list">${fs.map(f => (pv ? `<div class="faq-open" data-in><h3${E(b, `items.${f.i}.q`)}${sam(smp)}>${esc(f.q)}</h3><div class="pv-text"${E(b, `items.${f.i}.a`, 1)}${sam(smp)}>${esc(f.a || 'The answer.')}</div></div>` : `<details data-in><summary>${esc(f.q)}</summary>${para(f.a, 900)}</details>`)).join('')}</div></section>`; },
    free: b => drawCanvas(b, cx),   // every piece placed by hand: src/canvas.js
    text: b => { const ti = cut(b.title, 120), tx = cut(b.text, 2400), bt = cut(b.button, 30); if (!ti && !tx) return ''; const to = pages.find(p => p.slug && p.slug === b.link);
      return `${open(b, 'words', b._s.title)}<div class="words-in" data-in><h2${E(b, 'title')}${sam(b._s.title)}>${esc(ti)}</h2>${pv ? `<div class="pv-text"${E(b, 'text', 1)}${sam(b._s.text)}>${esc(tx)}</div>` : para(tx, 2400)}${bt || pv ? `<p class="next"><a class="btn" href="${to ? href(to) : toForm}"${E(b, 'button')}${sam(!bt)}>${esc(bt || btnText)}</a></p>` : ''}</div></section>`; },
    photo: b => { const p0 = img(b.image); if (!p0) return ''; const cap = cut(b.caption, 160);
      return `${open(b, 'wide', b._s.image)}<figure class="wide-pic" data-in${P(b, 'image')}>${pic(b.image, '', cap)}${cap || pv ? `<figcaption${E(b, 'caption')}${sam(!cap)}>${esc(cap || 'A line under the photo, or leave it empty.')}</figcaption>` : ''}</figure></section>`; },
    cta: b => { const p0 = img(b.image), cl = b.v === 'film' ? clip(b.clip) : '', ti = cut(b.title, 120), tx = cut(b.text, 300); if (!ti && !p0 && !cl) return '';
      return `${open(b, 'cta' + (p0 || cl ? '' : ' bare'), b._s.image)}<div class="cta-media"${P(b, 'image')}>${cl ? `<video src="${cl}" poster="${cl.replace('.mp4', '.jpg')}" muted loop playsinline autoplay></video>` : p0 ? pic(b.image, '', '') : ''}</div><div class="cta-copy" data-in><h2${E(b, 'title')}${sam(b._s.title)}>${esc(ti || 'Tell me about your day')}</h2>${tx || pv ? `<p${E(b, 'text', 1)}${sam(!tx)}>${esc(tx || 'One line that says what happens next.')}</p>` : ''}<a class="btn" href="${toForm}"${E(b, 'button')}>${esc(cut(b.button, 30) || btnText)}</a></div></section>`; },
    contact: b => `${open(b, 'contact' + (img(b.image) ? ' has-pic' : ''))}${img(b.image) ? `<div class="contact-pic" data-in${P(b, 'image')}>${pic(b.image, '', '')}</div>` : ''}<div class="contact-copy" data-in><h2${E(b, 'title')}>${esc(cut(b.title, 80) || 'Tell me about your day')}</h2>${pv ? `<div class="pv-text"${E(b, 'text', 1)}${sam(!cut(b.text, 600))}>${esc(cut(b.text, 600) || 'Fill this out and I will reply within a day.')}</div>` : para(b.text, 600)}${from ? `<p class="from">Collections start at ${esc(from)}.</p>` : ''}${d.booking && d.slug ? `<p><a class="btn ghost" href="/book/${esc(d.slug)}"${pv ? ' tabindex="-1"' : ''}>Book a call</a></p>` : ''}</div><div class="contact-form" data-in>${pv ? `<div class="form-standin" aria-hidden="true"><i></i><i></i><i></i><i class="tall"></i><b>${d.formToken ? 'Your inquiry form shows here' : d.email ? 'A button to email you shows here' : 'Make an inquiry form under Setup, then Forms, and it shows here'}</b></div>` : d.formToken ? `<script src="/embed.js" data-form="${esc(d.formToken)}"></script>` : d.email ? `<a class="btn" href="mailto:${esc(d.email)}">Email ${esc(d.email)}</a>` : ''}</div></section>`
  };
  // In the preview, whatever a block has not been given yet is filled from samples: the template's own if the site was started
  // from one, else the general ones. `_s` remembers which fields those were. On the public page nothing is filled.
  const tplPage = pv && TPL[s.tpl] ? (TPL[s.tpl].pages.find(p => p.slug === page.slug) || null) : null, blank = v => v == null || v === '' || (Array.isArray(v) && !v.some(x => x && (typeof x !== 'object' || Object.values(x).some(y => y && typeof y !== 'object' ? String(y).trim() : y))));
  const fill = b => { b._s = {}; if (!pv || b.type === 'free') return b; const own = tplPage && tplPage.blocks.find(x => x.id === b.id), smp = Object.assign({}, DEF(b.type, t, SM), own && own.s); if (own && b.type === 'hero' && !own.s.clip) delete smp.clip; Object.keys(smp).forEach(k => { if (blank(b[k])) { b[k] = smp[k]; b._s[k] = 1; } }); return b; };
  const offBar = b => (pv ? `<div class="sb-off" data-off="${esc(String(b.id || ''))}"><span>Hidden: ${esc(BLOCKS[b.type])}</span><button type="button" data-show>Show it again</button></div>` : '');
  // Canvases used on every page: a header of the studio's own above, a footer of its own below.
  const every = k => (((s.every || {})[k]) || []).filter(b => b && b.type === 'free').slice(0, 6), top = every('top'), low = every('bottom'), hideNav = G || D || (s.navOff && (pv || top.length)), hideFoot = G || D || (s.footOff && (pv || low.length));
  demoOk = pv; let body; try { body = top.concat(page.blocks, low).map(b => b.off ? offBar(b) : draw[b.type](fill(Object.assign({}, b, { id: /^[\w-]{1,40}$/.test(String(b.id || '')) ? String(b.id) : 'b' + (n++) })))).filter(Boolean).join('\n'); } finally { demoOk = false; }
  const sheets = `${[].concat(FONTS[t]).map(f => `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${f}&display=swap">`).join('\n')}
<link rel="stylesheet" href="/css/site.css">${NEW5[t] ? '\n<link rel="stylesheet" href="/css/site5.css">' : ''}${NEW6[t] ? '\n<link rel="stylesheet" href="/css/site6.css">' : ''}${G ? '\n<link rel="stylesheet" href="/css/gallery.css">' : ''}${D ? '\n<link rel="stylesheet" href="/css/doc.css">' : ''}${ownFonts(s, d.fonts, canvasFonts(page.blocks.concat(top, low), s.styles))}${sitePalette(s.pal)}`;
  // The gallery page (public/js/gallery.js) puts these parts in place itself, after the client has the password, so nothing shows before that.
  if (G && !pv) return { t, n: !!NEW5[t], m: !!NEW6[t], head: sheets, body: body + '<div class="lightbox" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="Photo"><button id="lb-x" aria-label="Close">Close</button><img alt=""></div>' };
  // What search engines and shared links show, when the opening is a canvas.
  const cvEls = page.blocks.filter(b => b.type === 'free' && !b.off).flatMap(b => (b.els || []).filter(e => e && !e.smp)); if (!firstPic) firstPic = img((cvEls.find(e => e.t === 'img' && img(e.src)) || {}).src) || null; const cvText = cut((cvEls.find(e => e.t === 'text' && !/^h/.test(e.role || '') && String(e.text || '').length > 40) || {}).text, 170).replace(/[*_]{1,2}/g, '');
  const seo = page.seo || {}, title = cut(o.docTitle, 120) || cut(seo.title, 70) || (page.slug ? `${page.title} · ${name}` : `${name}${place ? ' · ' + place : ''}`), heroSub = cut((page.blocks.find(b => b.type === 'hero') || {}).sub, 240), desc = cut(seo.desc, 170) || heroSub || cvText || `${name}: wedding photography and film${place ? ' in ' + place : ''}.`;
  const menu = pages.filter(p => p.nav), anchors = [['work', 'Work'], ['films', 'Films'], ['about', 'About'], ['packs', 'Collections'], ['contact', 'Contact']].map(a => { const b = page.blocks.find(x => x.type === a[0]); return b && body.includes(`id="${b.id}"`) ? ['#' + b.id, a[1]] : null; }).filter(Boolean);
  const links = menu.length > 1 ? menu.map(p => [href(p), p.slug ? p.title : 'Home', p.id === page.id]) : anchors;
  const socials = ['instagram', 'tiktok', 'facebook', 'youtube', 'pinterest', 'vimeo'].map(k => [k, social((s.social || {})[k])]).filter(x => x[1]);
  const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'ProfessionalService', name, url, description: desc, areaServed: place || undefined, image: firstPic ? new URL(firstPic.url, url).href : undefined }).replace(/</g, '\\u003c');
  const b0 = page.blocks.find(b => !b.off) || {}, opens = b0.type === 'hero' || (b0.type === 'free' && !!b0.over), navC = b0.type === 'free' && b0.over && /^#[0-9a-f]{6}$/i.test(String(b0.nav || '')) ? b0.nav : '';   // the menu's color while it lies over the opening
  return `<!DOCTYPE html>
<html lang="en" data-t="${t}"${NEW5[t] ? ' data-n' : ''}${NEW6[t] ? ' data-m' : ''}${pv ? ' data-preview' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">${firstPic ? `<meta property="og:image" content="${esc(new URL(firstPic.url, url).href)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${sheets}${navC ? `<style>.nav:not(.solid):not(.open):not(.plain){color:${navC}!important}</style>` : ''}
<link rel="icon" href="/icon-192.png">
${D ? '<meta name="robots" content="noindex">' : ''}${pv || D ? '' : `<script type="application/ld+json">${ld}</script>`}
</head>
<body${pv || !d.tags ? '' : ` data-count="${cx.embed}_count"`}>
<a class="skip" href="#main">Skip to the content</a>
${hideNav ? '<!-- the studio made its own header -->' : `<header class="nav${opens ? '' : ' plain'}" id="nav"><a class="brand" href="${esc(href(pages[0]))}">${esc(name)}</a><nav aria-label="${menu.length > 1 ? 'Pages' : 'Sections'}">${links.map(l => `<a href="${esc(l[0])}"${l[2] ? ' aria-current="page"' : ''}>${esc(l[1])}</a>`).join('')}</nav><button class="menu" id="menu" aria-expanded="false" aria-controls="nav">Menu</button></header>`}
<main id="main"${opens || hideNav ? '' : ' class="no-hero"'}>
${body}
</main>
${hideFoot ? '' : `<footer class="foot"><p class="foot-name" style="--n:${Math.max(6, name.length)}">${esc(name)}</p>${links.length ? `<nav class="foot-nav" aria-label="Footer">${links.map(l => `<a href="${esc(l[0])}">${esc(l[1])}</a>`).join('')}<a href="${toForm}">${esc(btnText)}</a></nav>` : ''}<p>${[esc(place), socials.map(x => `<a href="${esc(x[1])}" rel="noopener">${x[0][0].toUpperCase() + x[0].slice(1)}</a>`).join(' ')].filter(Boolean).join(' · ')}</p><p class="small">© ${new Date().getFullYear()} ${esc(name)}</p></footer>`}
<div class="lightbox" id="lightbox" hidden role="dialog" aria-modal="true" aria-label="Photo"><button id="lb-x" aria-label="Close">Close</button><img alt=""></div>
<script src="/js/site.js"></script>${D && D.pdf ? '<script src="/js/print.js"></script>' : ''}
</body>
</html>`;
}

/* ---------- A site written as free code ----------
   The owner's own Claude may replace the designed site with files it writes itself: any HTML, CSS and JavaScript. Code like
   that must never share an address with the CRM login, because a script there could act as the logged-in owner. So:
   - at /s/<studio> (the address shared with the CRM) the files are served inside a locked box (CODE_BOX): scripts run, but
     the page has no cookies or saved data and counts as another site, exactly like a public form;
   - on the studio's own domain the files are served as they are, with no limits, and that domain then serves the site and
     nothing else: every CRM address on it is sent to the CRM's own address (see `gate`). */
export const SITE_SQL3 = [`alter table site_domains add column home text`];
const CODE_NAME = /^[a-z0-9][a-z0-9._-]{0,60}\.(html|css|js|json|txt|svg|xml|webmanifest)$/, CODE_TYPE = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', xml: 'application/xml', webmanifest: 'application/manifest+json' };
export const CODE_BOX = 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-top-navigation-by-user-activation';
const codeOf = s => (s && s.mode === 'code' && s.code && s.code.files && typeof s.code.files === 'object' && typeof s.code.files['index.html'] === 'string' ? s.code.files : null);
function sendCode(res, files, pg, o) { pg = String(pg || ''); const name = !pg ? 'index.html' : pg.includes('.') ? pg : pg + '.html'; if (!CODE_NAME.test(name) || typeof files[name] !== 'string') return false; let body = files[name]; const ext = name.split('.').pop();
  if (ext === 'html' && o.base && !/<base\b/i.test(body)) body = /<head[^>]*>/i.test(body) ? body.replace(/<head[^>]*>/i, m => m + `<base href="${o.base}">`) : `<base href="${o.base}">` + body;
  res.set(Object.assign({ 'Cache-Control': o.draft ? 'no-store' : 'public, max-age=120', 'X-Robots-Tag': o.draft ? 'noindex' : 'all', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' }, o.own ? {} : { 'Content-Security-Policy': CODE_BOX })).type(CODE_TYPE[ext]).send(body); return true; }

export function mountSite(app, d) {
  const { q, auth, staff, owner, sameSite, limit, wrap, HttpError, baseUrl, data, studioBySlug, checkUrl } = d;
  const send = (res, html, cache) => res.set({ 'Content-Security-Policy': CSP, 'Cache-Control': cache || 'no-store', 'X-Frame-Options': 'DENY' }).type('html').send(html);
  const hostOf = req => String(req.get('host') || '').toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  // The front page of an attached domain is that studio's site. Returns false when this address is not one.
  d.front.fn = async (req, res, pg) => { pg = pg || ''; const host = hostOf(req), row = host ? (await q('select studio_id from site_domains where host=$1', [host]))[0] : null; if (!row) return false; const dd = await data(row.studio_id, baseUrl(req)); if (!dd || !dd.site || !dd.site.on) return false; if (codeOf(dd.site)) return sendCode(res, codeOf(dd.site), pg, {}); /* reached only while `gate` has not taken this address over yet, so the CRM may still answer here: locked box */ const html = siteHtml(dd, 'https://' + host + (pg ? '/site/' + pg : '/'), { page: pg, base: '', sub: '/site/' }); if (!html) return false; send(res, html, 'public, max-age=300'); return true; };
  // A page other than the first one, on the studio's own domain. Any other address there still leads to the CRM.
  app.get('/site/:page', limit('site', 600, 6e4), wrap(async (req, res) => { if (!(await d.front.fn(req, res, String(req.params.page || '-')))) throw new HttpError(404, 'That page does not exist.'); }));
  const pubPage = async (req, res) => { const st = await studioBySlug(req.params.slug).catch(() => null), dd = st ? await data(st.id, baseUrl(req)) : null; if (!dd || !dd.site || !dd.site.on) throw new HttpError(404, 'This website is not published.'); const host = (await q('select host from site_domains where studio_id=$1 and live=1', [st.id]))[0], pg = String(req.params.page || ''); if (codeOf(dd.site)) { if (!sendCode(res, codeOf(dd.site), pg, { base: '/s/' + st.slug + '/' })) throw new HttpError(404, 'That page does not exist.'); return; } const html = siteHtml(dd, host ? 'https://' + host.host + (pg ? '/site/' + pg : '/') : baseUrl(req) + '/s/' + st.slug + (pg ? '/' + pg : ''), { page: pg, base: '/s/' + st.slug }); if (!html) throw new HttpError(404, 'That page does not exist.'); send(res, html, 'public, max-age=300'); };
  // The owner's look at free code before it is published: the same locked box, behind a long random key that only the owner's CRM holds.
  const draftCode = async (req, res) => { const st = await studioBySlug(req.params.slug).catch(() => null), key = String(req.params.key || ''), dd = st && key.length >= 24 ? await data(st.id, baseUrl(req), true) : null, c = dd && dd.site && dd.site.code; if (!c || c.key !== key || !c.files || !sendCode(res, c.files, String(req.params.file || ''), { draft: true, base: '/s/' + st.slug + '/draft/' + key + '/' })) throw new HttpError(404, 'That page does not exist.'); };
  app.get('/s/:slug/draft/:key', limit('site', 600, 6e4), wrap(draftCode)); app.get('/s/:slug/draft/:key/:file', limit('site', 600, 6e4), wrap(draftCode));
  // The visit counter: a hidden page in the locked box. It may load two pictures, one from Meta and one from Google, and nothing else.
  app.get('/s/:slug/embed/_count', limit('scount', 600, 6e4), wrap(async (req, res) => { const st = await studioBySlug(req.params.slug).catch(() => null), dd = st ? await data(st.id, baseUrl(req)) : null, t = dd && dd.site && dd.site.on ? dd.tags : null; if (!t) throw new HttpError(404, 'Not found.');
    const v = (k, n) => String(req.query[k] || '').slice(0, n), e = encodeURIComponent, now = Date.now(), pics = [];
    if (t.meta) pics.push(`https://www.facebook.com/tr/?id=${e(t.meta)}&ev=PageView&dl=${e(v('u', 600))}&rl=${e(v('r', 600))}&if=false&ts=${now}${v('c', 300) ? '&fbc=' + e(`fb.1.${now}.${v('c', 300)}`) : ''}&noscript=1`);
    if (t.ga) pics.push(`https://www.google-analytics.com/g/collect?v=2&tid=${e(t.ga)}&cid=${e(/^\d+\.\d+$/.test(v('id', 40)) ? v('id', 40) : '1.' + now)}&sid=${Math.floor(now / 18e5)}&sct=1&seg=1&_s=1&en=page_view&dl=${e(v('u', 600))}&dr=${e(v('r', 600))}&dt=${e(v('t', 200))}`);
    res.set({ 'Content-Security-Policy': "default-src 'none'; img-src https://www.facebook.com https://www.google-analytics.com; sandbox; frame-ancestors 'self'", 'X-Frame-Options': 'SAMEORIGIN', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }).type('html').send('<!DOCTYPE html><title></title>' + pics.map(u => `<img src="${esc(u)}" alt="" width="1" height="1">`).join('')); }));
  // Code the studio pasted into a Code piece on its published site. It is a page of its own in the same locked box as a code site:
  // scripts run, but with no cookies, no saved data and no way to reach the page around it.
  app.get('/s/:slug/embed/:id', limit('site', 600, 6e4), wrap(async (req, res) => { const st = await studioBySlug(req.params.slug).catch(() => null), dd = st ? await data(st.id, baseUrl(req)) : null, s = dd && dd.site && dd.site.on ? dd.site : null; let hit = null;
    if (s) pagesOf(s).flatMap(p => p.blocks).concat((s.every || {}).top || [], (s.every || {}).bottom || []).forEach(b => { if (b && b.type === 'free' && Array.isArray(b.els)) b.els.forEach(e => { if (e && e.t === 'code' && e.id === String(req.params.id)) hit = e; }); }); if (!hit) throw new HttpError(404, 'Not found.');
    res.set({ 'Content-Security-Policy': CODE_BOX + "; frame-ancestors 'self'", 'X-Frame-Options': 'SAMEORIGIN', 'Cache-Control': 'public, max-age=120', 'X-Robots-Tag': 'noindex' }).type('html').send('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0}</style>' + String(hit.code || '').slice(0, 100000)); }));
  app.get('/s/:slug', limit('site', 600, 6e4), wrap(pubPage)); app.get('/s/:slug/:page', limit('site', 600, 6e4), wrap(pubPage));
  // An address that runs the studio's own code serves the site and nothing else. Asked for anything that belongs to the CRM,
  // it sends the browser to the CRM's own address. What it knows about a host is kept for half a minute, so for the first
  // 45 seconds after a code site is published (`codeAt`) the code still runs in the locked box: by then every copy of this
  // worker has stopped serving the CRM on that address. No `codeAt` means the box stays on.
  const gates = new Map(), isHome = h => !h || h === 'localhost' || h === '127.0.0.1' || /(^|\.)workers\.dev$/.test(h);
  d.gate.fn = async (req, res, next) => { try { const host = hostOf(req), p = req.path; if (isHome(host)) return next();
      if (p === '/healthz' || p.startsWith('/api/public/') || p.startsWith('/f/') || p.startsWith('/blog/') || p.startsWith('/d/') || p === '/embed.js' || /^\/(js|css|site-demo)\//.test(p) || /^\/icon[\w.-]*$/.test(p)) return next();   // these work the same on every address, so nothing is looked up for them
      await d.init(); let c = gates.get(host);
      if (!c || Date.now() - c.at > 30000) { const row = (await q('select studio_id, home from site_domains where host=$1', [host]))[0]; let files = null, dd0 = null; if (row) { dd0 = await data(row.studio_id, 'https://' + host); files = dd0 && dd0.site && dd0.site.on ? codeOf(dd0.site) : null; } c = { at: Date.now(), files, home: (row && row.home) || '', since: files ? Number(dd0.site.codeAt) || Infinity : 0 }; if (gates.size > 300) gates.clear(); gates.set(host, c); }
      if (!c.files) return next(); const read = req.method === 'GET' || req.method === 'HEAD', own = Date.now() - c.since > 45000;
      if (read && !p.slice(1).includes('/') && sendCode(res, c.files, p.slice(1), { own })) return;
      if (read && c.home && /^https:\/\/[\w.-]+(:\d+)?$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.home)) return res.redirect(c.home + p);
      res.status(404).type('txt').send('Not found'); } catch (e) { next(e); } };
  // One page of the designed site as plain HTML, for the owner's Claude to start free code from.
  d.gate.html = async (sid, base, page) => { const dd = await data(sid, base, true), slug = dd.slug || ''; return siteHtml(Object.assign({}, dd, { site: Object.assign({}, dd.site, { mode: '' }) }), base + '/s/' + slug, { page: String(page || ''), base: '/s/' + slug }); };
  // The owner's view of the site as it would look, published or not.
  app.get('/api/site/preview', auth, staff, wrap(async (req, res) => { const dd = await data(req.user.studio_id, baseUrl(req), true), t = String(req.query.t || ''); if (TEMPLATES[t]) dd.site = Object.assign({}, dd.site, { template: t }); const html = siteHtml(dd, baseUrl(req) + '/', { preview: true, page: String(req.query.p || ''), base: '/api/site/preview', sub: '?p=' }); if (!html) throw new HttpError(404, 'That page does not exist.'); send(res, html); }));
  // The builder's picture of the site: the page as it would be drawn from what is on the owner's screen right now, saved or not.
  // It is sent back as text for the builder to show. Nothing is stored, and what was posted goes through the same rules as a saved site.
  app.post('/api/site/preview', auth, staff, sameSite, limit('sprev', 900, 6e4), wrap(async (req, res) => { const dd = await data(req.user.studio_id, baseUrl(req), true), b = req.body || {}; if (b.tpl && tplSite(String(b.tpl))) dd.site = tplSite(String(b.tpl)); else if (b.site && typeof b.site === 'object' && !Array.isArray(b.site) && JSON.stringify(b.site).length < 1500000) dd.site = b.site; if (TEMPLATES[b.t]) dd.site = Object.assign({}, dd.site, { template: b.t }); const html = siteHtml(dd, baseUrl(req) + '/', { preview: !(b.live === true && b.doc), page: String(b.page || ''), base: '#', sub: 'page-', gallery: b.gallery && typeof b.gallery === 'object' ? galSample(b.gallery, dd.name) : null, doc: b.doc && typeof b.doc === 'object' ? Object.assign(docClean(b.doc), b.live === true ? { live: true } : {}) : null }); if (!html) throw new HttpError(404, 'That page does not exist.'); res.json({ html: b.tpl ? html.replace(' data-preview', ' data-preview data-tplview') : html }); }));
  app.get('/api/site/templates', auth, staff, wrap(async (req, res) => { res.json({ templates: tplList() }); }));
  app.get('/api/site', auth, staff, wrap(async (req, res) => { const h = (await q('select host, live, home from site_domains where studio_id=$1', [req.user.studio_id]))[0]; if (h && !h.home && hostOf(req) !== h.host) await q('update site_domains set home=$1 where host=$2', [baseUrl(req), h.host]); res.json({ domain: h ? h.host : '', live: !!(h && h.live) }); }));
  // Asks the domain for this CRM's own health answer. Only when it answers are links (galleries, the site's address) switched to it.
  app.post('/api/site/domain/check', auth, owner, sameSite, limit('sdom', 20, 36e5), wrap(async (req, res) => {
    const h = (await q('select host from site_domains where studio_id=$1', [req.user.studio_id]))[0]; if (!h) throw new HttpError(400, 'Save your domain first.'); let live = false;
    try { const r = await fetch(checkUrl(h.host), { redirect: 'manual', signal: AbortSignal.timeout(8000) }), j = r.ok ? await r.json().catch(() => null) : null; live = !!(j && j.ok === true && j.version); } catch (e) { live = false; }
    await q('update site_domains set live=$1 where host=$2', [live ? 1 : 0, h.host]); res.json({ domain: h.host, live });
  }));
  app.post('/api/site/domain', auth, owner, sameSite, limit('sdom', 20, 36e5), wrap(async (req, res) => {
    const host = String((req.body || {}).host || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    if (host) { if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host) || /workers\.dev$|pages\.dev$/.test(host)) throw new HttpError(400, 'Type the domain on its own, like yourstudio.com.'); if ((await q('select 1 from site_domains where host=$1 and studio_id<>$2', [host, req.user.studio_id])).length) throw new HttpError(400, 'That domain is already attached to another studio.'); }
    await q('delete from site_domains where studio_id=$1', [req.user.studio_id]);
    if (host) { await q('insert into site_domains(host, studio_id, created_at, home) values($1,$2,$3,$4)', [host, req.user.studio_id, new Date().toISOString(), hostOf(req) === host ? '' : baseUrl(req)]); }
    res.json({ domain: host, live: false });
  }));
}
