/* ───────────────────────── motion ───────────────────────── */

const LAYOUT_PROP =
  /^(width|height|min-|max-|top|left|right|bottom|inset|margin|padding|flex|grid-template|border-width|font-size|line-height|gap)/;
const NON_PROPS = new Set(['offset', 'easing', 'composite', 'computedOffset']);
const IDENTITY =
  /^(none|translate\(0px\)|translate\(0px, 0px\)|translateY\(0px\)|translateX\(0px\)|matrix\(1, 0, 0, 1, 0, 0\))(\s*scale\(1\))?$/;
const ENTER_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
const ENTER_MS = 260;
const ENTER_MAX_SOURCE_MS = 400;

const stats = { held: 0, snapped: 0, retimed: 0 };
const kfCache = new Map();
const kebab = (p) => p.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());

function classify(anim) {
  const hit = kfCache.get(anim.animationName);
  if (hit) return hit;
  const frames = anim.effect.getKeyframes();
  const props = new Set(frames.flatMap((f) => Object.keys(f)).filter((p) => !NON_PROPS.has(p)).map(kebab));
  const last = frames.at(-1) ?? {};
  const compositorOnly = props.size > 0 && [...props].every((p) => p === 'transform' || p === 'opacity');
  const endsAtRest = !('transform' in last) || IDENTITY.test(String(last.transform).trim());
  const result = {
    layout: [...props].some((p) => LAYOUT_PROP.test(p)),
    enter: compositorOnly && props.has('transform') && endsAtRest,
  };
  kfCache.set(anim.animationName, result);
  return result;
}

document.addEventListener(
  'animationstart',
  (e) => {
    onViewerAnimation();
    // Never touch animations inside messages (stickers, media placeholders, reactions):
    // their timing is part of how WA reveals content, and this script only meant to
    // smooth panels, drawers and menus.
    if (e.target.closest?.('#main [role="row"]')) return;
    for (const anim of e.target.getAnimations()) {
      if (!(anim instanceof CSSAnimation) || anim.animationName !== e.animationName) continue;
      const kind = classify(anim);
      if (still()) {
        if ((kind.layout || kind.enter) && anim.effect.getComputedTiming().iterations === 1) anim.finish();
        continue;
      }
      if (kind.layout && settings.holdLayoutAnimations) {
        // only one-shot animations: holding a looping one would freeze it on its first frame
        if (anim.effect.getComputedTiming().iterations !== 1) continue;
        anim.effect.updateTiming({ easing: 'step-end' });
        stats.held++;
      } else if (kind.enter && settings.smoothEnterMotions) {
        const timing = anim.effect.getComputedTiming();
        if (timing.iterations !== 1 || timing.duration > ENTER_MAX_SOURCE_MS) continue;
        let frames = anim.effect.getKeyframes().map(({ computedOffset, ...f }) => ({ ...f, easing: 'linear' }));
        // drop mid keyframes (WA's menus overshoot to scale 1.01 at 50%, which reads as a wobble)
        if (settings.popupPolish && frames.length > 2) frames = [frames[0], frames.at(-1)];
        anim.effect.setKeyframes(frames);
        anim.effect.updateTiming({ easing: ENTER_EASING, duration: ENTER_MS });
        stats.retimed++;
      }
    }
  },
  true,
);
