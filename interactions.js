const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (value, min = 0, max = 1) => Math.min(Math.max(value, min), max);

/* How far the reader has scrolled through a tall section: 0 at its top, 1 at its end. */
function sectionProgress(section) {
  const box = section.getBoundingClientRect();
  const travel = box.height - window.innerHeight;
  return travel <= 0 ? 1 : clamp(-box.top / travel);
}

const scrollTasks = [];
let scrollQueued = false;
function onScroll() {
  if (scrollQueued) return;
  scrollQueued = true;
  requestAnimationFrame(() => { scrollQueued = false; scrollTasks.forEach(task => task()); });
}
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);

/* ---------- Things appear as they scroll into view ---------- */
const reveals = document.querySelectorAll('.reveal');
if (reduceMotion || !('IntersectionObserver' in window)) {
  reveals.forEach(element => element.classList.add('in'));
} else {
  const revealer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); revealer.unobserve(entry.target); }
    });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
  reveals.forEach(element => revealer.observe(element));
}

/* ---------- Header: hidden on the empty first screen, shown once the reader scrolls ---------- */
const mast = document.querySelector('.mast');
if (mast) {
  const hideAtTop = mast.classList.contains('hidden');
  scrollTasks.push(() => {
    mast.classList.toggle('scrolled', window.scrollY > 8);
    if (hideAtTop) mast.classList.toggle('hidden', window.scrollY < window.innerHeight * 0.55);
  });
}

/* ---------- First screen: a quiet field of drifting data points ---------- */
const field = document.querySelector('.dotfield');
if (field) {
  const intro = field.parentElement;
  const fctx = field.getContext('2d');
  let points = [];
  let fieldW = 0;
  let fieldH = 0;
  let pointer = null;
  let visible = true;
  let looping = false;

  function seedField() {
    const ratio = window.devicePixelRatio || 1;
    fieldW = intro.clientWidth;
    fieldH = intro.clientHeight;
    field.width = Math.round(fieldW * ratio);
    field.height = Math.round(fieldH * ratio);
    fctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const styles = getComputedStyle(document.documentElement);
    const grey = styles.getPropertyValue('--dot').trim() || '#d3dad8';
    const accent = styles.getPropertyValue('--accent').trim() || '#0e9f7e';
    const palette = [grey, grey, grey, grey, grey, accent, accent, '#e7b955', '#a99cff'];
    const count = Math.round(clamp(fieldW * fieldH / 2400, 140, 520));
    points = Array.from({ length: count }, () => ({
      x: Math.random() * fieldW,
      y: Math.random() * fieldH,
      r: Math.random() < 0.12 ? 5 + Math.random() * 4 : 1.6 + Math.random() * 3,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      ox: 0,
      oy: 0,
      color: palette[Math.floor(Math.random() * palette.length)],
      alpha: 0.4 + Math.random() * 0.55
    }));
  }

  function paintField() {
    fctx.clearRect(0, 0, fieldW, fieldH);
    for (const point of points) {
      if (!reduceMotion) {
        point.x = (point.x + point.vx + fieldW) % fieldW;
        point.y = (point.y + point.vy + fieldH) % fieldH;
        let tx = 0;
        let ty = 0;
        if (pointer) {
          const dx = point.x - pointer.x;
          const dy = point.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < 140 && distance > 0) {
            const push = (1 - distance / 140) * 26;
            tx = dx / distance * push;
            ty = dy / distance * push;
          }
        }
        point.ox += (tx - point.ox) * 0.08;
        point.oy += (ty - point.oy) * 0.08;
      }
      fctx.globalAlpha = point.alpha;
      fctx.fillStyle = point.color;
      fctx.beginPath();
      fctx.arc(point.x + point.ox, point.y + point.oy, point.r, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.globalAlpha = 1;
    if (!reduceMotion && visible) requestAnimationFrame(paintField);
    else looping = false;
  }

  function startField() {
    if (!looping) { looping = true; requestAnimationFrame(paintField); }
  }

  intro.addEventListener('pointermove', event => {
    const box = intro.getBoundingClientRect();
    pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
  });
  intro.addEventListener('pointerleave', () => { pointer = null; });
  new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    if (visible) startField();
  }).observe(intro);
  new ResizeObserver(() => { seedField(); startField(); }).observe(intro);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', seedField);
  scrollTasks.push(() => { field.style.opacity = clamp(1 - window.scrollY / (window.innerHeight * 0.9)); });
}

