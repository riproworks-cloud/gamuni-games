// Ad integration point. Intentionally does nothing yet.
//
// Plan (see docs/CONCEPT.md section 5):
//  - Display ads: fill elements with [data-ad-slot] (portal top/bottom, result sheet).
//    Never place ads over the play area.
//  - Rewarded / interstitial ads for HTML5 games: listen to the 'gamuni:result' event
//    and call the ad SDK there, rate-limited.
//
// Keep ENABLED false until the site has been approved by an ad network.

const ENABLED = false;

export function initAds() {
  if (!ENABLED) return;
  // document.querySelectorAll('[data-ad-slot]').forEach((el) => { /* insert ad tag */ });
  // window.addEventListener('gamuni:result', () => { /* maybe show interstitial */ });
}

initAds();
