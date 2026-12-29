(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = ms => new Promise(r => setTimeout(r, still.matches ? 0 : ms));
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids);
    return n;
  };
  const say = (node, text, tone = '') => {
    node.textContent = text;
    node.classList.toggle('good', tone === 'good');
    node.classList.toggle('bad', tone === 'bad');
  };

  /* ---------- menu ---------- */
  const nav = $('#nav'), menu = $('.menu-btn');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', open);
  };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', () => setMenu(false));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); }
  });

  /* ---------- project tabs ---------- */
  const tabs = $$('#tabs a'), panels = $$('.project');
  $('#tabs').setAttribute('role', 'tablist');
  $('#tabs').setAttribute('aria-label', 'Projects');
  const idOf = t => t.hash.slice(1);
  tabs.forEach(t => {
    t.setAttribute('role', 'tab');
    t.setAttribute('aria-controls', idOf(t));
  });
  panels.forEach(p => {
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', 'tab-' + p.id);
  });
  function show(id) {
    if (!panels.some(p => p.id === id)) return false;
    panels.forEach(p => p.classList.toggle('active', p.id === id));
    $('#projects').dataset.theme = id;
    tabs.forEach(t => {
      const on = idOf(t) === id;
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      if (on) {
        const bar = t.parentElement;
        bar.scrollLeft = t.offsetLeft - bar.offsetLeft - 24;
      }
    });
    return true;
  }
  const pick = t => { show(idOf(t)); history.replaceState(null, '', t.hash); };
  tabs.forEach((t, i) => {
    t.addEventListener('click', e => { e.preventDefault(); pick(t); });
    t.addEventListener('keydown', e => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (e.key === ' ') { e.preventDefault(); pick(t); }
      if (to === undefined) return;
      e.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      pick(next);
      next.focus({ preventScroll: true });
    });
  });
  const openHash = () => {
    if (show(location.hash.slice(1))) $('#projects').scrollIntoView();
  };
  show('my-tech');
  // Links elsewhere on the page also work when their hash is already current.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.closest('#tabs') || !show(a.hash.slice(1))) return;
    e.preventDefault();
    history.pushState(null, '', a.hash);
    $('#projects').scrollIntoView();
    $('#tab-' + a.hash.slice(1)).focus({ preventScroll: true });
  });
  addEventListener('hashchange', openHash);
  addEventListener('popstate', openHash);
  addEventListener('load', openHash);

  /* ---------- hero map ---------- */
  const map = $('#map'), svg = $('#wires'), log = $('#log');
  const NS = 'http://www.w3.org/2000/svg';
  const nodes = Object.fromEntries($$('.node').map(n => [n.dataset.node, n]));
  const wires = {};
  for (const k of ['in', 'live', 'queue', 'save', 'direct']) {
    wires[k] = document.createElementNS(NS, 'path');
    wires[k].setAttribute('class', 'wire' + (k === 'direct' ? '' : ' on'));
    svg.append(wires[k]);
  }

  function draw() {
    const o = map.getBoundingClientRect();
    const b = Object.fromEntries(Object.entries(nodes).map(([k, n]) => {
      const r = n.getBoundingClientRect();
      return [k, { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top,
        cx: r.left - o.left + r.width / 2, cy: r.top - o.top + r.height / 2 }];
    }));
    const h = (x1, y1, x2, y2) => `M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
    const v = (x, y1, y2) => `M${x} ${y1}V${y2}`;
    const { client: c, server: s, redis: q, db: d, tech: t } = b;
    const phone = s.t > c.b;
    const right = t.cx;
    const set = phone
      ? { in: v(c.cx, c.b, s.t), live: v(t.cx, s.t, t.b), queue: v(q.cx, s.b, q.t), save: v(q.cx, q.b, d.t), direct: v(right, s.b, d.t) }
      : {
        in: h(c.r, c.cy, s.l, s.cy - 22), live: h(s.l, s.cy + 22, t.r, t.cy),
        queue: h(s.r, s.cy - 22, q.l, q.cy), save: h(q.r, q.cy, d.l, d.cy - 22),
        direct: h(s.r, s.cy + 22, d.l, d.cy + 22)
      };
    for (const k in set) wires[k].setAttribute('d', set[k]);
  }
  draw();
  new ResizeObserver(draw).observe(map);
  if (document.fonts) document.fonts.ready.then(draw);

  const st = { up: true, sent: 0, got: 0, saved: 0, waiting: 0, flushing: false };
  /* recent saves, drawn as a moving strip */
  const strip = $('#strip'), pen = strip.getContext('2d');
  const history60 = Array.from({ length: 60 }, () => [0, 0]);
  const record = (n, direct) => { history60[59][direct ? 1 : 0] += n; };
  function drawStrip() {
    const w = strip.clientWidth, h = strip.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (strip.width !== w * d) { strip.width = w * d; strip.height = h * d; }
    pen.setTransform(d, 0, 0, d, 0, 0);
    pen.clearRect(0, 0, w, h);
    const step = w / 60, max = Math.max(8, ...history60.map(x => x[0] + x[1]));
    history60.forEach(([a, b], i) => {
      const ha = a / max * (h - 4), hb = b / max * (h - 4);
      pen.fillStyle = '#21413a'; pen.fillRect(i * step, h - 2, step - 3, 2);
      pen.fillStyle = '#7fd6a8'; pen.fillRect(i * step, h - ha, step - 3, ha);
      pen.fillStyle = '#f2a93b'; pen.fillRect(i * step, h - ha - hb, step - 3, hb);
    });
  }
  const bubble = $('#bubble');
  const quip = text => {
    bubble.textContent = text;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
  };

  const paint = () => {
    $('#c-sent').textContent = st.sent;
    $('#c-got').textContent = st.got;
    $('#c-saved').textContent = st.saved;
    $('#c-wait').textContent = st.up ? st.waiting + ' waiting' : (st.waiting ? `Down, ${st.waiting} held` : 'Down');
    $('#c-route').textContent = st.up ? 'Routing through Redis' : 'Saving directly';
  };
  const hit = async k => {
    nodes[k].classList.add('hit');
    await wait(260);
    nodes[k].classList.remove('hit');
  };
  function travel(k, ms = 480, batch = false) {
    if (still.matches || document.hidden) return Promise.resolve();
    return new Promise(done => {
      const dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('class', 'packet' + (batch ? ' batch' : ''));
      dot.setAttribute('r', batch ? 9 : 6);
      svg.append(dot);
      const t0 = performance.now();
      (function step(now) {
        const p = Math.max(0, Math.min(1, (now - t0) / ms));
        const at = wires[k].getPointAtLength(wires[k].getTotalLength() * p);
        dot.setAttribute('cx', at.x);
        dot.setAttribute('cy', at.y);
        if (p < 1 && !document.hidden) requestAnimationFrame(step);
        else { dot.remove(); done(); }
      })(t0);
    });
  }
  const deliver = async () => { await travel('live'); st.got++; paint(); hit('tech'); };
  const saveDirect = async () => { await travel('direct', 620); st.saved++; record(1, true); paint(); hit('db'); };

  async function flush() {
    if (st.flushing || !st.up || !st.waiting) return;
    st.flushing = true;
    await wait(1100);
    if (st.up && st.waiting) {
      const n = st.waiting;
      st.waiting = 0;
      paint();
      await travel('save', 520, true);
      st.saved += n;
      record(n);
      paint();
      hit('db');
      if (st.tell) log.textContent = n === 1
        ? 'Saved. The message left the Redis Stream once PostgreSQL had it.'
        : `${n} messages were saved to PostgreSQL in one batch, instead of ${n} separate writes.`;
      st.tell = false;
    }
    st.flushing = false;
    flush();
  }
  async function send(quiet) {
    st.sent++;
    paint();
    await travel('in');
    hit('server');
    if (st.up) {
      if (!quiet) log.textContent = 'The message is on its way to the technician, and into the Redis Stream.';
      deliver();
      await travel('queue');
      if (st.up) { st.waiting++; paint(); hit('redis'); flush(); }
      else saveDirect(); // Redis went down while this message was on the wire
    } else {
      if (!quiet) log.textContent = 'Redis is down, so the message is saved straight to PostgreSQL. The technician still gets it.';
      await saveDirect();
      deliver();
    }
  }
  $('#send').addEventListener('click', () => { st.tell = true; send(); quip(st.up ? 'Delivered first, saved in a batch.' : 'No Redis? No problem.'); });
  $('#load').addEventListener('click', async () => {
    st.tell = true;
    quip(st.up ? '20 at once? The stream was built for that.' : '20 at once, and no Redis. Still fine.');
    log.textContent = st.up
      ? '20 messages at once. Watch them collect in the stream and get saved together.'
      : '20 messages at once with Redis down. Each one is saved on its own: slower, but safe.';
    for (let i = 0; i < 20; i++) { send(true); await wait(70); }
  });
  $('#redis').addEventListener('click', e => {
    st.up = !st.up;
    st.tell = false;
    $('#top').classList.toggle('is-down', !st.up);
    quip(st.up ? 'And we are back. Nothing lost.' : 'You broke it! Now watch the orange line.');
    e.target.textContent = st.up ? 'Take Redis down' : 'Bring Redis back';
    e.target.setAttribute('aria-pressed', !st.up);
    nodes.redis.classList.toggle('down', !st.up);
    for (const k of ['queue', 'save']) wires[k].classList.toggle('dead', !st.up);
    wires.direct.classList.toggle('live', !st.up);
    log.textContent = st.up
      ? 'Redis is back. Anything it was holding is saved now, and new messages use the stream again.'
      : 'Redis is down. New messages now go straight to PostgreSQL. Send one and see.';
    paint();
    flush();
  });
  paint();

  // Background traffic runs only while the map is on screen, and can be paused.
  let paused = still.matches, seen = false;
  const pause = $('#pause');
  const setPaused = v => {
    paused = v;
    pause.setAttribute('aria-pressed', v);
    pause.textContent = v ? 'Start traffic' : 'Pause traffic';
    $('#top').classList.toggle('is-paused', v);
  };
  setPaused(paused);
  pause.addEventListener('click', () => setPaused(!paused));
  new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(map);
  let beat = 0;
  setInterval(() => {
    if (document.hidden || !seen) return;
    if (!paused && ++beat % 2 === 0) send(true);
    if (!paused || st.sent) { drawStrip(); }
    if (!paused) { history60.shift(); history60.push([0, 0]); }
  }, 450);
  drawStrip();

  /* portrait follows the pointer slightly */
  if (!still.matches && matchMedia('(hover: hover)').matches) {
    const face = $('.person img'), lines = $('.person .lines');
    $('#top').addEventListener('pointermove', e => {
      const x = e.clientX / innerWidth - .5;
      face.style.translate = `${x * 10}px 0`;
      lines.style.translate = `${x * -18}px 0`;
    });
  }

  /* ---------- My Tech Assist: who sees what ---------- */
  const people = {
    customer: { name: 'Asha', can: t => t.customer === 'Asha', why: 'It belongs to another customer.' },
    technician: { name: 'Ravi', can: t => t.tech === 'Ravi', why: 'It is not assigned to Ravi.' },
    admin: { name: 'Meera', can: () => true }
  };
  const tickets = [
    { id: 201, title: 'Printer is offline', customer: 'Asha', tech: 'Ravi' },
    { id: 202, title: 'Laptop will not start', customer: 'Asha', tech: 'Nina' },
    { id: 203, title: 'Slow home Wi-Fi', customer: 'Dev', tech: 'Ravi' },
    { id: 204, title: 'Email setup', customer: 'Dev', tech: 'Nina' }
  ];
  let role = 'customer';
  function drawTickets() {
    const who = people[role];
    $('#tickets').replaceChildren(...tickets.map(t => {
      const b = el('button', { type: 'button', textContent: 'Open' });
      b.setAttribute('aria-label', `Open ticket ${t.id}`);
      b.addEventListener('click', () => {
        const yes = who.can(t), row = b.parentElement;
        $('.stamp', row)?.remove();
        const mark = el('span', { className: yes ? 'stamp yes' : 'stamp', textContent: yes ? '200' : '403' });
        mark.setAttribute('aria-hidden', true);
        row.append(mark);
        yes ? say($('#ticket-out'), `200 OK. ${who.name} can read ticket ${t.id}, "${t.title}".`, 'good')
        : say($('#ticket-out'), `403 Forbidden. ${who.why} The server refuses, whatever the app shows.`, 'bad');
      });
      return el('li', { className: who.can(t) ? '' : 'no' },
        el('div', {}, `${t.id}: ${t.title}`, el('small', { textContent: `Customer ${t.customer}, technician ${t.tech}` })), b);
    }));
    say($('#ticket-out'), `${who.name} can open ${tickets.filter(who.can).length} of ${tickets.length} tickets.`);
  }
  const segment = (box, fn) => $$('button', box).forEach(b => b.addEventListener('click', () => {
    $$('button', box).forEach(x => x.setAttribute('aria-pressed', x === b));
    fn(b);
  }));
  segment($('#roles'), b => { role = b.dataset.role; drawTickets(); });
  drawTickets();

  /* ---------- CRM: board and cross-server chat ---------- */
  const stages = ['Qualified', 'Proposal', 'Won'];
  const deals = [
    { name: 'Annual support', size: '₹4.5 lakh', at: 0 },
    { name: 'Office rollout', size: '₹12 lakh', at: 1 }
  ];
  let dragged = null;
  function confetti(from) {
    if (still.matches || !from) return;
    const r = from.getBoundingClientRect(), hue = ['#f2a93b', '#7fd6a8', '#ff6a4d', '#5fb8f0', '#fff'];
    for (let i = 0; i < 46; i++) {
      const b = el('i', { className: 'bit' });
      b.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + 20}px;background:${hue[i % 5]}`;
      document.body.append(b);
      const x = (Math.random() - .5) * 460, up = -90 - Math.random() * 190;
      b.animate([
        { transform: 'none' },
        { transform: `translate(${x * .7}px,${up}px) rotate(${x}deg)`, offset: .35, easing: 'ease-in' },
        { transform: `translate(${x}px,${380 + Math.random() * 150}px) rotate(${x * 4}deg)`, opacity: 0 }
      ], { duration: 1300 + Math.random() * 700, easing: 'ease-out' }).onfinish = () => b.remove();
    }
  }
  const won = d => { if (d.at === 2) confetti($('.col:nth-child(3) .deal:last-child')); };
  function drawBoard(focus) {
    $('#board').replaceChildren(...stages.map((s, i) => {
      const col = el('div', { className: 'col' }, el('h5', { textContent: s }));
      col.addEventListener('dragover', e => { if (dragged) { e.preventDefault(); col.classList.add('over'); } });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', e => { e.preventDefault(); if (dragged) { const d = dragged, moved = d.at !== i; d.at = i; dragged = null; drawBoard(); if (moved) won(d); } });
      deals.filter(d => d.at === i).forEach(d => {
        const act = (key, text, label, fn, disabled) => {
          const b = el('button', { type: 'button', textContent: text, disabled });
          b.setAttribute('aria-label', label);
          b.dataset.key = d.name + key;
          b.addEventListener('click', fn);
          return b;
        };
        const move = (by, key) => () => { d.at += by; drawBoard(d.name + key); won(d); };
        const card = el('div', { className: 'deal', draggable: true },
          el('b', { textContent: d.name }), el('small', { textContent: d.size }),
          el('div', {},
            act('back', '←', `Move ${d.name} back`, move(-1, 'back'), i === 0),
            act('next', '→', `Move ${d.name} forward`, move(1, 'next'), i === 2),
            act('share', 'Share', `Share ${d.name} in team chat`, () => share(d))));
        card.addEventListener('dragstart', e => { dragged = d; e.dataTransfer.setData('text/plain', d.name); });
        card.addEventListener('dragend', () => { dragged = null; $$('.col').forEach(c => c.classList.remove('over')); });
        col.append(card);
      });
      return col;
    }));
    if (focus) {
      const b = $$('#board button').find(x => x.dataset.key === focus);
      if (b) (b.disabled ? $('button:not(:disabled)', b.parentElement) : b).focus();
    }
  }
  async function share(d) {
    const text = `${d.name}, ${d.size}. Stage: ${stages[d.at]}.`;
    const hop = $('#hop');
    hop.classList.remove('go');
    void hop.offsetWidth;
    hop.classList.add('go');
    await wait(900);
    const box = $('#inbox');
    $('.empty', box)?.remove();
    box.prepend(el('li', {}, el('b', { textContent: 'You: ' }), text));
    while (box.children.length > 3) box.lastChild.remove();
  }
  drawBoard();

  /* ---------- RedSky: joined text or parameter ---------- */
  const ships = [['SHP-101', 'Delhi to Pune'], ['SHP-102', 'Mumbai to London'], ['SHP-103', 'Noida to Dubai']];
  const ref = $('#ref');
  let mode = 'old';
  function runSql() {
    const v = ref.value, pre = $('#sql'), out = $('#sql-out');
    const input = el('mark', { textContent: v || ' ' });
    if (mode === 'old') pre.replaceChildren("SELECT * FROM shipment\nWHERE ref = '", input, "'");
    else pre.replaceChildren('SELECT * FROM shipment\nWHERE ref = :ref\n\n:ref = ', input);

    let match = s => s[0] === v.trim().toUpperCase();
    let state = '';
    if (mode === 'old' && v.includes("'")) {
      const attack = /'\s*or\s+(?:'([^']*)'\s*=\s*'([^']*)|(\d+)\s*=\s*(\d+)\s*(?:--\s|#|or\s+'))/i.exec(v);
      if (attack && (attack[1] ?? attack[3]) === (attack[2] ?? attack[4])) { match = () => true; state = 'leak'; }
      else { match = () => false; state = 'broken'; }
    }
    const n = ships.filter(match).length;
    $('#rows').replaceChildren(...ships.map(s => el('li', { className: match(s) ? (state === 'leak' ? 'on leak' : 'on') : '' },
      el('span', { textContent: s[0] }), el('span', { textContent: s[1] }))));
    $('#demo-redsky').classList.toggle('leaking', state === 'leak');
    if (state === 'leak') say(out, 'Every shipment leaked. The input became part of the SQL command.', 'bad');
    else if (state === 'broken') say(out, 'The quote broke out of the text and changed the query. That is the weakness attackers use.', 'bad');
    else if (mode === 'new' && v.includes("'")) say(out, 'Nothing leaked. The database looked for a shipment with exactly that text and found none.', 'good');
    else say(out, n ? '1 shipment found.' : 'No shipment has that reference.');
  }
  ref.addEventListener('input', runSql);
  segment($('#sqlmode'), b => { mode = b.dataset.mode; runSql(); });
  $$('[data-fill]').forEach(b => b.addEventListener('click', () => { ref.value = b.dataset.fill; runSql(); }));
  runSql();

  /* ---------- ATS: cache ---------- */
  const store = new Set(), hops = $$('#path li'), cache = $('#cache');
  let req = 0, reads = 0, turn = 0;
  function bars() {
    const max = Math.max(10, req);
    $('#bar-req').style.transform = `scaleX(${req / max})`;
    $('#bar-db').style.transform = `scaleX(${reads / max})`;
    $('#n-req').textContent = req;
    $('#n-db').textContent = reads;
  }
  $$('#art button').forEach(b => b.addEventListener('click', async () => {
    const name = b.dataset.art, on = cache.checked, found = on && store.has(name), mine = ++turn;
    req++;
    if (!found) reads++;
    if (on) store.add(name);
    bars();
    say($('#ats-out'), found ? `${name} came from Redis. MySQL did no work.`
      : on ? `${name} was not in Redis yet, so MySQL answered and Redis kept a copy.`
        : `The cache is off, so MySQL answered. It will do the same work every time.`, found ? 'good' : '');
    const frame = $(`[data-frame="${name}"]`);
    frame.classList.remove('shown', 'slow');
    void frame.offsetWidth;
    frame.classList.add('shown');
    frame.classList.toggle('slow', !found);
    hops.forEach(h => h.classList.remove('on'));
    for (const i of found ? [0, 1] : on ? [0, 1, 2] : [0, 2]) {
      if (mine !== turn) return;
      hops[i].classList.add('on');
      await wait(200);
    }
  }));
  cache.addEventListener('change', () => {
    turn++;
    store.clear();
    hops.forEach(h => h.classList.remove('on'));
    hops[1].classList.toggle('off', !cache.checked);
    say($('#ats-out'), cache.checked ? 'Cache on, and empty.' : 'Cache off. Every request now goes to MySQL.');
  });
  $('#ats-reset').addEventListener('click', () => {
    turn++; req = reads = 0; store.clear(); bars();
    $$('.frame').forEach(f => f.classList.remove('shown', 'slow'));
    hops.forEach(h => h.classList.remove('on'));
    say($('#ats-out'), 'No requests yet.');
  });

  /* ---------- OPS: scheduling ---------- */
  const steps = ['Packing', 'Loading', 'Delivery', 'Delivered'];
  const jobs = [
    { name: 'Sharma home', from: 8, to: 12 },
    { name: 'City gallery', from: 10, to: 14 },
    { name: 'Iyer office', from: 14, to: 18 }
  ].map(j => ({ ...j, truck: 'Truck 1', crew: 'Crew A', step: -1 }));
  const hour = h => `${h}:00`;
  const spots = [84, 84, 245, 400];
  let last = {};
  function drive() {
    ['Truck 1', 'Truck 2'].forEach((t, i) => {
      const j = last[t] && last[t].step >= 0 && last[t].truck === t ? last[t] : null;
      $('#truck' + (i + 1)).style.transform = `translate(${j ? spots[j.step] + (j.step === 1 ? 12 : 0) : 84 + i * 76}px, ${i ? 138 : 122}px)`;
    });
  }
  function drawOps(focus) {
    drive();
    $('#jobs').replaceChildren(...jobs.map((j, i) => {
      const row = el('div', { className: 'job' },
        el('div', {}, el('b', { textContent: j.name }), el('small', { textContent: `${hour(j.from)} to ${hour(j.to)}` })));
      const go = el('button', { type: 'button' });
      if (j.step < 0) {
        for (const [key, label, opts] of [['truck', 'Truck', ['Truck 1', 'Truck 2']], ['crew', 'Crew', ['Crew A', 'Crew B']]]) {
          const s = el('select', {}, ...opts.map(o => el('option', { textContent: o, value: o })));
          s.value = j[key];
          s.setAttribute('aria-label', `${label} for ${j.name}`);
          s.addEventListener('change', () => { j[key] = s.value; });
          row.append(el('label', {}, label, s));
        }
        go.textContent = 'Assign';
        go.addEventListener('click', () => {
          for (const key of ['truck', 'crew']) {
            const other = jobs.find(o => o !== j && o.step >= 0 && o.step < 3 && o[key] === j[key] && o.from < j.to && j.from < o.to);
            if (other) {
              say($('#ops-out'), `Refused. ${j[key]} is on ${other.name} from ${hour(other.from)} to ${hour(other.to)}. Choose another.`, 'bad');
              return;
            }
          }
          j.step = 0;
          last[j.truck] = j;
          drawOps(i);
          say($('#ops-out'), `${j.name} is booked with ${j.truck} and ${j.crew}. Packing has started.`, 'good');
        });
      } else {
        row.append(el('p', { className: 'stage', textContent: `${steps[j.step]}, ${j.truck}, ${j.crew}` }));
        go.textContent = j.step < 3 ? 'Next stage' : 'Reset job';
        go.addEventListener('click', () => {
          last[j.truck] = j;
          j.step = j.step < 3 ? j.step + 1 : -1;
          drawOps(i);
          say($('#ops-out'), j.step < 0 ? `${j.name} is unassigned again.` : `${j.name}: ${steps[j.step].toLowerCase()}.`);
        });
      }
      go.setAttribute('aria-label', `${go.textContent}: ${j.name}`);
      row.append(go);
      return row;
    }));
    $('#day').replaceChildren(...['Truck 1', 'Truck 2'].map(t => {
      const lane = el('div');
      jobs.filter(j => j.step >= 0 && j.truck === t).forEach(j => {
        const bar = el('i', { textContent: j.name });
        bar.style.left = (j.from - 8) * 10 + '%';
        bar.style.width = (j.to - j.from) * 10 + '%';
        lane.append(bar);
      });
      return el('div', { className: 'lane' }, el('span', { textContent: t }), lane);
    }), el('div', { className: 'hours' }, ...['8:00', '13:00', '18:00'].map(h => el('span', { textContent: h }))));
    if (focus !== undefined) $$('#jobs .job > button')[focus].focus();
  }
  drawOps();

  /* ---------- skills ---------- */
  const used = $('#used'), web = $('#skill-wires');
  let wired = null;
  function wire() {
    web.replaceChildren();
    web.classList.remove('draw');
    if (!wired) return;
    const o = web.getBoundingClientRect(), a = wired.getBoundingClientRect();
    if (!o.width) return;
    const x1 = a.right - o.left, y1 = a.top + a.height / 2 - o.top;
    $$('li.on', used).forEach(li => {
      const b = li.getBoundingClientRect(), x2 = used.getBoundingClientRect().left - o.left - 12, y2 = b.top + b.height / 2 - o.top;
      const p = document.createElementNS(NS, 'path'), edge = $('#skill-list').getBoundingClientRect().right - o.left;
      p.setAttribute('d', `M${x1} ${y1}H${edge}C${(edge + x2) / 2} ${y1} ${(edge + x2) / 2} ${y2} ${x2} ${y2}`);
      web.append(p);
    });
  }
  new ResizeObserver(wire).observe($('#skills-in'));
  $$('#skill-list span[data-in]').forEach(s => {
    const b = el('button', { type: 'button', textContent: s.textContent });
    b.setAttribute('aria-pressed', false);
    b.addEventListener('click', () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      $$('#skill-list button').forEach(x => x.setAttribute('aria-pressed', on && x === b));
      used.classList.toggle('pick', on);
      const ids = s.dataset.in.split(' ');
      $$('li', used).forEach(li => li.classList.toggle('on', on && ids.includes(li.dataset.p)));
      wired = on ? b : null;
      wire();
      void web.getBoundingClientRect();
      web.classList.add('draw');
    });
    s.replaceWith(b);
  });
  $$('#skill-list button').find(b => b.textContent === 'Redis').click();

  /* ---------- copy email ---------- */
  $('#copy').addEventListener('click', async e => {
    const b = e.target;
    try { await navigator.clipboard.writeText('uks24583016@gmail.com'); b.textContent = 'Copied'; }
    catch { b.textContent = 'Select it to copy'; }
    setTimeout(() => { b.textContent = 'Copy email'; }, 2000);
  });
})();
