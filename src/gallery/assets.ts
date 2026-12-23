// SPDX-License-Identifier: AGPL-3.0-or-later
export const GALLERY_CSS = `
:root {
  color-scheme: light dark;
  --bg: #f4f5f7; --panel: #fff; --panel-2: #eef1f5; --text: #18202b;
  --muted: #5d6876; --line: #cbd2dc; --accent: #2855c7; --accent-soft: #e7edff;
  --good: #1d704d; --bad: #ae2535; --shadow: 0 10px 28px rgb(28 37 53 / 10%);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #11151b; --panel: #1a2029; --panel-2: #222a35; --text: #edf1f7;
    --muted: #aab4c2; --line: #3b4655; --accent: #91adff; --accent-soft: #25345f;
    --good: #78d9ae; --bad: #ff9aa8; --shadow: 0 12px 32px rgb(0 0 0 / 28%);
  }
}
* { box-sizing: border-box; }
html, body { overflow-x: hidden; }
body {
  margin: 0; background: var(--bg); color: var(--text);
  font: 15px/1.45 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}
button, input, a, summary { min-height: 44px; font: inherit; }
button { color: inherit; }
a { display: inline-flex; align-items: center; color: var(--accent); overflow-wrap: anywhere; }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
.skip {
  position: fixed; z-index: 20; top: 8px; left: 8px; padding: 8px 12px;
  border-radius: 8px; background: var(--panel); transform: translateY(-150%);
}
.skip:focus { transform: none; }
.shell { width: min(1480px, 100%); margin: 0 auto; padding: 20px; }
.topbar {
  padding: 22px; border: 1px solid var(--line); border-radius: 16px;
  background: var(--panel); box-shadow: var(--shadow);
}
.eyebrow {
  margin: 0 0 5px; color: var(--accent); font-size: 12px; font-weight: 750;
  letter-spacing: .08em; text-transform: uppercase;
}
h1 { margin: 0; overflow-wrap: anywhere; font-size: clamp(22px, 4vw, 34px); line-height: 1.1; }
.status, .meta, .actions, .chips, .artifact-row { display: flex; flex-wrap: wrap; gap: 8px; }
.status { margin-top: 12px; }
.badge, .chip {
  display: inline-flex; align-items: center; padding: 5px 10px; border: 1px solid var(--line);
  border-radius: 999px; background: var(--panel-2); color: var(--text); font-size: 13px;
}
.badge { min-height: 32px; }
.badge.durable { color: var(--good); border-color: currentColor; font-weight: 700; }
.runfacts {
  display: grid; grid-template-columns: repeat(4, minmax(110px, 1fr));
  gap: 10px; margin: 18px 0 0;
}
.run-facts-disclosure { margin-top: 10px; }
.run-facts-disclosure summary { min-height: 44px; }
.runfacts > div { min-width: 0; padding: 10px; border-left: 2px solid var(--line); }
.runfacts dd > div + div { margin-top: 8px; }
dt { color: var(--muted); font-size: 12px; }
dd { margin: 2px 0 0; overflow-wrap: anywhere; font-weight: 650; }
.controls {
  position: sticky; z-index: 5; top: 0; display: grid;
  grid-template-columns: minmax(230px, 1fr) auto; gap: 12px; margin: 16px 0;
  padding: 12px; border: 1px solid var(--line); border-radius: 13px;
  background: color-mix(in srgb, var(--panel) 94%, transparent); backdrop-filter: blur(10px);
}
.search {
  width: 100%; border: 1px solid var(--line); border-radius: 9px;
  padding: 0 13px; background: var(--panel); color: var(--text);
}
.chip { min-height: 44px; cursor: pointer; }
.chip:disabled { cursor: default; opacity: .65; }
.chip[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
.keyboard, .muted { color: var(--muted); }
.keyboard { grid-column: 1 / -1; font-size: 12px; }
.keyboard[hidden] { display: none; }
kbd { padding: 1px 5px; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 5px; background: var(--panel-2); }
.spec {
  margin: 18px 0 28px; overflow: clip; border: 1px solid var(--line);
  border-radius: 16px; background: var(--panel);
}
.spec-head {
  display: flex; justify-content: space-between; align-items: center; gap: 16px;
  padding: 16px 18px; border-bottom: 1px solid var(--line);
}
.spec-head h2 { margin: 0; overflow-wrap: anywhere; font-size: 20px; }
.spec-head p { margin: 2px 0 0; color: var(--muted); }
.cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; padding: 16px; }
.card { min-width: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 13px; background: var(--panel); }
.card:last-child:nth-child(odd) { grid-column: 1 / -1; }
.media {
  position: relative; display: grid; place-items: center; min-height: 230px; max-height: 520px;
  overflow: hidden; padding: 18px; background:
    linear-gradient(45deg, var(--panel-2) 25%, transparent 25%) 0 0/18px 18px,
    linear-gradient(-45deg, var(--panel-2) 25%, transparent 25%) 0 0/18px 18px, var(--bg);
}
.placeholder { width: min(100%, 900px); max-height: 480px; border: 1px solid var(--line); background: var(--panel); box-shadow: var(--shadow); }
.media.has-overview-image .placeholder { visibility: hidden; }
.placeholder-copy { padding: 16px; text-align: center; color: var(--muted); }
.overview-image { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; }
.card-body { padding: 14px; }
.card-title { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
.card-title h3 { margin: 0; overflow-wrap: anywhere; font-size: 18px; }
.test-title { margin: 8px 0 0; color: var(--muted); overflow-wrap: anywhere; }
.shot-note {
  margin: 8px 0 0; padding: 4px; color: var(--text); white-space: pre-wrap;
  overflow-wrap: anywhere; max-height: 8rem; overflow: auto;
}
.shot-note.more-below { box-shadow: inset 0 -10px 8px -8px color-mix(in srgb, var(--text) 22%, transparent); }
.shot-note.more-above { box-shadow: inset 0 10px 8px -8px color-mix(in srgb, var(--text) 22%, transparent); }
.shot-note.more-above.more-below {
  box-shadow: inset 0 10px 8px -8px color-mix(in srgb, var(--text) 22%, transparent),
    inset 0 -10px 8px -8px color-mix(in srgb, var(--text) 22%, transparent);
}
.kind { color: var(--muted); white-space: nowrap; font-size: 12px; }
.meta { margin: 10px 0; }
.meta span { padding: 4px 7px; border-radius: 6px; background: var(--panel-2); font-size: 12px; }
.action {
  display: inline-flex; align-items: center; justify-content: center; min-height: 44px;
  padding: 7px 12px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--panel); color: var(--accent); text-decoration: none; font-weight: 650; cursor: pointer;
}
.js-observer .load-action { display: none; }
details { margin-top: 10px; }
summary { min-height: 44px; padding: 10px 0; cursor: pointer; color: var(--accent); font-weight: 650; }
.detailgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin: 4px 0 0; }
.detailgrid div { min-width: 0; padding: 8px; overflow-wrap: anywhere; border-radius: 7px; background: var(--panel-2); }
.artifacts {
  margin: 0 16px 16px; padding: 14px; border: 1px dashed var(--line);
  border-radius: 11px; background: var(--panel-2);
}
.artifacts h3 { margin: 0 0 5px; font-size: 15px; }
.artifacts p { margin: 4px 0 10px; color: var(--muted); }
.artifact-group + .artifact-group { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--line); }
.artifact-preview { padding: 9px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--text); }
.artifact-preview.absent { color: var(--muted); }
.video-layout {
  display: grid; grid-template-columns: minmax(280px, 2fr) minmax(240px, 1fr);
  gap: 16px; align-items: start; margin: 12px 0 0;
}
.video-frame { min-width: 0; overflow: hidden; border: 1px solid var(--line); border-radius: 10px; background: #10141c; box-shadow: var(--shadow); }
video { display: block; width: 100%; min-height: 44px; aspect-ratio: 16 / 9; background: #10141c; }
.artifact-warning, .broken {
  padding: 10px 12px; border-left: 5px solid var(--bad);
  border-radius: 6px; background: var(--panel); color: var(--text);
}
.empty { min-height: 180px; padding: 24px; border: 1px solid var(--line); border-radius: 13px; background: var(--panel); }
.hidden { display: none !important; }
.debug {
  position: fixed; z-index: 30; right: 10px; bottom: 10px; display: none;
  padding: 10px 12px; border: 2px solid var(--accent); border-radius: 8px;
  background: var(--panel); color: var(--text); font-weight: 750;
}
.debug.active { display: block; }
footer { margin: 26px 0 8px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--muted); }
footer .source { margin: 8px 0 0; font-size: .9em; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .shell { padding: 8px; }
  .topbar { padding: 8px; }
  .status { margin-top: 6px; gap: 4px; }
  .badge { padding: 3px 6px; font-size: 12px; }
  .run-facts-disclosure { margin-top: 4px; }
  .runfacts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .controls { grid-template-columns: minmax(0, 1fr) auto; gap: 6px; margin: 6px 0; padding: 8px; }
  .controls label { grid-area: 1 / 1 / auto / -1; }
  .result-count { grid-area: 1 / 1 / auto / -1; justify-self: end; align-self: start; margin: 0; font-size: 12px; white-space: nowrap; }
  .controls .keyboard { display: none; }
  .chips { grid-column: 1 / -1; flex-wrap: nowrap; min-width: 0; max-width: 100%; overflow-x: auto; padding-bottom: 2px; }
  .chip { flex: 0 0 auto; }
  .cards { grid-template-columns: minmax(0, 1fr); padding: 6px; }
  .card:last-child:nth-child(odd) { grid-column: auto; }
  .spec { margin: 8px 0 20px; }
  .spec-head { flex-wrap: wrap; align-items: start; gap: 6px; padding: 6px; }
  .spec-head p { display: none; }
  .media { min-height: 160px; padding: 10px; }
  .detailgrid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .actions .action { flex: 1 1 130px; }
  .artifacts { margin: 0 10px 10px; }
  .video-layout { grid-template-columns: minmax(0, 1fr); }
}
@media (min-width: 761px) {
  .run-facts-ready .run-facts-disclosure[open] { margin-top: 0; }
  .run-facts-ready .run-facts-disclosure[open] > summary { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  * { scroll-behavior: auto !important; }
}
`.trim()

