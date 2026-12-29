/* ───────────────────────── media viewer ───────────────────────── */

let viewer = null;          // the tagged modal, while open
let idleTimer = 0;

function tagViewer() {
  const modal = document.querySelector('[data-testid="media-viewer-modal"]');
  if (!modal) return null;
  modal.setAttribute('data-wr-viewer', '');
  // header icon bar: tag the buttons to trim by icon name (language independent)
  const bar = modal.firstElementChild?.lastElementChild?.firstElementChild;
  for (const item of bar?.children ?? []) {
    const name = item.querySelector('svg title')?.textContent;
    item.toggleAttribute('data-wr-trim', VIEWER_TRIM.has(name));
  }
  // the thumbnail strip is a sibling subtree of the modal; tag its outermost box
  let anc = modal.parentElement;
  for (let i = 0; i < 5 && anc && !anc.querySelector('[role="list"]'); i++) anc = anc.parentElement;
  const strip = anc?.querySelector('[role="list"]');
  let box = strip;
  while (box?.parentElement && !box.parentElement.contains(modal)) box = box.parentElement;
  box?.setAttribute('data-wr-strip-bar', '');
  return modal;
}

// Called for every animationstart: cheap lookup, tags the viewer while it is open.
function onViewerAnimation() {
  const modal = tagViewer();
  if (!modal) {
    if (viewer) closeViewer();
  } else if (!viewer) {
    openViewer(modal);
  }
  return false;
}

