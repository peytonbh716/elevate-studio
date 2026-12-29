'use strict';
/* Starting content: templates every studio needs, plus an optional set of clearly marked sample clients. */
/* The starter emails a person writes themselves (the ones before and just after booking), short and plain, the way a working
   photographer writes: reply fast, ask one question, say what you mean. Payment and appointment emails keep their own wording.
   Templates, Emails has a button that puts this wording into the starter emails of a studio that already exists. */
const STARTER_EMAIL_COPY = {
  e1: ['Got your message, {{client.firstName}}', 'Hey {{client.firstName}},\n\nJust got your message, and congrats! I would love to hear more about what you two are planning.\n\nOne quick question so I can point you the right way: what matters most to you about how your day is captured?\n\nI answer every message myself, so you will hear from me again shortly. If it is easier to talk it through, grab a time here: {{scheduler.link}}\n\n{{studio.owner}}'],
  e2: ['Hey', 'Hey {{client.firstName}},\n\nJust making sure my last email did not land in spam. Are you still looking for someone for {{event.date}}?\n\n{{studio.owner}}'],
  e3: ['Quick question', 'Hey {{client.firstName}},\n\nWhat is the one thing you do not want to miss on the day? Tell me that and I can tell you exactly how I would cover it.\n\n{{studio.owner}}'],
  e19: ['Still interested?', 'Hey {{client.firstName}},\n\nJust checking in. Are you still interested? A yes or a no is completely fine. I just do not want to leave you hanging.\n\n{{studio.owner}}'],
  e20: ['{{event.date}}', 'Hey {{client.firstName}},\n\nI am working out my calendar around {{event.date}} and wanted to check with you first. Should I keep it open for you?\n\n{{studio.owner}}'],
  e21: ['Should I close this out?', 'Hey {{client.firstName}},\n\nI have not heard back, so I am guessing the timing is not right or you found someone, and that is completely okay. This is my last email.\n\nIf I have that wrong, just reply and we will pick up right where we left off.\n\n{{studio.owner}}'],
  e22: ['Great talking with you', 'Hey {{client.firstName}},\n\nLoved talking with you today. Everything we went over is in your proposal here: {{portal.link}}\n\nYou can pick your option, sign, and make the first payment in one go. Once that is done, {{event.date}} is yours.\n\nAny questions at all, just reply here.\n\n{{studio.owner}}'],
  e23: ['Any questions?', 'Hey {{client.firstName}},\n\nDid you get a chance to look through the proposal? If anything is unclear, or you want to change something, tell me and I will sort it out.\n\nAre you two ready to book?\n\n{{studio.owner}}'],
  e24: ['Missed you today', 'Hey {{client.firstName}},\n\nI was on our call today and did not catch you. No stress, things come up.\n\nWant to grab a new time? Pick one here: {{scheduler.link}}\n\n{{studio.owner}}'],
  e4: ['Your proposal is ready', 'Hey {{client.firstName}},\n\nYour proposal is ready: {{portal.link}}\n\nPick the option that fits, sign, and make the first payment, all in one place. Your date is held as soon as the first payment is in.\n\nQuestions? Just reply.\n\n{{studio.owner}}'],
  e5: ['You are booked!', 'Hey {{client.firstName}},\n\nIt is official. Your first payment is in and {{event.date}} is yours. I am so excited for this one.\n\nHere is what happens next:\n\n1. I will send a short questionnaire so I have the details I need.\n2. Closer to the date, we go over the plan together.\n3. The week before, I confirm times and anything that changed.\n\nEverything lives in your portal: {{portal.link}}\n\n{{studio.owner}}'],
  e6: ['A few questions for you', 'Hey {{client.firstName}},\n\nWhen you have ten minutes, fill in the questionnaire in your portal: {{portal.link}}\n\nIt tells me who matters most, what the day looks like, and anything I should know going in.\n\n{{studio.owner}}'],
  e14: ['A small favor', 'Hey {{client.firstName}},\n\nI hope you love how everything turned out. If you enjoyed working together, would you leave a short review? It helps other people find me more than anything else I can do.\n\nTwo or three sentences is plenty.\n\n{{studio.owner}}'],
  e25: ['Know anyone who needs this?', 'Hey {{client.firstName}},\n\nMost of my clients come from people like you telling a friend. If you know someone who could use what we did together, I would love an introduction. Reply with their name, or pass on my details.\n\nThank you, truly.\n\n{{studio.owner}}']
};
// The emails people reach for every day. The rest are sent by workflows, payments and the scheduler, and sit out of the way.
const EVERYDAY_EMAILS = ['autoreply', 'followup1', 'aftercall', 'proposal', 'welcome', 'questionnaire', 'review'];
function baseState() {
  const s = {}; KEYS.forEach(k => s[k] = []);
  const days = {}; [1, 2, 3, 4].forEach(d => days[d] = [{ start: '10:00', end: '16:00' }]);
  s.settings = {
    meta: { v: 1, sample: false, created: nowISO() },
    studio: { name: 'Ridgeline Wedding Co.', owner: 'Your Name', email: 'hello@yourstudio.com', phone: '', website: '', look: 'prism-light' },   // a new studio starts on Neon, light
    currency: 'USD', taxRate: 0, invoiceSeq: 1040, autoCountersign: false,
    alerts: { on: true, inquiry: true, booked: true, signed: true, paid: true, message: true },
    calFeed: { weddings: true, calls: true, due: true },
    away: {
      sleep: { on: false, from: '22:00', to: '08:00', subject: 'Got your note, {{client.firstName}}', body: "Hi {{client.firstName}},\n\nThank you for reaching out. It is late here and I am asleep, but your note came through safely. I will reply personally first thing in the morning.\n\n{{studio.owner}}\n{{studio.name}}" },
      wedding: { on: false, subject: 'Got your note, {{client.firstName}}', body: "Hi {{client.firstName}},\n\nThank you for reaching out. I am working with a client today, so I am away from my inbox. Your note came through safely and I will reply personally tomorrow.\n\n{{studio.owner}}\n{{studio.name}}" },
      travel: { on: false, from: '', to: '', subject: 'Got your note, {{client.firstName}}', body: "Hi {{client.firstName}},\n\nThank you for reaching out. I am traveling right now with limited signal. Your note came through safely and I will reply personally as soon as I am back online.\n\n{{studio.owner}}\n{{studio.name}}" }
    },
    stages: [{ id: 'inquiry', name: 'New', kind: 'lead' }, { id: 'responded', name: 'Replied', kind: 'lead' }, { id: 'consult', name: 'Call booked', kind: 'lead' }, { id: 'noshow', name: 'No-show or canceled', kind: 'lead', side: true }, { id: 'proposal', name: 'Proposal sent', kind: 'lead' }, { id: 'signed', name: 'Contract signed', kind: 'lead' }, { id: 'booked', name: 'Booked', kind: 'booked' }, { id: 'editing', name: 'Editing', kind: 'booked' }, { id: 'delivered', name: 'Delivered', kind: 'done' }],
    sources: ['Instagram', 'Meta ads', 'Google', 'Referral', 'The Knot', 'Venue referral', 'Website form', 'Booking page', 'Other'],
    expenseCats: ['Gear', 'Travel', 'Second shooter', 'Editing', 'Software', 'Advertising', 'Albums and prints', 'Education', 'Insurance', 'Other'],
    deliverables: [{ name: 'Sneak peeks', days: 2, svc: 'photo' }, { name: 'Full gallery', days: 42, svc: 'photo' }, { name: 'Teaser film', days: 14, svc: 'video' }, { name: 'Highlight film', days: 60, svc: 'video' }, { name: 'Thank-you gift and review request', days: 50, svc: 'any' }],
    availability: { days, minNoticeHrs: 12, maxDays: 45, blockEventDays: true, remindHrs: 24, hoursSet: false },   // no booking link gives out times until the owner saves their own hours
    sessionTypes: [{ id: 'st1', slug: 'discovery-call', kind: 'one', name: 'Discovery call', duration: 30, buffer: 15, location: 'Video call', desc: 'A short call about what you need and whether we are a fit.' }, { id: 'st2', slug: 'planning-call', kind: 'one', name: 'Planning call', duration: 45, buffer: 15, location: 'Video call', desc: 'We confirm the plan and the timing together.' }, { id: 'st3', slug: 'engagement-session', kind: 'one', projType: 'Engagement', name: 'Engagement session', duration: 90, buffer: 60, location: 'On location', desc: 'Golden-hour session at a spot that means something to you.' }],
    email: { mode: 'log' }, reminders: { on: false, before: 3, after: 1, late: [1, 7, 14], call: true }, payments: { link: '' },
    team: [{ id: 'tm1', name: 'You', role: 'Owner', email: '' }]
  };
  s.packages = [
    { id: 'pk1', name: 'Elopement Story', svc: 'photo', price: 3200, desc: 'Up to 4 hours of coverage, location scouting, 300+ edited images, online gallery' },
    { id: 'pk2', name: 'The Full Day', svc: 'photo', price: 5400, desc: '8 hours of coverage, second shooter, 600+ edited images, engagement session, online gallery' },
    { id: 'pk3', name: 'Heirloom', svc: 'photo', price: 7800, desc: '10 hours of coverage, second shooter, engagement session, 10x10 heirloom album, rehearsal dinner coverage' },
    { id: 'pk4', name: 'Highlight Film', svc: 'video', price: 4800, desc: '8 hours of coverage, two cinematographers, 5 to 7 minute highlight film, full ceremony and toasts edit' },
    { id: 'pk5', name: 'Photo + Film Package', svc: 'both', price: 9600, desc: '9 hours of photo and film coverage, second shooter, highlight film, 600+ edited images, engagement session' }
  ];
  s.addons = [{ id: 'ad1', name: 'Engagement session', price: 650 }, { id: 'ad2', name: 'Second shooter', price: 800 }, { id: 'ad3', name: 'Extra hour of coverage', price: 450 }, { id: 'ad4', name: 'Heirloom album, 10x10', price: 1200 }, { id: 'ad5', name: 'Raw footage on a drive', price: 500 }, { id: 'ad6', name: 'Rehearsal dinner coverage', price: 900 }, { id: 'ad7', name: 'Drone coverage', price: 400 }];
  s.planTpls = [
    { id: 'pl1', name: '50% retainer, balance 30 days before', parts: [{ label: 'Retainer', pct: 50, rule: { type: 'on_booking' } }, { label: 'Final balance', pct: 50, rule: { type: 'before_event', days: 30 } }] },
    { id: 'pl2', name: '30 / 40 / 30', parts: [{ label: 'Retainer', pct: 30, rule: { type: 'on_booking' } }, { label: 'Second payment', pct: 40, rule: { type: 'before_event', days: 90 } }, { label: 'Final balance', pct: 30, rule: { type: 'before_event', days: 14 } }] },
    { id: 'pl3', name: 'Paid in full at booking', parts: [{ label: 'Paid in full', pct: 100, rule: { type: 'on_booking' } }] }
  ];
  const E = (id, key, name, subject, body) => ({ id, key, name, subject, body });
  const sig = '\n\n{{studio.owner}}\n{{studio.name}}';
  s.emailTpls = [
    E('e1', 'autoreply', 'New lead auto-reply', 'We got your note, {{client.firstName}}', 'Hi {{client.firstName}},\n\nThank you for reaching out. {{date.check}}Your inquiry came through and I will reply personally within one business day.\n\nThe fastest way to get answers and exact pricing is a short call. Pick a time that suits you: {{scheduler.link}}' + sig),
    E('e2', 'followup1', 'Follow-up 1 (next day)', 'Did my reply reach you?', 'Hi {{client.firstName}},\n\nI wanted to make sure my last email reached you. {{event.date}} is still open on my calendar.\n\nA 20 minute call is the quickest way to see if we are a fit and to get you a real price: {{scheduler.link}}' + sig),
    E('e3', 'followup2', 'Follow-up 2 (day 3)', 'A quick question, {{client.firstName}}', 'Hi {{client.firstName}},\n\nI am following up because I would like to work with you, and I do not want your inquiry to get lost.\n\nWhat is the one thing that matters most to you about this? Reply with a line or two and I will tell you honestly whether I am the right person for it.' + sig),
    E('e19', 'followup3', 'Follow-up 3 (day 6)', 'Still interested?', 'Hi {{client.firstName}},\n\nChecking in once more. If the timing is not right, or you have gone another way, just say so. No hard feelings.\n\nIf you are still deciding, I have time for a call this week: {{scheduler.link}}' + sig),
    E('e20', 'followup4', 'Follow-up 4 (day 10)', 'Should I keep {{event.date}} open?', 'Hi {{client.firstName}},\n\nI have had other interest in {{event.date}}. Before I offer it to someone else, I wanted to check with you first.\n\nA quick yes or no helps me plan.' + sig),
    E('e21', 'followup5', 'Follow-up 5 (day 20)', 'Closing your file for now', 'Hi {{client.firstName}},\n\nI have not heard back, so I will stop emailing after this one. If things change, reply to this email any time and we will pick up where we left off.\n\nI wish you all the best with it.' + sig),
    E('e22', 'aftercall', 'After the call', 'Good talking with you', 'Hi {{client.firstName}},\n\nThank you for your time today. Here is what we covered, and your next step.\n\nYour proposal is here: {{portal.link}}\n\nYou can choose an option, sign and make the first payment in one sitting. Your date is held once that is done. If any question comes up, reply here.' + sig),
    E('e23', 'proposalnudge', 'Proposal reminder', 'Any questions on the proposal?', 'Hi {{client.firstName}},\n\nI wanted to check that the proposal made sense. Is there anything you would like changed, or any question I can answer?\n\nIt is here when you are ready: {{portal.link}}' + sig),
    E('e24', 'noshow', 'Missed call', 'We missed each other', 'Hi {{client.firstName}},\n\nI was on the call at our time and did not see you. That happens. You can pick a new time here: {{scheduler.link}}' + sig),
    E('e4', 'proposal', 'Proposal sent', 'Your proposal is ready', 'Hi {{client.firstName}},\n\nYour proposal is ready here: {{portal.link}}\n\nYou can choose an option, sign the agreement and make the first payment in one sitting. Your date is held once the first payment is in.' + sig),
    E('e5', 'welcome', 'Booked: welcome', 'You are booked', 'Hi {{client.firstName}},\n\nYour first payment is in and {{event.date}} is yours. Here is what happens next:\n\n1. I will send a short questionnaire so I have the details I need.\n2. Closer to the date we confirm the plan together.\n3. The week before, I confirm times and anything that changed.\n\nEverything lives in your client portal: {{portal.link}}' + sig),
    E('e6', 'questionnaire', 'Questionnaire request', 'A few questions before we start', 'Hi {{client.firstName}},\n\nWhen you have ten minutes, please fill in the questionnaire in your portal: {{portal.link}}\n\nIt gives me the details I need to plan this properly.' + sig),
    E('e7', 'timeline', 'Plan check-in (30 days)', 'Let us confirm the plan', 'Hi {{client.firstName}},\n\nOne month to go. Book a short planning call and we will confirm the details together: {{scheduler.link}}\n\nYour final balance of {{invoice.balance}} is due {{invoice.nextDue}}.' + sig),
    E('e8', 'weekof', 'Week-of check-in', 'See you on {{event.date}}', 'Hi {{client.firstName}},\n\nThis is the week. I have the plan and your details. If anything changes, reply here.\n\nSee you soon.' + sig),
    E('e9', 'reminder', 'Payment reminder', 'Reminder: {{payment.amount}} due {{payment.due}}', 'Hi {{client.firstName}},\n\nA quick reminder that your {{payment.label}} of {{payment.amount}} is due on {{payment.due}}. You can pay online in your portal: {{portal.link}}' + sig),
    E('e10', 'overdue', 'Payment overdue', 'Your payment of {{payment.amount}} is past due', 'Hi {{client.firstName}},\n\nYour {{payment.label}} of {{payment.amount}} was due on {{payment.due}} and has not come through yet. You can pay in your portal: {{portal.link}}\n\nIf something has come up, reply here and we will sort it out.' + sig),
    E('e11', 'receipt', 'Payment receipt', 'Receipt: {{payment.amount}} received', 'Hi {{client.firstName}},\n\nThank you. I received your {{payment.label}} of {{payment.amount}}. Your remaining balance is {{invoice.balance}}.' + sig),
    E('e12', 'appt', 'Appointment confirmation', 'Confirmed: {{appt.name}}', 'Hi {{client.firstName}},\n\nYour {{appt.name}} is confirmed for {{appt.when}}.\nWhere: {{appt.where}}\n\nNeed to move it? Reply to this email.' + sig),
    E('e18', 'apptRemind', 'Appointment reminder', 'Reminder: {{appt.name}}', 'Hi {{client.firstName}},\n\nA quick reminder that your {{appt.name}} is {{appt.when}}.\nWhere: {{appt.where}}\n\nNeed to move it? {{appt.change}}' + sig),
    E('e13', 'sneaks', 'First look at the work', 'A first look is ready', 'Hi {{client.firstName}},\n\nA first look at the work is in your portal now: {{portal.link}}\n\nThe rest follows soon.' + sig),
    E('e14', 'review', 'Review request', 'A small favor', 'Hi {{client.firstName}},\n\nI hope you are happy with how everything turned out. If you enjoyed working together, a short review helps other people find us more than anything else I can do.\n\nTwo or three sentences about your experience is plenty.' + sig),
    E('e25', 'referral', 'Referral ask', 'Know anyone who needs this?', 'Hi {{client.firstName}},\n\nMost of my work comes from people like you telling a friend. If you know someone who could use what we did together, I would be grateful for an introduction. Reply with their name, or pass on my details.' + sig),
    E('e16', 'invoice', 'New invoice', 'Invoice {{invoice.number}} from {{studio.name}}', 'Hi {{client.firstName}},\n\nYour invoice {{invoice.number}} for {{payment.amount}} is ready. It is due {{payment.due}}. You can view and pay it in your portal: {{portal.link}}' + sig),
    E('e17', 'autopayfail', 'Automatic payment failed', 'Your automatic payment did not go through', 'Hi {{client.firstName}},\n\nWe tried to charge your saved card {{payment.amount}} for your {{payment.label}} and the bank declined it. You can pay with any card in your portal: {{portal.link}}' + sig),
    E('e15', 'anniversary', 'One year on', 'One year on', 'Hi {{client.firstName}},\n\nIt has been a year since {{event.date}}. I was looking back at the work this morning and wanted to say thank you again.\n\nIf there is anything I can help with this year, I am one reply away.' + sig)
  ];
  s.emailTpls.forEach(t => { const c = STARTER_EMAIL_COPY[t.id]; if (c) { t.subject = c[0]; t.body = c[1]; } });

  const clauses = svc => `# ${svc} Agreement\n\nThis agreement is between {{studio.name}} ("the Studio") and {{client.fullNames}} ("the Client") for services on {{event.date}} at {{event.venue}}.\n\n# 1. Services\nThe Studio will provide: {{package.name}}. {{package.details}}.\n\n# 2. Fees and payment\nThe total fee is {{invoice.total}}, payable as follows:\n{{payment.schedule}}\nThe retainer is non-refundable and reserves the date. Coverage is not confirmed until this agreement is signed and the retainer is paid.\n\n# 3. Rescheduling and cancellation\nIf the Client reschedules, the retainer transfers to a new date within 12 months, subject to the Studio's availability. If the Client cancels, the retainer is kept and any balance paid for services not yet performed is refunded.\n\n# 4. Delivery\n${svc.includes('Video') ? 'A teaser film is delivered within 2 weeks and the finished films within 10 weeks of the wedding.' : 'Sneak peeks are delivered within 48 hours and the full edited gallery within 6 weeks of the wedding.'} The Studio selects and edits the final work in its established style.\n\n# 5. Exclusivity and cooperation\nThe Studio is the only professional ${svc.includes('Video') ? 'videographer' : 'photographer'} at the event. The Client will help gather family members for formal portraits and share the timeline at least 14 days before the wedding.\n\n# 6. Meals and travel\nFor coverage longer than 5 hours the Client provides a meal for each team member. Travel beyond 60 miles of the Studio is billed as listed on the invoice.\n\n# 7. Copyright and usage\nThe Studio keeps copyright in the work and grants the Client a personal-use license to print and share it. The Studio may use the work in its portfolio and marketing unless the Client asks otherwise in writing.\n\n# 8. Limit of liability\nIf the Studio cannot perform because of illness, emergency or equipment failure, it will make every effort to send a qualified replacement. If none can be found, liability is limited to a refund of all payments made.\n\n# 9. Entire agreement\nThis is the whole agreement between the parties. Changes must be in writing and signed by both.`;
  s.contractTpls = [{ id: 'ct1', name: 'Photography Agreement', body: clauses('Photography') }, { id: 'ct2', name: 'Photo and Video Agreement', body: clauses('Photography and Videography') }];
  const F = (label, type, map, required, options) => ({ id: uid('fl'), label, type, map: map || '', required: !!required, options: options || [] });
  s.forms = [
    { id: 'fm1', kind: 'lead', name: 'Contact form', intro: 'Tell us what you are planning and we will reply within one business day.', thanks: 'Thank you! We got your message. Watch your inbox for a reply within one business day.', fields: [F('Your name', 'text', 'contact.name', 1), F("Partner's name (if any)", 'text', 'contact.partnerName'), F('Email', 'email', 'contact.email', 1), F('Phone', 'phone', 'contact.phone'), F('Event date', 'date', 'project.eventDate'), F('Venue or location', 'text', 'project.venue'), F('What are you looking for?', 'select', 'project.services', 1, ['Photography', 'Videography', 'Photo + video (both)']), F('Budget', 'select', 'project.budget', 0, ['Under $3,000', '$3,000 to $5,000', '$5,000 to $8,000', '$8,000+']), F('How did you hear about us?', 'select', 'project.source', 0, ['Instagram', 'Google', 'Referral', 'The Knot', 'Venue referral', 'Other']), F('Tell us about your day', 'textarea', 'project.notes')] },
    { id: 'fm2', kind: 'questionnaire', name: 'Event day details', intro: 'This helps us plan coverage around what matters most to you.', thanks: 'Thank you. We have everything we need for now.', fields: [F('Ceremony start time', 'text', '', 1), F('Where is each of you getting ready?', 'textarea'), F('Planner or day-of coordinator (name and phone)', 'text'), F('Are you doing a first look?', 'select', '', 0, ['Yes', 'No', 'Not sure yet']), F('Three moments we cannot miss', 'textarea', '', 1), F('Family situations we should know about', 'textarea'), F('Other vendors (florist, DJ, hair and makeup)', 'textarea'), F('How are you leaving the reception?', 'text'), F('Mailing address for your album or gift', 'text', 'contact.address')] },
    { id: 'fm3', kind: 'questionnaire', name: 'Family formals list', intro: 'List each group photo you want, with names. Largest groups first works best.', thanks: 'Got it. We will bring this list on the day.', fields: [F('Group photos (one per line)', 'textarea', '', 1), F('Who can help gather family on the day?', 'text', '', 1)] }
  ];
  const st = (type, o, delay, extra) => Object.assign({ id: uid('ws'), type, delay: delay || { n: 0, unit: 'minutes', anchor: 'after_prev' } }, o, extra || {});
  // Every starter workflow is off. Nothing is emailed until the owner reads a workflow and switches it on.
  s.workflows = [
    { id: 'wf1', name: 'New lead follow-up', active: false, stopWhenBooked: true, trigger: { type: 'lead_created' }, steps: [st('email', { tplId: 'e1' }), st('task', { title: 'Reply personally to {{client.names}} and offer a call', dueIn: 0 }), st('email', { tplId: 'e2' }, { n: 1, unit: 'days', anchor: 'after_prev' }, { approve: true }), st('email', { tplId: 'e3' }, { n: 2, unit: 'days', anchor: 'after_prev' }, { approve: true }), st('email', { tplId: 'e19' }, { n: 3, unit: 'days', anchor: 'after_prev' }, { approve: true }), st('email', { tplId: 'e20' }, { n: 4, unit: 'days', anchor: 'after_prev' }, { approve: true }), st('email', { tplId: 'e21' }, { n: 10, unit: 'days', anchor: 'after_prev' }, { approve: true })] },
    { id: 'wf2', name: 'Booked: onboarding to the event', active: false, trigger: { type: 'stage_entered', stageId: 'booked' }, steps: [st('email', { tplId: 'e5' }), st('task', { title: 'Add {{client.names}} to the calendar and confirm who is working it', dueIn: 3 }), st('form', { formId: 'fm2' }, { n: 60, unit: 'days', anchor: 'before_event' }), st('email', { tplId: 'e6' }, { n: 60, unit: 'days', anchor: 'before_event' }), st('email', { tplId: 'e7' }, { n: 30, unit: 'days', anchor: 'before_event' }), st('task', { title: 'Finalize timeline and family formals for {{client.names}}', dueIn: 5 }, { n: 14, unit: 'days', anchor: 'before_event' }), st('email', { tplId: 'e8' }, { n: 5, unit: 'days', anchor: 'before_event' })] },
    { id: 'wf3', name: 'After the event', active: false, trigger: { type: 'stage_entered', stageId: 'editing' }, steps: [st('task', { title: 'Back up the files and send a first look to {{client.names}}', dueIn: 2 }), st('email', { tplId: 'e14' }, { n: 50, unit: 'days', anchor: 'after_event' }, { approve: true }), st('email', { tplId: 'e25' }, { n: 60, unit: 'days', anchor: 'after_event' }, { approve: true }), st('email', { tplId: 'e15' }, { n: 365, unit: 'days', anchor: 'after_event' })] },
    { id: 'wf4', name: 'Proposal sent: follow-up', active: false, stopWhenBooked: true, trigger: { type: 'stage_entered', stageId: 'proposal' }, steps: [st('email', { tplId: 'e23' }, { n: 2, unit: 'days', anchor: 'after_prev' }, { approve: true }), st('task', { title: 'Call {{client.names}} about the proposal', dueIn: 0 }, { n: 2, unit: 'days', anchor: 'after_prev' }), st('email', { tplId: 'e20' }, { n: 3, unit: 'days', anchor: 'after_prev' }, { approve: true })] },
    { id: 'wf5', name: 'Missed call: rebook', active: false, stopWhenBooked: true, trigger: { type: 'stage_entered', stageId: 'noshow' }, steps: [st('email', { tplId: 'e24' }), st('task', { title: 'Try {{client.names}} by phone or text', dueIn: 1 })] }
  ];

  // Starter packages, add-ons and contracts are examples until the owner changes or confirms them (pricesOk, exLeft in views-c.js).
  [s.packages, s.addons, s.contractTpls].forEach(l => l.forEach(x => { x.example = true; }));
  return s;
}

