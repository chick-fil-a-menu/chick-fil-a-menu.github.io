// Small, dependency-free behaviour. The site works without it; this only adds comfort.
(() => {
  const root = document.documentElement;
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  // Theme: light by default, dark only when the visitor picks it.
  const btn = document.querySelector('[data-theme-toggle]');
  const label = () => btn && btn.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  label();
  btn?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    store.set('theme', root.dataset.theme);
    label();
  });

  const $ = (s, r = document) => r.querySelector(s);
  const money = (n) => '$' + n.toFixed(2);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Cards fade up as they scroll into view.
  const cards = [...document.querySelectorAll('.mcard')];
  // Skipped on the home board (71 cards): animating them all costs more speed than it adds.
  if (false && cards.length) { // fade-in removed: content above the fold must show instantly
    root.classList.add('js');
    const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -5%' });
    cards.forEach((c) => io.observe(c));
  }

  // Mood + category filter on the home menu board (menu list on the side, or a sticky row on phones).
  const board = $('#l');
  if (board) {
    const items = [...board.children];
    let cat = '', mood = '';
    const run = () => {
      const q = ($('#q')?.value || '').trim().toLowerCase();
      let n = 0;
      items.forEach((li) => {
        const ok = (!cat || li.dataset.c === cat) && (!mood || li.dataset.m.split(' ').includes(mood)) && li.dataset.n.includes(q);
        if (ok && li.hidden && !reduce) { li.classList.remove('pop'); void li.offsetWidth; li.classList.add('pop'); }
        li.hidden = !ok;
        if (ok) n++;
      });
      if ($('#ct')) $('#ct').textContent = n + (n === 1 ? ' item' : ' items');
      $('#no').hidden = n > 0;
    };
    $('#q')?.addEventListener('input', run);
    // Height of whatever is stuck to the top (the filter row on phones, nothing on desktop)
    const stuck = () => { const f = $('.side--filters'); return f && getComputedStyle(f).position === 'sticky' ? f.offsetHeight : 0; };
    const group = (sel, set) => $(sel)?.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $(sel).querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      // Measure before filtering: was the visitor already scrolled into the list?
      const deep = board.getBoundingClientRect().top < stuck() + 20;
      set(b); run();
      // If so, jump back to the first result so a new category starts at the top, not mid-page.
      if (deep) window.scrollTo({ top: board.getBoundingClientRect().top + scrollY - stuck() - 12, behavior: 'instant' });
    });
    group('#mo', (b) => { mood = b.dataset.m; });
    group('#ch', (b) => { cat = b.dataset.c; });
  }

  // Menu drawer (a <details>, so it works without JS): close on Escape, on a link, or a tap outside.
  const menu = $('[data-menu]');
  if (menu) {
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
    const close = () => { menu.open = false; };
    // Close: the ✕ button, a link inside, or a tap on the dark backdrop (which lands on the <details> itself).
    document.addEventListener('click', (e) => {
      if (!menu.open) return;
      if (e.target.closest('.drawer a')) { close(); return; } // let the link navigate
      if (e.target.closest('[data-menu-close]') || e.target === menu || !menu.contains(e.target)) { e.preventDefault(); close(); }
    });
    menu.addEventListener('toggle', () => root.classList.toggle('menu-open', menu.open));
  }

  // Price alerts. Without a push server, the honest version: once turned on, a browser
  // notification is shown the next time the visitor opens the site after prices were rechecked.
  const toast = (msg) => {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 4200);
  };
  const bell = $('[data-alerts]');
  const prices = root.dataset.prices;
  const setBell = (on) => { if (!bell) return; bell.setAttribute('aria-pressed', on); bell.classList.toggle('on', on); bell.setAttribute('aria-label', on ? 'Turn off price alerts' : 'Turn on price alerts'); };
  const alertsOn = store.get('alerts') === 'on' && 'Notification' in window && Notification.permission === 'granted';
  setBell(alertsOn);
  if (alertsOn && prices && store.get('pricesSeen') && store.get('pricesSeen') !== prices) {
    try { new Notification('Chick-fil-A prices updated', { body: `Menu prices were rechecked on ${prices}. Tap to see what changed.`, icon: '/favicon.svg' }).onclick = () => { location.href = '/changelog/'; }; } catch { toast(`Prices were updated on ${prices}.`); }
  }
  if (prices) store.set('pricesSeen', prices);
  bell?.addEventListener('click', async () => {
    if (bell.getAttribute('aria-pressed') === 'true') { store.set('alerts', 'off'); setBell(false); toast('Price alerts turned off.'); return; }
    if (!('Notification' in window)) { toast('This browser does not support notifications.'); return; }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') { toast('Notifications are blocked. Allow them in your browser settings to get price alerts.'); return; }
    store.set('alerts', 'on'); setBell(true);
    toast('Price alerts on. You will get a notification when prices are updated.');
  });

  // Hero status chip: what a typical restaurant is serving right now (visitor's local time).
  const now = $('[data-now]');
  if (now) {
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    let txt, closed = false;
    if (d.getDay() === 0) { txt = 'Closed today (Sunday) · Opens Monday 6:30 AM'; closed = true; }
    else if (h >= 6.5 && h < 10.5) txt = 'Serving breakfast now · Until 10:30 AM';
    else if (h >= 10.5 && h < 22) txt = 'Lunch & dinner menu now · Open until about 10 PM';
    else { txt = 'Closed now · Breakfast from 6:30 AM'; closed = true; }
    $('[data-now-text]').textContent = txt;
    now.classList.toggle('is-closed', closed);
  }

  // Back-to-top button shows once the visitor is well down the page.
  const top = $('.totop');
  if (top) addEventListener('scroll', () => top.classList.toggle('on', scrollY > 900), { passive: true });

  // Tray: tap + on any card, running total slides up from the bottom.
  const tray = $('#tray');
  const picked = [];
  const drawTray = () => {
    let p = 0, k = 0;
    $('#tl').textContent = '';
    picked.forEach((t, i) => {
      p += t.p; k += t.k;
      const li = document.createElement('li');
      const name = document.createElement('span'); name.textContent = t.n;
      const right = document.createElement('span'); right.textContent = money(t.p) + ' ';
      const x = document.createElement('button'); x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'Remove ' + t.n);
      x.addEventListener('click', () => { picked.splice(i, 1); drawTray(); });
      right.append(x); li.append(name, right); $('#tl').append(li);
    });
    $('#tsum').textContent = `${picked.length} item${picked.length === 1 ? '' : 's'} · about ${money(p)} · ${k} cal`;
    tray.classList.toggle('on', picked.length > 0);
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.ad'); if (!b) return;
    const c = b.closest('.mcard');
    const d = (c.querySelector('.sz input:checked') || c).dataset; // the size picked on the card
    picked.push({ n: d.t, p: +d.p, k: +d.k });
    drawTray();
  });
  $('#clr')?.addEventListener('click', () => { picked.length = 0; drawTray(); });

  // "What's on right now?" slider, starts at the visitor's current time.
  const ts = $('#ts');
  if (ts) {
    const now = new Date(), h = now.getHours() + now.getMinutes() / 60;
    ts.value = Math.min(23, Math.max(5, Math.round(h * 4) / 4));
    const sunday = now.getDay() === 0;
    const show = () => {
      const v = +ts.value, H = Math.floor(v), m = Math.round((v - H) * 60);
      const t = `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`;
      const s = v >= 6.5 && v < 10.5 ? 'Breakfast is on' : v >= 10.5 && v < 22 ? 'Lunch & dinner menu' : 'Closed, back at 6:30 AM';
      $('#tr').textContent = `${t} → ${s}${sunday ? ' (but not today: closed Sundays)' : ''}`;
    };
    ts.addEventListener('input', show); show();
  }

  // Menu table filter.
  document.querySelectorAll('[data-filter]').forEach((input) => {
    const scope = document.querySelector(input.dataset.filter);
    const rows = [...scope.querySelectorAll('tbody tr')];
    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase();
      let group = null;
      rows.forEach((tr) => {
        if (tr.dataset.name) group = tr.dataset.name.includes(q);
        tr.hidden = q && !group;
      });
    });
  });

  // Meal builder / calorie calculator.
  const b = document.querySelector('[data-builder]');
  if (!b) return;
  const data = JSON.parse(document.getElementById('builder-data').textContent);
  const list = b.querySelector('[data-builder-list]');
  const orderEl = b.querySelector('[data-builder-order]');
  const q = b.querySelector('[data-builder-q]');
  const order = [];
  const el = (tag, props = {}, kids = []) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

  data.forEach((it, i) => {
    const sizes = el('div', { className: 'b-sizes' }, it.z.map((z, j) => el('button', { type: 'button', textContent: `+ ${z[0]}`, ariaLabel: `Add ${it.n}, ${z[0]}`, onclick: (e) => { order.push([i, j]); render(); const t = e.currentTarget; t.textContent = '✓ Added'; clearTimeout(t._t); t._t = setTimeout(() => { t.textContent = `+ ${z[0]}`; }, 1200); } })));
    const card = el('div', { className: 'b-item' }, [el('p', { className: 'b-name', innerHTML: `${it.n} <small>· ${it.c}</small>` }), sizes]);
    card.dataset.q = (it.n + ' ' + it.c).toLowerCase();
    list.append(card);
  });
  q.addEventListener('input', () => { const v = q.value.trim().toLowerCase(); list.querySelectorAll('.b-item').forEach((c) => { c.hidden = v && !c.dataset.q.includes(v); }); });

  function render() {
    orderEl.textContent = '';
    let cal = 0, pro = 0, lo = 0, hi = 0, missing = false;
    order.forEach(([i, j], k) => {
      const it = data[i], z = it.z[j];
      cal += z[3] || 0; pro += z[4] || 0; lo += z[1] || 0; hi += z[2] || 0;
      if (z[3] == null) missing = true;
      orderEl.append(el('li', {}, [el('span', { textContent: `${it.n} (${z[0]})${z[3] == null ? ' *' : ''}` }), el('button', { type: 'button', textContent: '×', ariaLabel: `Remove ${it.n}`, onclick: () => { order.splice(k, 1); render(); } })]));
    });
    if (!order.length) orderEl.append(el('li', { className: 'muted', textContent: 'Nothing added yet.' }));
    b.querySelector('[data-t="cal"]').textContent = cal + (missing ? '*' : '');
    b.querySelector('[data-t="pro"]').textContent = pro + ' g';
    b.querySelector('[data-t="price"]').textContent = lo === hi ? money(lo) : `${money(lo)}–${money(hi)}`;
  }
  b.querySelector('[data-builder-clear]').addEventListener('click', () => { order.length = 0; render(); });
})();
