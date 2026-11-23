// Google AdSense banner on the home screen.
//
// Production builds use the IDs below; VITE_ADSENSE_CLIENT / VITE_ADSENSE_SLOT override them.
// `vite dev` shows a placeholder box instead unless those env vars are set.
//
// ADS_ENABLED switches the banner off entirely: the slot stays hidden and the AdSense script is
// never loaded. It is off while the site's content is reworked for AdSense review (the site was
// rejected for "Google-served ads on screens without publisher-content").

const ADS_ENABLED = false;

const DEFAULT_CLIENT = 'ca-pub-6963505468113267';
const DEFAULT_SLOT = '5745527441';

const CLIENT = import.meta.env.VITE_ADSENSE_CLIENT || (import.meta.env.PROD ? DEFAULT_CLIENT : '');
const SLOT = import.meta.env.VITE_ADSENSE_SLOT || (import.meta.env.PROD ? DEFAULT_SLOT : '');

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
  if (!ADS_ENABLED || !slotEl || slotEl.dataset.filled) return;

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