/* ---------- Scroll cue on the first screen ---------- */
const cue = document.querySelector('.scroll-cue');
if (cue) {
  cue.addEventListener('click', event => {
    event.preventDefault();
    const target = document.querySelector('#hello');
    const y = target.offsetTop + (target.offsetHeight - window.innerHeight) * 0.8;
    window.scrollTo({ top: y, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

/* ---------- Hello: stat cards arrive, "messy data" tidies itself ---------- */
const statement = document.querySelector('.statement');
if (statement) {
  const ease = t => 1 - Math.pow(1 - t, 3);
  const seg = (p, from, to) => clamp((p - from) / (to - from));
  const line1 = statement.querySelector('.l1');
  const line2 = statement.querySelector('.l2');
  const highlight = statement.querySelector('.hl');
  const more = statement.querySelector('.statement-more');
  const chips = [...statement.querySelectorAll('.chip')];
  const portrait = statement.querySelector('.portrait-arch');
  const drift = [-18, 22, -14, 26];

  // Split "messy data" into letters that start scattered; screen readers still read the words.
  const messy = statement.querySelector('.messy');
  const text = messy.textContent;
  messy.textContent = '';
  const spoken = document.createElement('span');
  spoken.className = 'vh';
  spoken.textContent = text;
  const shown = document.createElement('span');
  shown.setAttribute('aria-hidden', 'true');
  const letters = [...text].map(char => {
    const span = document.createElement('span');
    span.className = 'ch';
    span.textContent = char === ' ' ? '\u00a0' : char;
    span.scatter = { x: (Math.random() - 0.5) * 70, y: (Math.random() - 0.5) * 60, r: (Math.random() - 0.5) * 70 };
    shown.append(span);
    return span;
  });
  messy.append(spoken, shown);

  const enter = (element, e, distance = 24) => {
    element.style.opacity = e;
    element.style.transform = 'translateY(' + ((1 - e) * distance).toFixed(1) + 'px)';
  };

  scrollTasks.push(() => {
    const p = reduceMotion ? 1 : sectionProgress(statement);
    enter(line1, ease(seg(p, 0, 0.14)));
    enter(line2, ease(seg(p, 0.06, 0.22)));
    const tidy = ease(seg(p, 0.18, 0.58));
    letters.forEach(letter => {
      const { x, y, r } = letter.scatter;
      const k = 1 - tidy;
      letter.style.transform = 'translate(' + (x * k).toFixed(1) + 'px,' + (y * k).toFixed(1) + 'px) rotate(' + (r * k).toFixed(1) + 'deg)';
      letter.style.opacity = 0.45 + 0.55 * tidy;
    });
    highlight.style.setProperty('--hl', (ease(seg(p, 0.56, 0.72)) * 100).toFixed(1) + '%');
    const lift = ease(seg(p, 0, 0.22));
    portrait.style.opacity = lift;
    portrait.style.transform = 'translateY(' + ((1 - lift) * 36).toFixed(1) + 'px) scale(' + (0.94 + 0.06 * lift).toFixed(3) + ')';
    chips.forEach((chip, i) => {
      const e = ease(seg(p, 0.22 + i * 0.1, 0.36 + i * 0.1));
      const float = reduceMotion ? 0 : (p - 0.6) * drift[i];
      chip.style.opacity = e;
      chip.style.transform = 'translateY(' + ((1 - e) * 22 + float).toFixed(1) + 'px) scale(' + (0.88 + 0.12 * e).toFixed(3) + ')';
    });
    more.classList.toggle('in', p > 0.7);
  });
}

/* ---------- Data story: receipts assemble into a monthly chart as you scroll ---------- */
const story = document.querySelector('.story');
const plot = document.querySelector('.plot');
if (story && plot) {
  const canvas = plot.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const inputs = [...plot.querySelectorAll('input[name="sales-month"]')];
  const columns = inputs.map(input => input.closest('.month-col'));
  const values = inputs.map(input => Number(input.dataset.sales));
  const label = document.querySelector('#reading-label');
  const amount = document.querySelector('#reading-amount');
  const totalMillions = values.reduce((sum, value) => sum + value, 0);
  let layout = null;
  let dots = [];
  let selected = -1;

  const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const rgb = hex => {
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const ease = t => 1 - Math.pow(1 - t, 3);

  function measure() {
    const width = plot.clientWidth;
    const perRow = width < 560 ? 5 : 8;
    const gap = width < 560 ? 6 : 14;
    const colWidth = (width - gap * (values.length - 1)) / values.length;
    const cell = colWidth / perRow;
    const rows = Math.ceil(Math.max(...values) / perRow);
    const height = Math.round(rows * cell);
    plot.style.setProperty('--col-gap', gap + 'px');
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.height = height + 'px';
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    layout = { width, height, perRow, gap, colWidth, cell, rows, radius: Math.max(cell * 0.34, 1.1) };
  }

  function buildDots() {
    const { width, height, perRow, gap, colWidth, cell, rows } = layout;
    const old = dots;
    dots = [];
    values.forEach((value, month) => {
      for (let k = 0; k < value; k++) {
        const row = Math.floor(k / perRow);
        const previous = old[dots.length];
        dots.push({
          month,
          x: month * (colWidth + gap) + (k % perRow) * cell + cell / 2,
          y: height - row * cell - cell / 2,
          sx: previous ? previous.sx : Math.random() * width,
          sy: previous ? previous.sy : Math.random() * height,
          start: previous ? previous.start : (month * 0.04 + (row / rows) * 0.22 + Math.random() * 0.14)
        });
      }
    });
  }

  function render() {
    const p = reduceMotion ? 1 : sectionProgress(story);
    const { width, height, radius } = layout;
    const grey = rgb(css('--dot') || '#cfd2d7');
    const ink = rgb(css('--dot-hot') || '#131416');
    const mix = t => 'rgb(' + grey.map((c, i) => Math.round(c + (ink[i] - c) * t)).join(',') + ')';
    ctx.clearRect(0, 0, width, height);
    let landed = 0;
    for (const dot of dots) {
      const t = clamp((p - dot.start) / 0.3);
      const e = ease(t);
      landed += e;
      ctx.globalAlpha = 0.35 + 0.65 * e;
      if (selected >= 0) ctx.fillStyle = dot.month === selected && t === 1 ? mix(1) : mix(0);
      else ctx.fillStyle = mix(t === 1 ? 1 : 0);
      ctx.beginPath();
      ctx.arc(dot.sx + (dot.x - dot.sx) * e, dot.sy + (dot.y - dot.sy) * e, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (selected >= 0) return;
    const counted = Math.round(landed);
    if (counted >= totalMillions - 2) {
      label.textContent = 'Total paid sales, Jan to Sep 2025';
      amount.textContent = 'Rp 1.32 billion';
    } else {
      label.textContent = 'Paid sales counted so far';
      amount.textContent = 'Rp ' + counted.toLocaleString('en-US') + ' million';
    }
  }

  plot.addEventListener('change', event => {
    selected = inputs.indexOf(event.target);
    columns.forEach((column, i) => column.classList.toggle('hot', i === selected));
    const value = values[selected];
    label.textContent = inputs[selected].dataset.label;
    let text = 'Rp ' + value + ' million';
    if (selected > 0) {
      const change = Math.round((value - values[selected - 1]) / values[selected - 1] * 100);
      text += change > 0 ? ', up ' + change + '%' : change < 0 ? ', down ' + Math.abs(change) + '%' : '';
    }
    amount.textContent = text;
    render();
  });

  new ResizeObserver(() => { measure(); buildDots(); render(); }).observe(plot);
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);
  measure();
  buildDots();
  scrollTasks.push(render);
}

/* ---------- Highlight the section in view ---------- */
const navigation = [...document.querySelectorAll('.mast nav a[href^="#"]')];
if (navigation.length) {
  const sections = navigation.map(link => document.querySelector(link.hash));
  scrollTasks.push(() => {
    const offset = mast.offsetHeight + 40;
    const active = sections.find(section => {
      const bounds = section.getBoundingClientRect();
      return bounds.top <= offset && bounds.bottom > offset;
    });
    navigation.forEach(link => {
      if (active && link.hash === '#' + active.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  });
}

onScroll();

/* ---------- Screenshot lightbox ---------- */
const imageLinks = document.querySelectorAll('.image-link');
if (imageLinks.length && 'HTMLDialogElement' in window) {
  const dialog = document.createElement('dialog');
  dialog.className = 'lightbox';
  dialog.innerHTML = '<button type="button">Close</button><img alt=""><p></p>';
  document.body.append(dialog);
  const image = dialog.querySelector('img');
  const caption = dialog.querySelector('p');
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  imageLinks.forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    const source = link.querySelector('img');
    image.src = link.href;
    image.alt = source.alt;
    caption.textContent = link.closest('figure')?.querySelector('figcaption')?.textContent || '';
    dialog.showModal();
  }));
}
