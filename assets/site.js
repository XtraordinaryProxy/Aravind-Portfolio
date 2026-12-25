(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = !reduced.matches;

  /* ---------- Headline: "ambiguous specs" never quite settles ---------- */
  const h1 = $('h1');
  h1.setAttribute('aria-label', h1.textContent.replace(/\s+/g, ' ').trim());
  const letters = [];
  $$('.unsettled', h1).forEach(word => {
    const text = word.textContent;
    word.textContent = '';
    for (const ch of text) {
      const s = document.createElement('span');
      s.textContent = ch;
      word.append(s);
      letters.push(s);
    }
  });
  $$('.line', h1).forEach(l => l.setAttribute('aria-hidden', 'true'));
  // Widths are dealt in opposing pairs so the line keeps roughly the same length.
  const unsettle = i => {
    const a = letters[i], b = letters[(i + 1 + Math.floor(Math.random() * (letters.length - 1))) % letters.length];
    const d = 14 + Math.random() * 28;
    a.style.fontVariationSettings = `"wdth" ${Math.round(98 + d)}, "wght" ${Math.round(500 + Math.random() * 400)}`;
    b.style.fontVariationSettings = `"wdth" ${Math.round(98 - d)}, "wght" ${Math.round(200 + Math.random() * 400)}`;
  };
  letters.forEach((_, i) => { if (i % 2 === 0) unsettle(i); });
  setInterval(() => {
    if (moving && scrollY < innerHeight && !document.hidden) unsettle(Math.floor(Math.random() * letters.length));
  }, 700);

  /* ---------- Sections drive the particle field and the page colours ---------- */
  const stops = $$('[data-form]').map(el => ({ el, form: el.dataset.form, side: el.dataset.side === 'left' ? -1 : 1, top: 0 }));
  const quietEls = $$('[data-quiet]');
  const measure = () => stops.forEach(s => { s.top = s.el.getBoundingClientRect().top + scrollY; });

  // Position along the stops: 2.4 means 40% of the way from stop 2 to stop 3.
  const target = () => {
    let g = 0;
    for (let i = 1; i < stops.length; i++) {
      const t = (scrollY + innerHeight * 0.85 - stops[i].top) / (innerHeight * 0.6);
      if (t <= 0) break;
      g = i - 1 + Math.min(1, t);
    }
    return g;
  };

  const looks = window.ParticleField ? window.ParticleField.LOOK : null;
  let shown = -1;
  const paintPage = g => {
    const i = Math.round(g);
    if (i === shown || !looks) return;
    shown = i;
    const look = looks[stops[i].form];
    body.dataset.tone = look.light ? 'light' : 'dark';
    body.style.setProperty('--accent', look.light ? '#2233d0' : look.c[1]);
    $('meta[name="theme-color"]').content = look.light ? '#e8ebf4' : '#120b15';
  };

  let field = null;
  const canvas = $('#field');
  try {
    field = new window.ParticleField(canvas);
    field.loadPortrait('assets/portrait-map.png');
    body.classList.add('has-field');
  } catch (e) {
    canvas.remove(); // The static portrait in the markup stays visible instead.
  }

  measure();
  let g = target(), last = performance.now(), slow = 0, frames = 0;
  paintPage(g);

  const setQuiet = () => {
    const q = field.quiet.fill(0);
    let k = 0;
    for (const el of quietEls) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      const w = innerWidth, h = innerHeight;
      q.set([(r.left + r.right) / w - 1, 1 - (r.top + r.bottom) / h, r.width / w, r.height / h], k);
      if ((k += 4) === 12) break;
    }
  };

  /* Pointing at a project in the index gathers the dust into that project's form. */
  const hub = stops.findIndex(s => s.el.id === 'work');
  let preview = null;
  Object.assign(stops[hub], { side: 1.3, fit: 0.68 }); // sits beside the list
  const show = form => {
    if (preview) { if (preview.to.form === form) return; settle(); }
    if (stops[hub].form === form) return;
    preview = { from: { ...stops[hub] }, to: { ...stops[hub], form }, t: 0 };
  };
  const settle = () => {
    if (preview) stops[hub].form = (preview.t > 0.5 ? preview.to : preview.from).form;
    preview = null;
    shown = -1;
  };
  if (field && matchMedia('(min-width: 820px)').matches) {
    $$('.toc a').forEach(a => {
      const form = $(a.hash).dataset.form;
      a.addEventListener('pointerenter', () => show(form));
      a.addEventListener('focus', () => show(form));
    });
  }

  const frame = now => {
    const ms = now - last;
    last = now;
    const goal = target();
    const gap = goal - g;
    if (Math.abs(gap) > 0.0005) {
      g = moving ? g + gap * (1 - Math.exp(-ms / 130)) : Math.round(goal);
      field.dirty = true;
    }
    paintPage(g);
    if (moving || field.dirty || preview || scrollY !== frame.y) {
      frame.y = scrollY;
      setQuiet();
      const i = Math.min(Math.floor(g), stops.length - 2);
      const dt = moving ? Math.min(ms, 50) / 1000 : 0;
      if (preview && Math.abs(g - hub) > 0.02) settle();
      if (preview) {
        preview.t = moving ? Math.min(1, preview.t + ms / 850) : 1;
        field.render(preview.from, preview.to, preview.t, dt, 0.7);
        if (preview.t === 1) settle();
      } else field.render(stops[i], stops[i + 1], g - i, dt, moving ? 1 : 0);
    }
    // Drop detail once if this device can't keep up.
    if (moving && ms < 200 && ++frames <= 90) {
      slow += ms;
      if (frames === 90 && slow / 90 > 24) { field.draw = Math.round(field.n * 0.45); field.maxDpr = 1; field.resize(); }
    }
    requestAnimationFrame(frame);
  };

  if (field) {
    canvas.addEventListener('webglcontextlost', () => { canvas.hidden = true; body.classList.remove('has-field'); });
    requestAnimationFrame(frame);
    if (matchMedia('(hover: hover)').matches) {
      addEventListener('pointermove', e => { if (moving) field.pointer(e.clientX, e.clientY, true); }, { passive: true });
      document.documentElement.addEventListener('pointerleave', () => field.pointer(0, 0, false));
    }
  } else {
    addEventListener('scroll', () => paintPage(target()), { passive: true });
  }
  const remeasure = () => { measure(); if (field) field.resize(); };
  addEventListener('resize', remeasure);
  addEventListener('load', remeasure);
  if (document.fonts) document.fonts.ready.then(measure);
  new ResizeObserver(measure).observe($('main'));

  /* ---------- Pause motion ---------- */
  const motion = $('#motion');
  const showMotion = () => {
    motion.textContent = moving ? 'Pause motion' : 'Play motion';
    body.classList.toggle('still', !moving);
    if (!moving && field) field.pointer(0, 0, false);
  };
  motion.addEventListener('click', () => { moving = !moving; showMotion(); });
  reduced.addEventListener('change', () => { moving = !reduced.matches; showMotion(); });
  showMotion();

  /* ---------- Mobile menu ---------- */
  const menuBtn = $('#menuToggle'), nav = $('#nav');
  const setMenu = open => {
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open);
    menuBtn.textContent = open ? 'Close' : 'Menu';
  };
  menuBtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });

  /* ---------- Contact form ---------- */
  $('#contactForm').addEventListener('submit', () => { $('#formStatus').textContent = 'Sending your message…'; });
  $('#year').textContent = new Date().getFullYear();

  /* ---------- Assistant ---------- */
  const launch = $('#ask'), panel = $('#askPanel'), log = $('#askLog'), input = $('#askInput'), send = $('#askSend');
  const history = [];
  const setAsk = open => {
    panel.hidden = !open;
    launch.setAttribute('aria-expanded', open);
    (open ? input : launch).focus();
  };
  launch.addEventListener('click', () => setAsk(panel.hidden));
  $('#askClose').addEventListener('click', () => setAsk(false));
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!panel.hidden) setAsk(false);
    else if (nav.classList.contains('open')) { setMenu(false); menuBtn.focus(); }
  });

  const say = (text, who) => {
    const p = document.createElement('p');
    p.className = who;
    if (who === 'bot') {
      // Replies can contain light Markdown: show **bold** as bold and "- " as bullets.
      text.replace(/^#+ +/gm, '').replace(/^[-*] +/gm, '• ').split(/\*\*(.+?)\*\*/).forEach((part, i) => {
        if (i % 2) p.append(Object.assign(document.createElement('strong'), { textContent: part }));
        else p.append(part);
      });
    } else p.textContent = text;
    log.append(p);
    log.scrollTop = log.scrollHeight;
    return p;
  };
  const ask = async text => {
    text = text.trim();
    if (!text || send.disabled) return;
    $('#askIdeas').hidden = true;
    say(text, 'me');
    history.push({ role: 'user', content: text });
    input.value = '';
    send.disabled = true;
    const wait = say('Thinking…', 'bot wait');
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history })
      });
      const data = await res.json();
      if (!res.ok || !data.reply) throw new Error(data.error || res.status);
      history.push({ role: 'assistant', content: data.reply });
      wait.remove();
      say(data.reply, 'bot');
    } catch (e) {
      history.pop(); // keep roles alternating so the next try is valid
      wait.remove();
      say('I couldn’t reach the assistant. Try again in a moment, or email Aravind at Duraisamy.ar@northeastern.edu.', 'bot');
    } finally {
      send.disabled = false;
      input.focus();
    }
  };
  $('#askForm').addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  $$('#askIdeas button').forEach(b => b.addEventListener('click', () => ask(b.textContent)));
})();
