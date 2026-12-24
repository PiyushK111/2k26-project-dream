// No libraries and no stored sign-in: closing the tab signs you out.
// Members' words are always added with textContent, so they can never run as code.
const { url, anonKey } = window.UDAY_CONFIG;
const $ = (id) => document.getElementById(id);
const main = $('main');
let session = null;

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node) node[key] = value;
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((child) => child !== null && child !== undefined));
  return node;
}

const say = (text) => { $('notice').textContent = text; };
const when = (iso) => new Date(iso).toLocaleString();

async function post(path, body, token) {
  const response = await fetch(url + path, {
    method: 'POST',
    headers: { apikey: anonKey, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) throw Object.assign(new Error(data?.message ?? data?.msg ?? 'Request failed'), { status: response.status });
  return data;
}

async function rpc(name, args = {}) {
  try {
    return await post(`/rest/v1/rpc/${name}`, args, session.access_token);
  } catch (error) {
    if (error.status !== 401) throw error;
    session = await post('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token });
    return post(`/rest/v1/rpc/${name}`, args, session.access_token);
  }
}

const PROBLEMS = {
  'moderators only': 'This account is not a moderator.',
  reason_needed: 'Write a reason first.',
  not_allowed: 'This cannot be decided by you, or someone else already did.',
};

/** Runs a task once, with the button switched off meanwhile. */
const press = (task) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  say('');
  try {
    await task();
  } catch (error) {
    say(PROBLEMS[error.message] ?? `Could not do that: ${error.message}`);
  }
  button.disabled = false;
};

function signIn() {
  $('nav').hidden = true;
  const email = el('input', { type: 'email', id: 'email', autocomplete: 'email' });
  const code = el('input', { id: 'code', inputMode: 'numeric', autocomplete: 'one-time-code' });
  main.replaceChildren(el('article', {},
    el('h2', {}, 'Sign in'),
    el('label', { htmlFor: 'email' }, 'Email'), email,
    el('div', { class: 'row' }, el('button', { class: 'main', onclick: press(async () => {
      // Moderators are added by hand, so this page never creates an account.
      await post('/auth/v1/otp', { email: email.value.trim(), create_user: false });
      say('We sent a code to that address.');
    }) }, 'Email me a code')),
    el('label', { htmlFor: 'code' }, 'Code'), code,
    el('div', { class: 'row' }, el('button', { class: 'main', onclick: press(async () => {
      session = await post('/auth/v1/verify', { type: 'email', email: email.value.trim(), token: code.value.trim() });
      await rpc('mod_circles'); // stops here if the account is not a moderator
      say('');
      $('nav').hidden = false;
      await show('queue');
    }) }, 'Sign in'))));
}

const ACTIONS = [
  ['approve', 'Show message', 'main'], ['remove_message', 'Remove message', ''], ['remind', 'Remove and remind', ''],
  ['mute', 'Mute 24 hours', ''], ['suspend', 'Suspend 7 days', ''], ['remove_member', 'Remove person for good', 'grave'],
];

const views = {
  async queue() {
    const items = await rpc('mod_queue');
    if (items.length === 0) return [el('p', {}, 'Nothing is waiting.')];
    return items.map((item) => {
      const reason = el('input', { id: `reason-${item.id}`, maxLength: 300 });
      const context = el('div', { class: 'context' });
      return el('article', { class: item.priority },
        el('h2', {}, `${item.priority === 'urgent' ? 'URGENT: ' : ''}${item.category === 'none' ? 'reported by a member' : item.category.replaceAll('_', ' ')}`),
        el('p', { class: 'meta' }, `${item.author} (${item.author_status}, ${item.past_actions} earlier actions) · ${item.topic.replaceAll('_', ' ')} · ${item.language} · ${when(item.created_at)}`),
        item.reports.length ? el('p', { class: 'meta' }, `Reported: ${item.reports.join(', ')}`) : null,
        item.category === 'self_harm_risk' ? el('p', {}, 'The writer was shown the Help screen. You cannot see who they are. Follow the crisis steps in the moderator guide.') : null,
        el('p', { class: 'body' }, item.body), context,
        el('button', { onclick: press(async () => {
          const lines = await rpc('mod_context', { p_message: item.id });
          context.replaceChildren(...(lines.length ? lines.map((line) => el('p', {}, `${line.author}: ${line.body}`)) : [el('p', {}, 'Nothing before this.')]));
        }) }, 'Show the messages before it (is logged)'),
        el('label', { htmlFor: `reason-${item.id}` }, 'Reason (needed for everything except showing it)'), reason,
        el('div', { class: 'row' }, ...ACTIONS.map(([action, label, look]) => el('button', { class: look, onclick: press(async () => {
          if (action === 'remove_member' && !confirm('Remove this person from all circles for good?')) return;
          await rpc('mod_decide', { p_message: item.id, p_action: action, p_reason: reason.value.trim() || null });
          await show('queue');
        }) }, label))));
    });
  },
  async appeals() {
    const items = await rpc('mod_appeals');
    if (items.length === 0) return [el('p', {}, 'No open appeals.')];
    return items.map((item) => {
      const reason = el('input', { id: `reason-${item.id}`, maxLength: 300 });
      const decide = (overturn) => press(async () => {
        await rpc('mod_decide_appeal', { p_appeal: item.id, p_overturn: overturn, p_reason: reason.value.trim() });
        await show('appeals');
      });
      return el('article', {},
        el('h2', {}, `${item.author} (${item.status})`), el('p', { class: 'meta' }, when(item.created_at)), el('p', { class: 'body' }, item.body),
        ...item.history.map((step) => el('p', { class: 'context' }, `${when(step.created_at)}: ${step.action.replaceAll('_', ' ')}. ${step.reason ?? ''}`)),
        el('label', { htmlFor: `reason-${item.id}` }, 'Reason'), reason,
        el('div', { class: 'row' }, el('button', { class: 'main', onclick: decide(true) }, 'Let them back'), el('button', { onclick: decide(false) }, 'Keep the decision')));
    });
  },
  async circles() {
    const { paused, circles } = await rpc('mod_circles');
    const toggle = (id, next) => press(async () => {
      await rpc('mod_set_paused', { p_circle: id, p_paused: next });
      await show('circles');
    });
    return [
      el('article', {}, el('h2', {}, paused ? 'All circles are paused' : 'Circles are switched on'), el('button', { class: paused ? 'main' : 'grave', onclick: toggle(null, !paused) }, paused ? 'Switch on' : 'Pause everything')),
      ...circles.map((circle) => el('article', {}, el('h2', {}, `${circle.topic.replaceAll('_', ' ')} (${circle.language})`),
        el('p', { class: 'meta' }, `${circle.is_open ? 'Open' : 'Closed'} · ${circle.members} people`), el('button', { onclick: toggle(circle.id, circle.is_open) }, circle.is_open ? 'Close' : 'Open'))),
    ];
  },
  async terms() {
    const terms = await rpc('mod_terms');
    const field = (id, label, options) => {
      const input = options ? el('select', { id }, ...options.map((value) => el('option', { value }, value.replaceAll('_', ' ')))) : el('input', { id, maxLength: 80 });
      return [input, el('label', { htmlFor: id }, label)];
    };
    const [term, termLabel] = field('term', 'Word or phrase');
    const [language, languageLabel] = field('language', 'Language', ['en', 'hinglish', 'hi']);
    const [category, categoryLabel] = field('category', 'Kind', ['abuse', 'slur', 'sexual', 'threat', 'drugs', 'self_harm_encouragement']);
    const [severity, severityLabel] = field('severity', 'What happens', ['block', 'hold']);
    const save = async (item, active) => {
      await rpc('mod_save_term', { p_term: item.term, p_language: item.language, p_category: item.category, p_severity: item.severity, p_active: active });
      await show('terms');
    };
    return [
      el('article', {}, el('h2', {}, 'Add or change'), termLabel, term, languageLabel, language, categoryLabel, category, severityLabel, severity,
        el('div', { class: 'row' }, el('button', { class: 'main', onclick: press(() => save({ term: term.value, language: language.value, category: category.value, severity: severity.value }, true)) }, 'Save'))),
      el('details', {}, el('summary', {}, `Show all ${terms.length} (contains hurtful words)`),
        el('table', {}, ...terms.map((item) => el('tr', {}, el('td', {}, item.term), el('td', {}, item.language), el('td', {}, `${item.category.replaceAll('_', ' ')}, ${item.severity}`),
          el('td', {}, el('button', { onclick: press(() => save(item, !item.active)) }, item.active ? 'Switch off' : 'Switch on')))))),
    ];
  },
  async audit() {
    const rows = await rpc('mod_audit');
    return [el('table', {}, el('tr', {}, ...['When', 'Moderator', 'Person', 'Action', 'Reason'].map((text) => el('th', {}, text))),
      ...rows.map((row) => el('tr', {}, ...[when(row.created_at), row.moderator ?? '', row.target ?? '', row.action.replaceAll('_', ' '), row.reason ?? ''].map((text) => el('td', {}, text)))))];
  },
};

async function show(name) {
  for (const button of document.querySelectorAll('[data-view]')) button.toggleAttribute('aria-current', false);
  const current = document.querySelector(`[data-view=${name}]`);
  current.setAttribute('aria-current', 'page');
  main.replaceChildren(...(await views[name]()));
}

for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', press(() => show(button.dataset.view)));
$('sign-out').addEventListener('click', press(async () => {
  await post('/auth/v1/logout?scope=local', {}, session.access_token).catch(() => undefined);
  session = null;
  say('');
  signIn();
}));

if (url && anonKey) signIn();
else say('Fill in config.js first.');
