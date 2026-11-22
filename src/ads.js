// Google AdSense banner on the home screen.
//
// Configure with Vite env vars (e.g. in Vercel → Project → Environment Variables):
//   VITE_ADSENSE_CLIENT = ca-pub-XXXXXXXXXXXXXXXX   (publisher ID)
//   VITE_ADSENSE_SLOT   = 1234567890                (display ad unit ID)
// Without them the banner stays hidden (in `vite dev` a placeholder box shows instead).

const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT;
const SLOT = import.meta.env.VITE_ADSENSE_SLOT;

let scriptLoaded = false;

function loadScript() {
  if (scriptLoaded) return;
  scriptLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  s.crossOrigin = 'anonymous';
  document.head.appendChild(s);
}

/**
 * Fill the given slot element with an ad. Call it once the slot is visible:
 * AdSense needs a laid-out width, so a slot inside a `display: none` screen can't be filled.
 */
export function showAd(slotEl) {
  if (!slotEl || slotEl.dataset.filled) return;

  if (!CLIENT || !SLOT) {
    if (import.meta.env.DEV) {
      slotEl.dataset.filled = 'placeholder';
      slotEl.classList.add('ad-placeholder');
      slotEl.hidden = false;
    }
    return;
  }

  slotEl.dataset.filled = 'ad';
  slotEl.hidden = false;

  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.dataset.adClient = CLIENT;
  ins.dataset.adSlot = SLOT;
  // Size comes from CSS (.ad-slot .adsbygoogle) so mobile and desktop each get a fixed box.
  slotEl.appendChild(ins);

  loadScript();
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch (err) {
    console.warn('AdSense push failed', err);
  }
}