export const GALLERY_SCRIPT = `
(() => {
  const search = document.querySelector('#search');
  const cards = Array.from(document.querySelectorAll('.card[data-search]'));
  const live = [];
  let activeFilter = 'all';
  let reconcile = () => {};

  const notes = document.querySelectorAll('.shot-note');
  const updateNote = (note) => {
    note.classList.toggle('more-above', note.scrollTop > 0);
    note.classList.toggle('more-below', note.scrollTop + note.clientHeight < note.scrollHeight - 1);
  };
  const noteObserver = new ResizeObserver((entries) => {
    entries.forEach((entry) => updateNote(entry.target));
  });
  notes.forEach((note) => {
    updateNote(note);
    note.addEventListener('scroll', () => updateNote(note), { passive: true });
    noteObserver.observe(note);
  });

  const sourceFor = (card) => card.querySelector('[data-original]');
  const unload = (card) => {
    const image = card.querySelector('.overview-image');
    if (image) image.remove();
    card.querySelector('.media')?.classList.remove('has-overview-image');
    const index = live.indexOf(card);
    if (index !== -1) live.splice(index, 1);
  };
  const trim = () => {
    const center = window.innerHeight / 2;
    live.sort((left, right) => {
      const leftBox = left.getBoundingClientRect();
      const rightBox = right.getBoundingClientRect();
      return Math.abs(leftBox.top + leftBox.height / 2 - center) - Math.abs(rightBox.top + rightBox.height / 2 - center);
    });
    while (live.length > 3) unload(live[live.length - 1]);
  };
  const load = (card) => {
    if (!card || card.classList.contains('hidden') || card.querySelector('.overview-image')) return;
    const source = sourceFor(card);
    const media = card.querySelector('.media');
    if (!source || !media) return;
    const image = document.createElement('img');
    image.className = 'overview-image';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = source.dataset.alt;
    image.width = Number(source.dataset.width);
    image.height = Number(source.dataset.height);
    image.src = source.href;
    media.append(image);
    media.classList.add('has-overview-image');
    live.push(card);
    trim();
  };
  const apply = () => {
    let visible = 0;
    const query = search.value.trim().toLowerCase();
    cards.forEach((card) => {
      const textMatch = !query || card.dataset.search.includes(query);
      const filterMatch = activeFilter === 'all' || card.dataset.tags.split(' ').includes(activeFilter);
      const hidden = !(textMatch && filterMatch);
      card.classList.toggle('hidden', hidden);
      if (hidden) unload(card);
      else visible++;
    });
    document.querySelectorAll('.spec').forEach((spec) => {
      if (spec.querySelector('.card')) spec.classList.toggle('hidden', !spec.querySelector('.card:not(.hidden)'));
    });
    document.querySelector('#result-count').textContent = visible + ' of ' + cards.length + ' shots shown';
    const noMatch = document.querySelector('#no-match');
    noMatch.classList.toggle('hidden', cards.length === 0 || visible !== 0);
    noMatch.querySelector('[data-clear-filter]').classList.toggle('hidden', activeFilter === 'all');
    reconcile();
  };

  document.querySelector('[data-clear-search]').addEventListener('click', () => { search.value = ''; apply(); search.focus(); });
  document.querySelector('[data-clear-filter]').addEventListener('click', () => {
    activeFilter = 'all';
    document.querySelectorAll('[data-filter]').forEach((item) => item.setAttribute('aria-pressed', String(item.dataset.filter === 'all')));
    apply();
  });
  search.addEventListener('input', apply);
  search.disabled = false;
  document.querySelectorAll('.placeholder-copy').forEach((copy) => {
    copy.textContent = copy.textContent.replace('Original available to download', 'Preview not loaded yet');
  });
  document.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach((item) => {
        item.setAttribute('aria-pressed', String(item === button));
      });
      apply();
    });
    button.disabled = false;
  });
  document.querySelectorAll('.load-action').forEach((button) => {
    button.addEventListener('click', () => load(button.closest('.card')));
    button.disabled = false;
  });

  if ('IntersectionObserver' in window) {
    document.documentElement.classList.add('js-observer');
    const near = new Set();
    reconcile = () => {
      const center = window.innerHeight / 2;
      const closest = Array.from(near)
        .filter((card) => !card.classList.contains('hidden'))
        .sort((left, right) => {
          const leftBox = left.getBoundingClientRect();
          const rightBox = right.getBoundingClientRect();
          return Math.abs(leftBox.top + leftBox.height / 2 - center) - Math.abs(rightBox.top + rightBox.height / 2 - center);
        })
        .slice(0, 3);
      live.slice().forEach((card) => {
        if (!closest.includes(card)) unload(card);
      });
      closest.forEach(load);
    };
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) near.add(entry.target);
        else near.delete(entry.target);
      });
      reconcile();
    }, { rootMargin: '600px 0px' });
    cards.forEach((card) => observer.observe(card));
    let scheduled = false;
    window.addEventListener('scroll', () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        reconcile();
      });
    }, { passive: true });
  } else {
    load(cards.find((card) => sourceFor(card)));
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement !== search && !document.querySelector('#inspection-dialog').open) {
      event.preventDefault();
      search.focus();
    }
    if (event.key === 'Escape' && !document.querySelector('#inspection-dialog').open) {
      search.value = '';
      activeFilter = 'all';
      document.querySelectorAll('[data-filter]').forEach((item) => {
        item.setAttribute('aria-pressed', String(item.dataset.filter === 'all'));
      });
      apply();
      search.blur();
    }
  });
  search.placeholder += '; press / to focus';
  document.querySelector('.keyboard').hidden = false;

  const debug = document.querySelector('#debug-overlay');
  const updateDebug = () => {
    debug.classList.toggle('active', location.hash === '#debug');
    debug.textContent = 'Live overview images: ' + document.querySelectorAll('.overview-image').length + ' / 3';
  };
  new MutationObserver(updateDebug).observe(document.querySelector('#gallery-content'), { childList: true, subtree: true });
  window.addEventListener('hashchange', updateDebug);
  updateDebug();
})();
`.trim()