/* The other starting setup: a business that sells a higher-priced product or service by application and a call.
   Same ids as the wedding setup, so everything that points at a stage, an email or a form keeps working. Only ever applied to a
   studio with no real clients yet (applyKind in portal.js). */
function otherSetup(s) {
  const o = '\n\n{{studio.owner}}';
  s.settings.stages = [{ id: 'inquiry', name: 'Applied', kind: 'lead' }, { id: 'responded', name: 'Contacted', kind: 'lead' }, { id: 'consult', name: 'Call booked', kind: 'lead' }, { id: 'noshow', name: 'No-show or canceled', kind: 'lead', side: true }, { id: 'showed', name: 'Showed up', kind: 'lead' }, { id: 'proposal', name: 'Offer sent', kind: 'lead' }, { id: 'signed', name: 'Agreement signed', kind: 'lead' }, { id: 'booked', name: 'Closed', kind: 'booked' }, { id: 'editing', name: 'In progress', kind: 'booked' }, { id: 'delivered', name: 'Completed', kind: 'done' }];
  s.settings.sources = ['Instagram', 'Meta ads', 'YouTube', 'Google', 'Vendor referral', 'Referral', 'Email list', 'Website form', 'Booking page', 'Other'];
  s.settings.expenseCats = ['Advertising', 'Software', 'Contractors', 'Team', 'Travel', 'Education', 'Equipment', 'Insurance', 'Other'];
  s.settings.deliverables = [{ name: 'Kickoff call', days: 3, svc: 'any' }, { name: 'First check-in', days: 14, svc: 'any' }, { name: 'Ask for a review', days: 45, svc: 'any' }];
  s.settings.sessionTypes = [{ id: 'st1', slug: 'intro-call', kind: 'one', name: 'Intro call', duration: 30, buffer: 15, location: 'Video call', desc: 'A short call about where you are, where you want to be, and whether we can help.' }, { id: 'st2', slug: 'kickoff-call', kind: 'one', name: 'Kickoff call', duration: 45, buffer: 15, location: 'Video call', desc: 'We set the plan and the first steps together.' }];
  s.settings.custom = Object.assign({}, s.settings.custom); s.settings.custom.words = Object.assign({ 'Event date': 'Start date', 'Venue': 'Location' }, s.settings.custom.words);
  s.packages = [
    { id: 'pk1', name: 'Main offer', svc: 'photo', price: 5000, desc: 'Change this to what you sell: what is included, how long it runs, and what they walk away with' },
    { id: 'pk2', name: 'Premium offer', svc: 'photo', price: 10000, desc: 'Everything in the main offer, plus the extra access or done-for-you work you charge more for' },
    { id: 'pk3', name: 'Monthly retainer', svc: 'photo', price: 1500, desc: 'Ongoing work billed each month. Use a repeating invoice for this one' }
  ];
  // Equal payments, one each month on the same day.
  const monthly = (id, name, n) => ({ id, name, parts: Array.from({ length: n }, (_, i) => ({ label: `Payment ${i + 1} of ${n}`, pct: 100 / n, rule: i ? { type: 'months_after', months: i } : { type: 'on_booking' } })) });
  s.addons = [{ id: 'ad1', name: 'Extra one-to-one call', price: 300 }, { id: 'ad2', name: 'Rush delivery', price: 500 }, { id: 'ad3', name: 'Extra month of support', price: 1000 }];
  s.planTpls = [
    { id: 'pl1', name: 'Paid in full', parts: [{ label: 'Paid in full', pct: 100, rule: { type: 'on_booking' } }] },
    { id: 'pl2', name: 'Half now, half in 30 days', parts: [{ label: 'First payment', pct: 50, rule: { type: 'on_booking' } }, { label: 'Second payment', pct: 50, rule: { type: 'after_booking', days: 30 } }] },
    monthly('pl3', 'Three monthly payments', 3), monthly('pl4', 'Six monthly payments', 6), monthly('pl5', 'Twelve monthly payments', 12)
  ];
  const copy = {
    e1: ['Application auto-reply', 'Got your application, {{client.firstName}}', 'Hey {{client.firstName}},\n\nI got your application. Thank you for taking the time.\n\nThe next step is a short call so I can hear where you are and what you want. Pick a time that works here: {{scheduler.link}}\n\nIf you have a question first, just reply to this email.' + o],
    e2: ['Follow-up 1 (next day)', 'Did you see this?', 'Hey {{client.firstName}},\n\nJust making sure my last email did not land in spam. Do you still want to get on a call?\n\nHere is the link again: {{scheduler.link}}' + o],
    e3: ['Follow-up 2 (day 3)', 'Quick question', 'Hey {{client.firstName}},\n\nWhat is the one thing you most want fixed right now? Tell me that and I can tell you whether I can help.' + o],
    e19: ['Follow-up 3 (day 6)', 'Still interested?', 'Hey {{client.firstName}},\n\nJust checking in. Are you still interested? A yes or a no is completely fine. I just do not want to leave you hanging.' + o],
    e20: ['Follow-up 4 (day 10)', 'Should I hold a spot?', 'Hey {{client.firstName}},\n\nI only take on a set number of clients at a time and I am planning the next few weeks. Should I keep a spot open for you?' + o],
    e21: ['Follow-up 5 (day 20)', 'Should I close this out?', 'Hey {{client.firstName}},\n\nI have not heard back, so I am guessing the timing is not right, and that is completely okay. This is my last email.\n\nIf I have that wrong, just reply and we will pick up where we left off.' + o],
    e22: ['After the call', 'Good talking with you', 'Hey {{client.firstName}},\n\nGood talking with you today. Everything we went over is here: {{portal.link}}\n\nYou can look it over, sign, and make the first payment in one go. Once that is done, we get started.\n\nAny questions at all, just reply here.' + o],
    e23: ['Offer reminder', 'Any questions?', 'Hey {{client.firstName}},\n\nDid you get a chance to look everything over? It is still here: {{portal.link}}\n\nIf something is holding you back, tell me what it is. I would rather know.' + o],
    e24: ['Missed call', 'We missed each other', 'Hey {{client.firstName}},\n\nI was on the call at our time and did not see you. No problem at all, things come up.\n\nPick a new time here: {{scheduler.link}}' + o],
    e4: ['Offer sent', 'Your offer is ready', 'Hey {{client.firstName}},\n\nYour offer is ready here: {{portal.link}}\n\nYou can read it, sign, and pay on that page.' + o],
    e5: ['Closed: welcome', 'Welcome, {{client.firstName}}', 'Hey {{client.firstName}},\n\nYour payment is in and you are officially a client. Welcome.\n\nEverything lives on your page: {{portal.link}}\n\nI will send a few questions next so we can start with the right things.' + o],
    e6: ['Onboarding questions', 'A few questions before we start', 'Hey {{client.firstName}},\n\nWhen you have ten minutes, please answer these. They tell me where to start: {{portal.link}}' + o],
    e7: ['Check-in', 'Quick check-in', 'Hey {{client.firstName}},\n\nChecking in. What is going well, and where are you stuck? One line on each is plenty.' + o],
    e8: ['Getting started', 'We start this week', 'Hey {{client.firstName}},\n\nWe get started this week. If anything has changed on your side, tell me now so I can plan around it.' + o],
    e13: ['Work is ready', 'Something is ready for you', 'Hey {{client.firstName}},\n\nThere is something new for you on your page: {{portal.link}}' + o],
    e14: ['Review request', 'A small favor', 'Hey {{client.firstName}},\n\nI hope you are happy with how things have gone. Would you write a short review? Two or three sentences about what changed for you is perfect.\n\nJust reply to this email with it.' + o],
    e25: ['Referral ask', 'Know anyone who needs this?', 'Hey {{client.firstName}},\n\nMost of my clients come from people like you. If you know someone who could use the same help, send them my way. I will take good care of them.' + o],
    e15: ['One year on', 'One year on', 'Hey {{client.firstName}},\n\nIt has been a year since we started working together. I would love to hear how things are going.' + o]
  };
  s.emailTpls.forEach(t => { const c = copy[t.id]; if (c) { t.name = c[0]; t.subject = c[1]; t.body = c[2]; } });
  s.contractTpls = [{ id: 'ct1', name: 'Service Agreement', body: `# Service Agreement\n\nThis agreement is between {{studio.name}} ("the Company") and {{client.fullNames}} ("the Client").\n\n# 1. Services\nThe Company will provide: {{package.name}}. {{package.details}}.\n\n# 2. Fees and payment\nThe total fee is {{invoice.total}}, payable as follows:\n{{payment.schedule}}\nWork begins once this agreement is signed and the first payment is made. A late payment may pause the work until it is made.\n\n# 3. Term\nThis agreement starts on the date it is signed and runs until the services above are complete.\n\n# 4. Refunds and cancellation\nPayments are for work and time set aside for the Client and are not refundable once the work has started. Either party may end this agreement in writing. Fees for work already done remain due.\n\n# 5. The Client's part\nThe Client will give the information, access and approvals the Company needs, on time. Delays on the Client's side may move the schedule.\n\n# 6. Results\nThe Company will do the work with care and skill. No specific result, income or outcome is promised.\n\n# 7. Confidentiality\nEach party will keep the other's private business information private.\n\n# 8. Ownership\nThe Company keeps ownership of its methods, materials and templates. The Client may use what is delivered for the Client's own business. The Company may describe the work in its marketing unless the Client asks otherwise in writing.\n\n# 9. Limit of liability\nThe Company's liability is limited to the fees the Client has paid under this agreement.\n\n# 10. Entire agreement\nThis is the whole agreement between the parties. Changes must be in writing and signed by both.` }];
  const F = (label, type, map, required, options) => ({ id: uid('fl'), label, type, map: map || '', required: !!required, options: options || [] });
  s.forms = [
    { id: 'fm1', kind: 'lead', name: 'Application', intro: 'Answer a few questions and we will be in touch within one business day.', thanks: 'Thank you. Your application is in. Watch your inbox for the next step.', fields: [F('Your name', 'text', 'contact.name', 1), F('Email', 'email', 'contact.email', 1), F('Phone', 'phone', 'contact.phone'), F('What do you need help with?', 'textarea', 'project.notes', 1), F('How soon do you want to start?', 'select', '', 0, ['Right away', 'In the next month', 'In the next 3 months', 'Just looking']), F('What can you invest to fix this?', 'select', 'project.budget', 0, ['Under $2,000', '$2,000 to $5,000', '$5,000 to $10,000', '$10,000+']), F('How did you hear about us?', 'select', 'project.source', 0, ['Instagram', 'YouTube', 'Google', 'Referral', 'Other'])] },
    { id: 'fm2', kind: 'questionnaire', name: 'Onboarding questions', intro: 'This tells us where to start.', thanks: 'Thank you. We have what we need for now.', fields: [F('What do you want to be true 90 days from now?', 'textarea', '', 1), F('Where do things stand today?', 'textarea', '', 1), F('What have you already tried?', 'textarea'), F('Best way to reach you', 'select', '', 0, ['Email', 'Text', 'Phone call']), F('Anything else we should know?', 'textarea')] }
  ];
  const st = (type, x, delay, extra) => Object.assign({ id: uid('ws'), type, delay: delay || { n: 0, unit: 'minutes', anchor: 'after_prev' } }, x, extra || {}), d = n => ({ n, unit: 'days', anchor: 'after_prev' });
  s.workflows = [
    { id: 'wf1', name: 'New application: get a call booked', active: false, stopWhenBooked: true, trigger: { type: 'lead_created' }, steps: [st('email', { tplId: 'e1' }), st('task', { title: 'Reach out to {{client.names}} and get a call booked', dueIn: 0 }), st('email', { tplId: 'e2' }, d(1), { approve: true }), st('email', { tplId: 'e3' }, d(2), { approve: true }), st('email', { tplId: 'e19' }, d(3), { approve: true }), st('email', { tplId: 'e20' }, d(4), { approve: true }), st('email', { tplId: 'e21' }, d(10), { approve: true })] },
    { id: 'wf5', name: 'No-show or canceled: rebook', active: false, stopWhenBooked: true, trigger: { type: 'stage_entered', stageId: 'noshow' }, steps: [st('email', { tplId: 'e24' }), st('task', { title: 'Try {{client.names}} by phone or text', dueIn: 1 })] },
    { id: 'wf4', name: 'Offer sent: follow-up', active: false, stopWhenBooked: true, trigger: { type: 'stage_entered', stageId: 'proposal' }, steps: [st('email', { tplId: 'e23' }, d(2), { approve: true }), st('task', { title: 'Call {{client.names}} about the offer', dueIn: 0 }, d(2)), st('email', { tplId: 'e21' }, d(5), { approve: true })] },
    { id: 'wf2', name: 'Closed: onboarding', active: false, trigger: { type: 'stage_entered', stageId: 'booked' }, steps: [st('email', { tplId: 'e5' }), st('form', { formId: 'fm2' }), st('email', { tplId: 'e6' }), st('task', { title: 'Book the kickoff call with {{client.names}}', dueIn: 2 }), st('email', { tplId: 'e7' }, d(14), { approve: true })] },
    { id: 'wf3', name: 'Completed: review and referral', active: false, trigger: { type: 'stage_entered', stageId: 'delivered' }, steps: [st('email', { tplId: 'e14' }, d(3), { approve: true }), st('email', { tplId: 'e25' }, d(14), { approve: true })] }
  ];
  // Starter packages, add-ons and contracts are examples until the owner changes or confirms them (pricesOk, exLeft in views-c.js).
  [s.packages, s.addons, s.contractTpls].forEach(l => l.forEach(x => { x.example = true; }));
  return s;
}