// WA swaps photos by mounting a new media-zoomable (~40ms after the key press) with no
// transition at all. After a navigation intent, wait for that new node and animate it.
function animateNextMedia(dir) {
  if (!settings.viewerSmoothNav) return;
  const before = document.querySelector('[data-testid="media-zoomable"]');
  const t0 = performance.now();
  const tick = () => {
    const now = document.querySelector('[data-testid="media-zoomable"]');
    if (now && now !== before) {
      animate(
        now,
        [
          { opacity: 0, transform: `translateX(${dir * 32}px) scale(.985)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 260, easing: ENTER_EASING },
      );
    } else if (performance.now() - t0 < 700) {
      requestAnimationFrame(tick);
    }
  };
  requestAnimationFrame(tick);
}

function wake() {
  document.documentElement.removeAttribute('data-wr-idle');
  clearTimeout(idleTimer);
  if (viewer && settings.viewerImmersive) {
    idleTimer = setTimeout(() => viewer && document.documentElement.setAttribute('data-wr-idle', ''), 1800);
  }
}

function openViewer(modal) {
  viewer = modal;
  document.addEventListener('pointermove', wake, { passive: true });
  wake();
  // the thumbnail strip mounts after the modal's own animation; tag it once it exists
  for (const ms of [250, 900]) setTimeout(() => viewer && (tagViewer(), centerStrip(false)), ms);
}

function closeViewer() {
  viewer = null;
  clearTimeout(idleTimer);
  document.removeEventListener('pointermove', wake);
  document.documentElement.removeAttribute('data-wr-idle');
}

// direction for the slide: arrow keys and the prev/next buttons (1st and 3rd child of the body)
document.addEventListener(
  'pointerdown',
  (e) => {
    if (!viewer) return;
    if (!viewer.isConnected) return closeViewer();
    const body = viewer.children[1];
    if (body?.children[0]?.contains(e.target)) animateNextMedia(-1);
    else if (body?.children[2]?.contains(e.target)) animateNextMedia(1);
    else if (e.target.closest?.('[data-wr-strip-bar] [role="listitem"]')) animateNextMedia(0);
    else return;
    recenter();
  },
  true,
);

// Keep the current thumbnail in the middle of the strip; the current one is the list
// item with tabindex="0" (WA's roving focus). Runs after WA's own scroll settles.
function centerStrip(smooth = true) {
  if (!viewer || !['centered', 'compact'].includes(settings.viewerStrip)) return;
  const list = document.querySelector('[data-wr-strip-bar] [role="list"]');
  const item = list?.querySelector('[role="listitem"][tabindex="0"]');
  if (!item) return;
  // rects, not offsetLeft: the list is not the items' offsetParent
  const lr = list.getBoundingClientRect();
  const ir = item.getBoundingClientRect();
  const left = list.scrollLeft + (ir.left - lr.left) + ir.width / 2 - list.clientWidth / 2;
  list.scrollTo({ left, behavior: smooth && !still() ? 'smooth' : 'instant' });
}
const recenter = () => setTimeout(() => centerStrip(), 120);

/* video: autoplay, loop short clips, remembered volume and speed, YouTube-style keys */
const inViewer = (el) => !!el?.closest?.('[data-testid="media-viewer-modal"]');
const viewerVideo = () => document.querySelector('[data-testid="media-viewer-modal"] video');
let applyingVideo = false;

document.addEventListener(
  'loadedmetadata',
  (e) => {
    const v = e.target;
    if (v.tagName !== 'VIDEO' || !inViewer(v)) return;
    applyingVideo = true;
    if (settings.videoRemember) {
      if (typeof settings.videoVolume === 'number') v.volume = settings.videoVolume;
      if (settings.videoRate) v.defaultPlaybackRate = v.playbackRate = settings.videoRate;
    }
    v.loop = settings.videoLoopShort && v.duration > 0 && v.duration <= LOOP_MAX_S;
    applyingVideo = false;
    if (settings.videoAutoplay && v.paused) v.play().catch(() => {});
  },
  true,
);

let videoSaveTimer = 0;
const rememberVideo = (e) => {
  const v = e.target;
  if (applyingVideo || v.tagName !== 'VIDEO' || !inViewer(v) || !settings.videoRemember) return;
  settings = { ...settings, videoVolume: v.muted ? settings.videoVolume : v.volume, videoRate: v.playbackRate };
  clearTimeout(videoSaveTimer);
  videoSaveTimer = setTimeout(() => save(settings), 500);
};
document.addEventListener('volumechange', rememberVideo, true);
document.addEventListener('ratechange', rememberVideo, true);

let toastEl = null;
function toast(text) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.id = 'wr-toast';
    toastEl.style.cssText =
      'position:fixed;left:50%;top:50%;z-index:2147483646;transform:translate(-50%,-50%);padding:10px 16px;' +
      'border-radius:12px;background:rgba(0,0,0,.62);color:#fff;font:600 15px/1 "Segoe UI Variable Text",system-ui,sans-serif;' +
      'pointer-events:none;transition:opacity .25s;opacity:0';
  }
  if (toastEl.parentNode !== document.body) document.body.append(toastEl);
  toastEl.textContent = text;
  toastEl.style.opacity = '1';
  clearTimeout(toastEl._t);
  toastEl._t = setTimeout(() => (toastEl.style.opacity = '0'), 700);
}

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
function videoKey(e) {
  if (!settings.videoKeys || e.ctrlKey || e.metaKey || e.altKey) return false;
  const v = viewerVideo();
  if (!v || e.target?.isContentEditable || /INPUT|TEXTAREA/.test(e.target?.tagName ?? '')) return false;
  const k = e.key;
  if (k === 'k' || k === 'K') {
    v.paused ? v.play().catch(() => {}) : v.pause();
    toast(v.paused ? 'Paused' : 'Playing');
  } else if (k === 'j' || k === 'J' || k === 'l' || k === 'L') {
    const step = (e.shiftKey ? 10 : 5) * (k.toLowerCase() === 'j' ? -1 : 1);
    v.currentTime = Math.min(Math.max(0, v.currentTime + step), v.duration || 0);
    toast(`${step > 0 ? '+' : ''}${step}s`);
  } else if (k === 'm' || k === 'M') {
    v.muted = !v.muted;
    toast(v.muted ? 'Muted' : `Volume ${Math.round(v.volume * 100)}%`);
  } else if (k === 'f' || k === 'F') {
    document.fullscreenElement ? document.exitFullscreen() : v.requestFullscreen?.();
  } else if (k === '<' || k === '>' || k === ',' && e.shiftKey || k === '.' && e.shiftKey) {
    const up = k === '>' || k === '.';
    const i = RATES.findIndex((r) => r >= v.playbackRate - 0.001);
    v.defaultPlaybackRate = v.playbackRate = RATES[Math.min(Math.max(0, (i < 0 ? 3 : i) + (up ? 1 : -1)), RATES.length - 1)];
    toast(`${v.playbackRate}×`);
  } else if (/^[0-9]$/.test(k) && v.duration) {
    v.currentTime = (v.duration * Number(k)) / 10;
    toast(`${Number(k) * 10}%`);
  } else if (k === 'ArrowUp' || k === 'ArrowDown') {
    v.volume = Math.min(1, Math.max(0, v.volume + (k === 'ArrowUp' ? 0.05 : -0.05)));
    v.muted = false;
    toast(`Volume ${Math.round(v.volume * 100)}%`);
  } else {
    return false;
  }
  return true;
}

function viewerKey(e) {
  if (!viewer) return false;
  if (!viewer.isConnected) {
    closeViewer();
    return false;
  }
  wake();
  if (videoKey(e)) return true;
  if (e.key === 'ArrowLeft') {
    animateNextMedia(-1);
    recenter();
  } else if (e.key === 'ArrowRight') {
    animateNextMedia(1);
    recenter();
  }
  else if ((e.key === 'Home' || e.key === 'End') && settings.viewerSmoothNav) {
    const items = document.querySelectorAll('[data-wr-strip-bar] [role="listitem"]');
    const item = e.key === 'Home' ? items[0] : items[items.length - 1];
    if (!item) return false;
    animateNextMedia(e.key === 'Home' ? -1 : 1);
    (item.querySelector('[role="button"], button, img') ?? item).click();
    recenter();
    return true;
  }
  return false;
}
