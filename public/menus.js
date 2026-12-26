const el = (tag, cls, ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k !== undefined && k !== null && k !== false));
  return e;
};
const button = (cls, text, onclick) => Object.assign(el('button', cls, text), { onclick, type: 'button' });
const hm = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;

export function initMenus({ api, t, mine, getBoards, loadBoards, install }) {
  const root = document.getElementById('panel');
  const fa = () => document.documentElement.lang === 'fa';
  const L = (f, e) => (fa() ? f : e);
  const num = (n) => n.toLocaleString(fa() ? 'fa-IR' : 'en-US');
  const close = () => (root.hidden = true);
  root.onclick = (e) => e.target === root && close();
  addEventListener('keydown', (e) => e.key === 'Escape' && close());
  const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });

  function sheet(title, tabs) {
    const body = el('div', 'body');
    const bar = el('div', 'seg');
    const show = (i) => {
      [...bar.children].forEach((b, j) => b.classList.toggle('on', i === j));
      body.replaceChildren(...tabs[i][1]());
    };
    tabs.forEach(([name], i) => bar.append(button('', name, () => show(i))));
    const x = button('x', '✕', close);
    x.ariaLabel = t('close');
    root.replaceChildren(el('div', 'sheet', el('header', '', el('h2', '', title), x), bar, body));
    root.hidden = false;
    show(0);
  }

  const card = (label, value) => el('div', 'card', el('small', '', label), el('b', '', value));

  // PWA install row: Chrome/Android prompt when available, otherwise a short iOS hint.
  const installRow = () => {
    const info = install?.info?.() || {};
    if (info.installed) return el('div', 'install-note', t('installed'));
    if (info.canPrompt)
      return button('primary install', t('install'), async () => {
        if (await install.prompt()) close();
      });
    if (info.ios) return el('div', 'install-note', t('iosInstall'));
    return null;
  };

  async function stats() {
    const [s, me] = await Promise.all(['stats', 'me'].map(async (p) => (await api(p)).json()));
    const overview = () => {
      const today = s.week[6];
      const pct = Math.min(100, Math.round((today / s.goal) * 100));
      const fill = el('i');
      fill.style.width = pct + '%';
      const max = Math.max(s.goal, ...s.week);
      const days = s.week.map((v, i) => {
        const bar = el('i');
        bar.style.height = (v / max) * 100 + '%';
        const d = new Date(Date.now() - (6 - i) * 864e5);
        const name = d.toLocaleDateString(fa() ? 'fa-IR' : 'en-US', { weekday: 'narrow' });
        const col = el('div', i === 6 ? 'day now' : 'day', el('span', '', bar), el('small', '', name));
        col.title = hm(v);
        return col;
      });
      const step = (d) => async () => {
        const hours = Math.max(0.5, Math.min(24, s.goal / 3600 + d));
        if ((await post('goal', { hours })).ok) {
          s.goal = hours * 3600;
          root.querySelector('.seg button').click();
        }
      };
      return [
        el('div', 'hero', el('small', '', t('today')), el('strong', '', hm(today)),
          el('div', 'progress', fill), el('small', '', `${num(pct)}${L('٪ از هدف', '% of goal')}`)),
        el('div', 'cards', card(t('rank'), s.rank ? num(s.rank) : '—'),
          card(t('streak'), num(s.streak)), card(L('مجموع', 'Total'), hm(me.total))),
        el('div', 'week', ...days),
        el('div', 'row', el('span', '', t('goal')),
          el('div', 'stepper', button('', '−', step(-0.5)), el('b', '', num(s.goal / 3600)), button('', '+', step(0.5)))),
        s.badges.length && el('div', 'badges', ...s.badges.map((n) => el('span', '', `🔥 ${num(n)}`))),
        installRow(),
      ].filter(Boolean);
    };
    const account = () => {
      let avatar = me.avatar || 'male';
      const picks = ['male', 'female'].map((a) =>
        button(a === avatar ? 'on' : '', t(a), (e) => {
          avatar = a;
          picks.forEach((b) => b.classList.toggle('on', b === e.currentTarget));
        }),
      );
      const country = Object.assign(el('input'), { value: me.country || '', placeholder: t('country') });
      const off = button('danger', t('off2'), async () => {
        if (!off.dataset.armed) {
          off.dataset.armed = 1;
          off.textContent = t('sure');
          return;
        }
        await post('deactivate', {});
        location.reload();
      });
      const admin = mine()?.admin && Object.assign(el('a', 'link', t('admin')), { href: '/admin.html' });
      return [
        el('div', 'seg', ...picks),
        country,
        button('primary', L('ذخیره', 'Save'), async () => {
          if ((await post('profile', { avatar, country: country.value })).ok) location.reload();
        }),
        installRow(),
        admin,
        off,
      ].filter(Boolean);
    };
    sheet(t('stats'), [[L('مرور', 'Overview'), overview], [L('حساب', 'Account'), account]]);
  }

  async function ranking() {
    await loadBoards();
    const list = (key) => () => {
      const rows = getBoards()[key].map((r, i) =>
        el('li', i < 3 ? 'top' : '', el('b', '', num(i + 1)), el('span', '', r.name), el('time', '', hm(r.total))),
      );
      return [rows.length ? el('ol', '', ...rows) : el('p', 'empty', L('هنوز رکوردی ثبت نشده', 'No records yet'))];
    };
    sheet(L('رتبه‌بندی', 'Leaderboard'), [
      [t('today'), list('day')],
      [L('این ماه', 'This month'), list('month')],
      [L('کل', 'All time'), list('all')],
    ]);
  }

  document.getElementById('sb').onclick = stats;
  document.getElementById('tb').onclick = ranking;
}