const SAMPLE_KEYS = ['contacts', 'projects', 'invoices', 'contracts', 'proposals', 'formSends', 'runs', 'tasks', 'messages', 'appts', 'expenses', 'time'];
const SAMPLE_TASKS = ['Order heirloom album proofs for Stella & Reid', 'Renew equipment insurance', 'Send Sofia & Marcus the pricing guide before the call', 'Cull Ruby & Cal ceremony cards'];
const SAMPLE_VENDORS = ['Gallery hosting', 'Meta ads', 'Jordan Pike: Lawson wedding', 'Fuel and parking, Gray TN', 'Casey Lind: Vaughn gallery', '85mm f/1.4 lens', 'Album lab: Quinn 10x10', 'Editing suite, annual', 'Jordan Pike: Quinn wedding', 'Liability policy', 'Lighting workshop'];
/* Takes the sample clients out and leaves everything the owner added. Every sample record is marked when it is made. Samples
   loaded by an older version carry no mark, so those are recognised as the sample people themselves: an example.com address
   with one of the sample phone numbers, the things attached to them, and the sample tasks and expenses by name. */
function clearSamples() {
  const marked = SAMPLE_KEYS.some(k => (S[k] || []).some(x => x && x.sample));
  const oldC = c => /@example\.com$/i.test(c.email || '') && /^\(423\) 555-01\d\d$/.test(c.phone || '');
  const cIds = new Set(S.contacts.filter(c => (marked ? c.sample : oldC(c))).map(c => c.id));
  const pIds = new Set(S.projects.filter(p => (marked ? p.sample : cIds.has(p.contactId))).map(p => p.id));
  const gone = (k, x) => !!x.sample || (!!x.projectId && pIds.has(x.projectId)) || (!marked && !x.projectId && ((k === 'tasks' && SAMPLE_TASKS.includes(x.title)) || (k === 'expenses' && SAMPLE_VENDORS.includes(x.vendor))));
  SAMPLE_KEYS.forEach(k => { if (k === 'projects') S.projects = S.projects.filter(p => !pIds.has(p.id)); else if (k !== 'contacts') S[k] = (S[k] || []).filter(x => !gone(k, x)); });
  S.contacts = S.contacts.filter(c => !cIds.has(c.id) || S.projects.some(p => p.contactId === c.id));   // a sample person the owner has since given a project of their own stays
  S.settings.team = S.settings.team.filter(t => !/@example\.com$/.test(t.email || '')); S.projects.forEach(p => { p.team = (p.team || []).filter(id => S.settings.team.some(t => t.id === id)); });
  S.settings.meta.sample = false; delete S.settings.meta.look; delete S.settings.meta.walk; if (typeof sampleGalGone === 'function') sampleGalGone(); return pIds.size;
}
function sampleMark(had, hp0) {
  SAMPLE_KEYS.forEach(k => (S[k] || []).forEach(x => { if (!had[k].has(x.id)) x.sample = true; }));   // so removing the samples never touches anything else
  // A business that runs on a pipeline of its own gets the samples in that pipeline, each in the stage that means the same.
  if (hp0 && typeof pipeStageFor === 'function') S.projects.forEach(p => { if (had.projects.has(p.id) || p.pipe) return; const want = p.stage, f1 = S.settings.stages.find(x => x.only === hp0.id && !x.off && x.kind === 'lead' && x.role !== 'lost') || S.settings.stages.find(x => x.only === hp0.id && !x.off); if (!f1) return; p.pipe = hp0.id; p.stage = f1.id; p.stage = pipeStageFor(p, want); S.runs.forEach(r => { if (r.projectId === p.id && r.stageId === want) r.stageId = p.stage; }); });
}
/* The sample clients point at the starter packages, plans and contracts. Where the owner has changed or deleted those, the samples use what is there. */
function sampleFit(d) {
  const has = (l, id) => l.some(x => x.id === id), one = (l, id) => (has(l, id) ? id : (l[0] || {}).id || '');
  if (d.packageIds) d.packageIds = [...new Set(d.packageIds.map(id => one(S.packages, id)))].filter(Boolean); if (d.addonIds) d.addonIds = d.addonIds.filter(id => has(S.addons, id));
  if (d.contractTplId) d.contractTplId = one(S.contractTpls, d.contractTplId); if (d.planTplId) d.planTplId = one(S.planTpls, d.planTplId); return d;
}
/* The same idea for a business that is not weddings: people who applied, had a call, and joined. */
function addSampleCoaching() {
  const had = {}; SAMPLE_KEYS.forEach(k => { had[k] = new Set((S[k] || []).map(x => x.id)); }); const hp0 = typeof homePipe === 'function' ? homePipe() : null;
  const isoAgo = (d, h = 0) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString(), noon = ds => new Date(pd(ds).getTime() + 12 * 36e5).toISOString(); S.settings.meta.sample = true;
  const pk = [0, 1].map(i => (S.packages[i] || S.packages[0] || {}).id).filter(Boolean), plan = i => (S.planTpls[i] || S.planTpls[0] || {}).id;
  const lead = (name, source, ago, respMin, o = {}) => { const ts = isoAgo(ago, o.hrs || 0), p = createLead({ name, email: name.toLowerCase().replace(' ', '.') + '@example.com', phone: '(423) 555-01' + pad(S.projects.length + 10), source, notes: o.notes || '', budget: o.budget || '', type: dflt().type }, { ts, silent: true, via: source });
    if (respMin != null) { p.firstResponseAt = new Date(new Date(ts).getTime() + respMin * 6e4).toISOString(); S.messages.push({ id: uid('m'), projectId: p.id, dir: 'out', to: contactOf(p).email, subject: 'Got your application', body: `Hi ${first(name)},\n\nThank you for applying. A short call is the best next step.\n\n${S.settings.studio.owner}`, ts: p.firstResponseAt, auto: false, status: 'logged', read: true }); log(p, 'email', 'Email: first personal reply', p.firstResponseAt); } if (o.stage) p.stage = o.stage; return p; };
  const offer = (p, i, planI, ago) => { const pr = newProposal(p, sampleFit({ title: `Offer for ${contactOf(p).name}`, packageIds: [pk[i] || pk[0]], planTplId: plan(planI), contractTplId: (S.contractTpls[0] || {}).id, ts: isoAgo(ago) })); sendProposal(pr, { ts: isoAgo(ago), silent: true }); return pr; };
  const join = (p, i, planI, ago, paid, stage) => { const ts = isoAgo(ago), pr = offer(p, i, planI, ago + 1); selectProposal(pr, pk[i] || pk[0], [], { ts }); const c = S.contracts.find(x => x.id === pr.contractId), inv = S.invoices.find(x => x.id === pr.invoiceId); if (c) { (c.signers || [{ name: contactOf(p).name }]).slice().forEach(g => signContract(c, { name: g.name, mode: 'typed', signerId: g.id }, { ts, silent: true })); countersign(c, { ts }); }
    if (inv) inv.schedule.forEach((x, n) => { x.rem = { soon: true, late: true }; if (n < paid) payPart(inv, x.id, { ts: n ? noon(x.due) : ts, method: 'Card (test mode)', silent: true, receipt: false }); }); p.bookedAt = ts; p.stage = stage; p.stageAt = ts; ensureDeliverables(p); if (stage === 'delivered') p.deliverables.forEach(d => { d.done = true; d.doneAt = noon(d.due); }); return p; };
  if (!pk.length) return sampleMark(had, hp0);
  lead('Maya Chen', 'Instagram', 0, null, { hrs: 3, notes: 'I am fully booked but not growing. I want to raise my prices and bring in a team.' }); lead('Marcus Reed', 'YouTube', 1, null, { hrs: 2, notes: 'Watched your videos for a year. Ready to get help.' });
  lead('Priya Nair', 'Meta ads', 2, 22, { stage: 'responded' }); lead('Owen Price', 'Referral', 4, 60, { stage: 'responded' });
  const call = lead('Sofia Alvarez', 'Meta ads', 5, 15, { stage: 'consult', notes: 'Runs a studio with two staff. Wants steadier leads.' }), tm = addDays(today(), 1); S.appts.push({ id: uid('a'), typeId: (S.settings.sessionTypes[0] || {}).id || 'st1', title: (S.settings.sessionTypes[0] || {}).name || 'Intro call', projectId: call.id, name: 'Sofia Alvarez', email: contactOf(call).email, start: tm + 'T11:00', end: tm + 'T11:30', status: 'confirmed', notes: '', location: 'Video call' });
  lead('Theo Marsh', 'Instagram', 7, 40, { stage: 'showed' }); const o1 = lead('Hannah Brooks', 'YouTube', 9, 30, { stage: 'proposal' }); offer(o1, 1, 2, 2); const o2 = lead('Caleb Hart', 'Meta ads', 12, 90, { stage: 'proposal' }); offer(o2, 0, 1, 5);
  join(lead('Ava Mitchell', 'Referral', 40, 20), 1, 3, 32, 2, 'booked'); join(lead('Ryan Cole', 'Meta ads', 70, 45), 0, 2, 62, 2, 'booked'); const late = join(lead('Nora Ellis', 'Instagram', 60, 25), 0, 1, 45, 1, 'editing'); join(lead('Sam Greer', 'YouTube', 100, 35), 1, 3, 92, 3, 'editing');
  [['Stella Quinn', 'Referral', 200], ['Reid Palmer', 'Meta ads', 240], ['June Abbott', 'YouTube', 290]].forEach(([n, s, d], i) => join(lead(n, s, d + 8, 30), i % 2, 0, d, 1, 'delivered'));
  [['Paige Novak', 'Meta ads', 40, 'Not the right time'], ['Alex Shaw', 'Instagram', 55, 'Over budget']].forEach(([n, s, d, why]) => { const p = lead(n, s, d, 200, { stage: 'responded' }); p.status = 'lost'; p.lostReason = why; });
  S.messages.push({ id: uid('m'), projectId: late.id, dir: 'in', to: S.settings.studio.email, from: contactOf(late).email, subject: 'Quick question', body: 'Hi! Can we move this week\'s call to Thursday? I have a launch on Wednesday.', ts: isoAgo(0, 5), status: 'received', read: false });
  addTask({ title: 'Read Sofia\'s application before the call', projectId: call.id, due: today() }); addTask({ title: 'Check in with Nora about her second payment', projectId: late.id, due: addDays(today(), 1) });
  [[3, 'Software', 'Video meetings', 28], [8, 'Advertising', 'Meta ads', 900], [38, 'Advertising', 'Meta ads', 840], [20, 'Contractors', 'Video editor', 450]].forEach(([d, category, vendor, amount]) => S.expenses.push({ id: uid('x'), date: addDays(today(), -d), category, vendor, amount, projectId: '', notes: '' }));
  S.projects.forEach(p => p.activity.sort((a, b) => b.ts.localeCompare(a.ts))); sampleMark(had, hp0);
}
function addSampleClients() {
  if ((S.settings.studio || {}).kind === 'other') return addSampleCoaching(); if (!S.packages.length) S.packages = baseState().packages;
  const had = {}; SAMPLE_KEYS.forEach(k => { had[k] = new Set((S[k] || []).map(x => x.id)); });
  const hp0 = typeof homePipe === 'function' ? homePipe() : null;   // where leads start, before the samples arrive
  const isoAgo = (d, h = 0) => new Date(Date.now() - d * 864e5 - h * 36e5).toISOString();
  const noon = ds => new Date(pd(ds).getTime() + 12 * 36e5).toISOString();
  S.settings.meta.sample = true;
  S.settings.team.push({ id: 'tm2', name: 'Jordan Pike', role: 'Second shooter', email: 'jordan@example.com' }, { id: 'tm3', name: 'Casey Lind', role: 'Editor', email: 'casey@example.com' });
  const mail = (a, b) => `${first(a).toLowerCase()}.${a.split(' ')[1].toLowerCase()}@example.com`;
  const lead = (a, b, off, venue, city, source, services, created, respMin, o = {}) => {
    const ts = isoAgo(created, o.hrs || 0);
    const p = createLead({ name: a, partnerName: b, email: mail(a), phone: '(423) 555-01' + pad(S.projects.length + 10), eventDate: addDays(today(), off), venue, city, source, services, budget: o.budget || '', notes: o.notes || '', type: o.type || 'Wedding', packageId: o.pk || '' }, { ts, silent: true, via: source });
    if (respMin != null) { p.firstResponseAt = new Date(new Date(ts).getTime() + respMin * 6e4).toISOString(); S.messages.push({ id: uid('m'), projectId: p.id, dir: 'out', to: contactOf(p).email, subject: venue ? 'Your event at ' + venue : 'Your inquiry', body: `Hi ${first(a)},\n\nThank you for reaching out. ${fmtLong(p.eventDate)} is open on my calendar. I would love to hear more about your plans. A short call is the quickest way to get exact pricing.\n\n${S.settings.studio.owner}`, ts: p.firstResponseAt, auto: false, status: 'logged', read: true }); log(p, 'email', 'Email: first personal reply', p.firstResponseAt); }
    return p;
  };
  const book = (p, pkId, addons, bookedAgo, planId, paidParts, o = {}) => {
    const ts = isoAgo(bookedAgo);
    const pr = newProposal(p, sampleFit({ packageIds: [pkId], addonIds: addons, planTplId: planId, contractTplId: p.services === 'photo' ? 'ct1' : 'ct2', ts: isoAgo(bookedAgo + 3) }));
    sendProposal(pr, { ts: isoAgo(bookedAgo + 3), silent: true }); pr.viewedAt = isoAgo(bookedAgo + 2);
    selectProposal(pr, pr.packageIds[0], pr.addonIds, { ts });
    const c = S.contracts.find(x => x.id === pr.contractId), inv = S.invoices.find(x => x.id === pr.invoiceId);
    inv.viewedAt = ts; (c.signers || []).slice().forEach(g => signContract(c, { name: g.name, mode: 'typed', signerId: g.id }, { ts, silent: true })); countersign(c, { ts });
    inv.schedule.forEach((part, i) => { part.rem = { soon: true, late: !o.lateReminder }; if (i < paidParts) payPart(inv, part.id, { ts: i === 0 ? ts : noon(part.due), method: i === 0 ? 'Card (test mode)' : (i % 2 ? 'Bank transfer' : 'Card (test mode)'), silent: true }); });
    p.bookedAt = ts; p.stage = o.stage || 'booked'; p.stageAt = ts; p.team = o.team || ['tm1']; ensureDeliverables(p);
    (o.done || []).forEach(n => { const d = p.deliverables.find(x => x.name === n); if (d) { d.done = true; d.doneAt = noon(d.due); } });
    if (o.stage === 'delivered') p.deliverables.forEach(d => { d.done = true; d.doneAt = noon(d.due); });
    return { inv, c, pr };
  };
  // open leads
  const l1 = lead('Maya Chen', 'Daniel Ortiz', 310, 'Cedar Hollow Farm', 'Jonesborough, TN', 'Instagram', 'photo', 0, null, { hrs: 3, budget: '$5,000 to $8,000', notes: 'We found you through a friend\'s wedding gallery. Outdoor ceremony, about 120 guests.' });
  const l2 = lead('Priya Nair', 'Tom Whitaker', 255, 'The Loft at Mill Street', 'Asheville, NC', 'Meta ads', 'both', 1, null, { hrs: 2, budget: '$8,000+', notes: 'Looking for photo and film from the same team.' });
  lead('Hannah Brooks', 'Luke Jensen', 200, 'Roan Mountain overlook', 'Roan Mountain, TN', 'Referral', 'photo', 4, 38, { type: 'Elopement', pk: 'pk1', notes: 'Sunrise elopement, just us and our dog.' }).stage = 'responded';
  const l4 = lead('Sofia Alvarez', 'Marcus Reed', 280, 'Laurel Ridge Barn', 'Johnson City, TN', 'Google', 'both', 6, 120, { pk: 'pk5' }); l4.stage = 'consult';
  const l5 = lead('Emily Carter', 'Jake Sullivan', 95, 'Whitestone Chapel', 'Kingsport, TN', 'The Knot', 'photo', 9, 55, { pk: 'pk2' }); l5.stage = 'proposal';
  const l6 = lead('Olivia Park', 'Noah Bennett', 330, 'Gray Fossil Vineyard', 'Gray, TN', 'Meta ads', 'video', 12, 300, { pk: 'pk4' }); l6.stage = 'proposal';
  const l7 = lead('Grace Howard', 'Eli Turner', 150, 'Sycamore Lodge', 'Elizabethton, TN', 'Referral', 'both', 15, 20, { pk: 'pk5' }); l7.stage = 'signed';
  const pr5 = newProposal(l5, sampleFit({ packageIds: ['pk2', 'pk3'], addonIds: ['ad1', 'ad3', 'ad4'], ts: isoAgo(2) })); sendProposal(pr5, { ts: isoAgo(2), silent: true }); pr5.viewedAt = isoAgo(1, 5); pr5.status = 'viewed';
  const pr6 = newProposal(l6, sampleFit({ packageIds: ['pk4', 'pk5'], addonIds: ['ad5', 'ad7'], contractTplId: 'ct2', ts: isoAgo(6) })); sendProposal(pr6, { ts: isoAgo(6), silent: true });
  const pr7 = newProposal(l7, sampleFit({ packageIds: ['pk5'], addonIds: ['ad1', 'ad6'], contractTplId: 'ct2', ts: isoAgo(5) })); sendProposal(pr7, { ts: isoAgo(5), silent: true }); pr7.viewedAt = isoAgo(4);
  selectProposal(pr7, pr7.packageIds[0], pr7.addonIds.slice(0, 1), { ts: isoAgo(1) }); ['Grace Howard', 'Eli Turner'].forEach(n => signContract(S.contracts.find(c => c.id === pr7.contractId), { name: n, mode: 'typed' }, { ts: isoAgo(1), silent: true }));
  S.invoices.find(i => i.id === pr7.invoiceId).schedule.forEach((x, i) => { x.rem = { soon: true }; if (!i) x.due = addDays(today(), 2); });
  // consult call tomorrow
  const tm = addDays(today(), 1); S.appts.push({ id: uid('a'), typeId: 'st1', title: 'Discovery call', projectId: l4.id, name: 'Sofia Alvarez', email: contactOf(l4).email, start: tm + 'T11:00', end: tm + 'T11:30', status: 'confirmed', notes: '', location: 'Video call' });
  // booked, upcoming
  const b8 = lead('Ava Mitchell', 'Ryan Cole', 18, 'Laurel Ridge Barn', 'Johnson City, TN', 'Instagram', 'both', 165, 25); book(b8, 'pk5', ['ad7'], 150, 'pl1', 1, { team: ['tm1', 'tm2'], lateReminder: true });
  const b9 = lead('Chloe Foster', 'Ben Hayes', 46, 'Cedar Hollow Farm', 'Jonesborough, TN', 'Referral', 'photo', 210, 45); book(b9, 'pk2', ['ad4'], 190, 'pl1', 1, { team: ['tm1', 'tm2'] });
  const b10 = lead('Lily Morgan', 'Owen Price', 95, 'The Loft at Mill Street', 'Asheville, NC', 'Google', 'video', 120, 180); book(b10, 'pk4', ['ad5'], 100, 'pl1', 1);
  const b11 = lead('Nora Ellis', 'Sam Greer', 130, 'Sycamore Lodge', 'Elizabethton, TN', 'Meta ads', 'photo', 75, 15); book(b11, 'pk3', [], 60, 'pl2', 1, { team: ['tm1', 'tm2'] });
  // shot, in editing
  book(lead('Ruby Lawson', 'Cal Henderson', -9, 'Gray Fossil Vineyard', 'Gray, TN', 'Referral', 'both', 260, 30), 'pk5', ['ad1'], 240, 'pl1', 2, { stage: 'editing', team: ['tm1', 'tm2', 'tm3'], done: ['Sneak peeks'] });
  book(lead('Isla Vaughn', 'Theo Marsh', -30, 'Whitestone Chapel', 'Kingsport, TN', 'Instagram', 'photo', 300, 90), 'pk2', ['ad3'], 280, 'pl1', 2, { stage: 'editing', done: ['Sneak peeks'] });
  book(lead('Mia Sanders', 'Jack Doyle', -52, 'Cedar Hollow Farm', 'Jonesborough, TN', 'Meta ads', 'video', 290, 60), 'pk4', [], 270, 'pl1', 2, { stage: 'editing', team: ['tm1', 'tm3'], done: ['Teaser film', 'Thank-you gift and review request'] });
  // delivered
  [['Stella Quinn', 'Reid Palmer', -100, 'Laurel Ridge Barn', 'Referral', 'both', 'pk5', ['ad4']], ['Naomi West', 'Caleb Hart', -140, 'Sycamore Lodge', 'Google', 'photo', 'pk2', []], ['June Abbott', 'Wes Collier', -190, 'The Loft at Mill Street', 'Instagram', 'both', 'pk5', ['ad1', 'ad7']], ['Tessa Lane', 'Drew Keller', -240, 'Gray Fossil Vineyard', 'The Knot', 'video', 'pk4', ['ad5']], ['Ivy Monroe', 'Seth Barlow', -290, 'Roan Mountain overlook', 'Referral', 'photo', 'pk1', ['ad1']]]
    .forEach(([a, b, off, v, src, svc, pk, ad], i) => book(lead(a, b, off, v, 'East Tennessee', src, svc, 230 - off + i * 10, 20 + i * 25), pk, ad, 180 - off + i * 10, 'pl1', 2, { stage: 'delivered' }));
  // lost
  [['Paige Novak', 'Cole Riggs', 220, 'Meta ads', 40, 600, 'Booked another photographer'], ['Dana Whitlock', 'Alex Shaw', 180, 'The Knot', 55, 1500, 'Over budget'], ['Kara Lowell', 'Finn Abrams', 260, 'Instagram', 70, 240, 'Stopped replying']]
    .forEach(([a, b, off, src, cr, resp, why]) => { const p = lead(a, b, off, '', '', src, 'photo', cr, resp); p.status = 'lost'; p.lostReason = why; p.stage = 'responded'; });
  // questionnaire answers for the next wedding
  const f2 = S.forms.find(f => f.id === 'fm2'), fs = f2 && sendForm(b8, 'fm2', { ts: isoAgo(42) }); if (f2) {
  const ans = {}; ['4:30 PM', 'Bridal suite at the barn; Ryan and the groomsmen at the cabin next door', 'Marla Dean, (423) 555-0177', 'Yes', 'Ava\'s grandfather walking her down the aisle\nThe letter exchange before the first look\nSparkler exit', 'Ava\'s parents are divorced; please photograph them separately', 'Wildroot Florals, DJ Tanner, Glow Hair and Makeup', 'Sparkler exit at 9:45 PM', '114 Maple Court, Johnson City, TN'].forEach((v, i) => ans[f2.fields[i].id] = v);
  submitForm(fs, ans, { ts: isoAgo(35), silent: true });
  }
  b8.timeline = draftTimeline('16:30', 'both');
  b8.shots = ['Ava with both grandmothers', 'Ava with mom, then Ava with dad (separately)', 'Both immediate families together', 'Ryan with his three brothers', 'Full wedding party', 'College friends group'].map(t => ({ id: uid('sh'), text: t, done: false }));
  b8.vendors = [{ id: uid('v'), role: 'Planner', name: 'Marla Dean', contact: '(423) 555-0177' }, { id: uid('v'), role: 'Florist', name: 'Wildroot Florals', contact: '' }, { id: uid('v'), role: 'DJ', name: 'DJ Tanner', contact: '' }];
  // runs: leave the inquiry workflow live for the two fresh leads, onboarding for upcoming weddings
  const wf1 = S.workflows[0], wf2 = S.workflows[1];
  if (wf1) [l1, l2].forEach(p => startRun(wf1, p, { ts: p.created }));
  if (wf2) [b8, b9, b10, b11].forEach(p => startRun(wf2, p, { ts: p.bookedAt }));
  S.messages.push({ id: uid('m'), projectId: b9.id, dir: 'in', to: S.settings.studio.email, from: contactOf(b9).email, subject: 'Message from Chloe & Ben', body: 'Hi! Quick question: can we add a second location for portraits before the ceremony? There is a little creek about ten minutes from the farm.', ts: isoAgo(0, 5), status: 'received', read: false });
  // tasks, expenses, time
  addTask({ title: 'Order heirloom album proofs for Stella & Reid', due: addDays(today(), 2) }); addTask({ title: 'Renew equipment insurance', due: addDays(today(), 9) }); addTask({ title: 'Send Sofia & Marcus the pricing guide before the call', projectId: l4.id, due: today() }); addTask({ title: 'Cull Ruby & Cal ceremony cards', due: addDays(today(), -1) });
  [[3, 'Software', 'Gallery hosting', 28], [8, 'Advertising', 'Meta ads', 640], [9, 'Second shooter', 'Jordan Pike: Lawson wedding', 450], [14, 'Travel', 'Fuel and parking, Gray TN', 62], [31, 'Editing', 'Casey Lind: Vaughn gallery', 380], [38, 'Advertising', 'Meta ads', 610], [45, 'Gear', '85mm f/1.4 lens', 1299], [61, 'Albums and prints', 'Album lab: Quinn 10x10', 310], [68, 'Advertising', 'Meta ads', 580], [75, 'Software', 'Editing suite, annual', 240], [96, 'Second shooter', 'Jordan Pike: Quinn wedding', 450], [120, 'Insurance', 'Liability policy', 420], [150, 'Education', 'Lighting workshop', 350]]
    .forEach(([d, cat, vendor, amount]) => S.expenses.push({ id: uid('x'), date: addDays(today(), -d), category: cat, vendor, amount, projectId: '', notes: '' }));
  [[b8.id, 2, 45, 'Timeline planning call'], [b8.id, 6, 30, 'Venue walkthrough notes']].forEach(([pid, d, m, note]) => S.time.push({ id: uid('tm'), projectId: pid, date: addDays(today(), -d), minutes: m, note }));
  S.projects.forEach(p => p.activity.sort((a, b) => b.ts.localeCompare(a.ts)));
  sampleMark(had, hp0);
}
