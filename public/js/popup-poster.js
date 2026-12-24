/*
 * Pop-up poster. Loaded only by pages that have one switched on (src/views/popup-poster.ts writes
 * the settings into #popupPosterData). Everything visible is created here, after the page has
 * loaded, so the page itself is not changed, delayed or moved. Its styles are here too, so pages
 * without a pop-up do not carry them.
 */
(function () {
  const dataEl = document.getElementById('popupPosterData');
  if (!dataEl) return;
  let d;
  try {
    d = JSON.parse(dataEl.textContent);
  } catch (e) {
    return;
  }

  // --- When: the dates and "how often" ---
  const PREFIX = 'ket-popup:';
  const KEY = PREFIX + d.version; // a saved change gives a new version, so everyone sees it again
  const root = document.documentElement;

  // The calendar day in India (UTC+5:30, no summer time) as YYYY-MM-DD.
  function indiaDay(ms) {
    return new Date(ms + 330 * 60000).toISOString().slice(0, 10);
  }

  function inDates() {
    const today = indiaDay(Date.now());
    return !(d.start && today < d.start) && !(d.end && today > d.end);
  }

  // Reading the storage itself can throw (private mode, blocked cookies).
  function store() {
    return d.frequency === 'once_per_day' ? window.localStorage : window.sessionStorage;
  }

  function alreadyShown() {
    if (d.frequency === 'every_visit') return false;
    try {
      const at = Number(store().getItem(KEY));
      return d.frequency === 'once_per_day' ? at > 0 && indiaDay(at) === indiaDay(Date.now()) : at > 0;
    } catch (e) {
      return false;
    }
  }

  function markShown() {
    if (d.frequency === 'every_visit') return;
    try {
      const s = store();
      // Earlier posters' marks are no longer needed.
      Object.keys(s).forEach(function (k) {
        if (k.indexOf(PREFIX) === 0) s.removeItem(k);
      });
      s.setItem(KEY, String(Date.now()));
    } catch (e) {
      /* not remembered */
    }
  }

  if (!inDates() || alreadyShown()) return;

  // --- Look ---
  // --w: the poster's width. As large as fits, never above its own size. The close button sits half
  // outside the corner, at least 8px inside the screen; on phones, where the poster reaches almost
  // to the edge, it sits above the corner instead so that it covers nothing.
  const CSS =
    '#ketPopup{--vh:1vh;position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);opacity:0;transition:opacity .2s ease-out;outline:none}' +
    '@supports (height:1svh){#ketPopup{--vh:1svh}}' +
    '#ketPopup.is-on{opacity:1}' +
    '#ketPopup .ket-popup-frame{--w:min(92vw,900px,var(--natural),calc(85*var(--vh)*var(--ratio)));--h:calc(var(--w)/var(--ratio));--top:-22px;position:relative;flex:none;width:var(--w)}' +
    '#ketPopup .ket-popup-poster{display:block;line-height:0}' +
    '#ketPopup a.ket-popup-poster{cursor:pointer}' +
    '#ketPopup img{display:block;width:100%;height:auto;max-width:none;object-fit:contain;border-radius:0}' +
    '#ketPopup .ket-popup-close{position:absolute;top:max(var(--top),calc(8px - (100*var(--vh) - var(--h))/2));right:max(-22px,calc(8px - (100vw - var(--w))/2));width:44px;height:44px;margin:0;padding:0;border:0;border-radius:50%;background:#fff;color:#171717;box-shadow:0 2px 10px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    '@media (max-width:639.98px){#ketPopup .ket-popup-frame{--top:-44px}}' +
    '#ketPopup .ket-popup-close:focus-visible,#ketPopup a.ket-popup-poster:focus-visible{outline:3px solid #c58a16;outline-offset:2px}' +
    '@media (prefers-reduced-motion:reduce){#ketPopup{transition:none}}';

  const poster = d.mobile && window.matchMedia('(max-width: 639.98px)').matches ? d.mobile : d.image;
  const img = new Image();
  img.alt = d.alt;
  img.decoding = 'async';

  // Loads the poster before anything is shown. A resized copy that fails is retried as the uploaded
  // file; if that fails too, there is no pop-up.
  function loadPoster(done) {
    img.onload = function () {
      img.onload = img.onerror = null;
      // With a srcset, naturalWidth follows `sizes`: use the stored size when it is known.
      const w = poster.width || img.naturalWidth;
      const h = poster.height || img.naturalHeight;
      if (w && h) done(w, h);
    };
    img.onerror = function () {
      if (!img.srcset) return;
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.src = poster.src;
    };
    if (poster.srcset) {
      img.sizes = 'min(92vw, 900px, ' + poster.width + 'px, ' + ((85 * poster.width) / poster.height).toFixed(2) + 'vh)';
      img.srcset = poster.srcset;
    }
    img.src = poster.src;
  }

  // --- Open and close ---
  // Not on top of the menu, the enquiry popup or the photo viewer, and not while someone is typing.
  function pageBusy() {
    const el = document.activeElement;
    return (
      root.classList.contains('ket-menu-open') ||
      root.classList.contains('gl-locked') ||
      Boolean(document.querySelector('#enquiryModalBackdrop.active')) ||
      Boolean(el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
    );
  }

  function openWhenFree(w, h) {
    if (pageBusy()) {
      window.setTimeout(openWhenFree, 500, w, h);
      return;
    }
    // Shown meanwhile in another tab.
    if (!alreadyShown()) open(w, h);
  }

  function open(w, h) {
    markShown();

    const style = document.createElement('style');
    style.textContent = CSS;

    const dialog = document.createElement('div');
    dialog.id = 'ketPopup';
    dialog.tabIndex = -1;
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', d.alt);

    const frame = document.createElement('div');
    frame.className = 'ket-popup-frame';
    frame.style.setProperty('--natural', w + 'px');
    frame.style.setProperty('--ratio', String(w / h));

    img.width = w;
    img.height = h;
    const box = document.createElement(d.link ? 'a' : 'div');
    box.className = 'ket-popup-poster';
    box.appendChild(img);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ket-popup-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

    frame.append(box, closeBtn);
    dialog.append(style, frame);

    const before = document.activeElement;
    const bodyOverflow = document.body.style.overflow;
    const gutter = root.style.scrollbarGutter;
    let closed = false;

    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey, true);
      dialog.remove();
      document.body.style.overflow = bodyOverflow;
      root.style.scrollbarGutter = gutter;
      if (before && document.contains(before) && typeof before.focus === 'function') before.focus({ preventScroll: true });
    }

    // The keyboard stays in the dialog: Escape closes, Tab goes round the close button and the poster link.
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        close();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const stops = d.link ? [closeBtn, box] : [closeBtn];
        const at = stops.indexOf(document.activeElement);
        stops[at < 0 ? (e.shiftKey ? stops.length - 1 : 0) : (at + (e.shiftKey ? stops.length - 1 : 1)) % stops.length].focus();
      }
    }

    if (d.link) {
      box.href = d.link;
      if (box.host !== window.location.host) {
        box.target = '_blank';
        box.rel = 'noopener noreferrer';
      }
      box.addEventListener('click', function () {
        window.setTimeout(close, 0); // after the browser has followed the link
      });
    }
    closeBtn.addEventListener('click', close);
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) close();
    });
    // iOS Safari scrolls the page behind in spite of overflow: hidden. Zooming the poster still works.
    dialog.addEventListener(
      'touchmove',
      function (e) {
        const zoomed = window.visualViewport && window.visualViewport.scale > 1.01;
        if (e.touches.length === 1 && !zoomed && e.cancelable) e.preventDefault();
      },
      { passive: false }
    );
    document.addEventListener('keydown', onKey, true);

    // The page stops scrolling; the scrollbar's space is kept, so nothing moves sideways.
    if (window.innerWidth > root.clientWidth) root.style.scrollbarGutter = 'stable';
    document.body.style.overflow = 'hidden';
    document.body.appendChild(dialog);
    dialog.focus({ preventScroll: true });
    // Two frames later, so the browser has drawn it once transparent and the fade starts from there.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        dialog.classList.add('is-on');
      });
    });
  }

  // --- Start: once the page has loaded ---
  function start() {
    const showAt = Date.now() + d.delay * 1000;
    const idle = window.requestIdleCallback || function (fn) { window.setTimeout(fn, 200); };
    idle(
      function () {
        loadPoster(function (w, h) {
          window.setTimeout(openWhenFree, Math.max(0, showAt - Date.now()), w, h);
        });
      },
      { timeout: 2000 }
    );
  }
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
})();
