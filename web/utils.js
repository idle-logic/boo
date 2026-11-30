let mobileViewport = null;
let portraitViewport = null;

export function isMobile() {
  return typeof window !== 'undefined' ? window.innerWidth < 900 : false;
}

export function isPortrait() {
  return typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false;
}

// Orientation detection with debouncing (16ms = ~60fps)
let orientationTimeout = null;

export function updateOrientation() {
  const portrait = isPortrait();
  
  // Update body class for CSS orientation targeting
  if (typeof document !== 'undefined' && typeof document.body !== 'undefined') {
    if (portrait) {
      document.body.classList.add('h-portrait');
      document.body.classList.remove('h-landscape');
    } else {
      document.body.classList.add('h-landscape');
      document.body.classList.remove('h-portrait');
    }
  }
  
  portraitViewport = portrait;
  return portrait;
}

// Boo's physics box is 64x64; his speech bubble sits roughly BUBBLE_ROOM tall above his head.
export const BOO_BOX = 64
export const BUBBLE_ROOM = 44

/**
 * Where Boo parks above a waiting popup on a phone, and how much he shrinks to stay clear.
 *
 * On a phone the popup fills the width and sits at the bottom, so there is nowhere beside it.
 * Boo lives in the clear band above the popup (or above the chat, if that is open and higher).
 * When that band is too short for his whole 64px box plus the room his bubble needs, he shrinks
 * until he fits, down to a floor of 0.5 so he stays tappable.
 *
 * Pure: all inputs are plain numbers, so the math is testable without a DOM.
 * popupTop/popupLeft/popupWidth are the popup's rect. chatTop is the top of an open chat, or null.
 * viewportWidth is innerWidth. gap is the clearance kept between Boo's box and the popup.
 *
 * Returns { size, x, y }: the drawn scale (0.5 to 1) and the top-left of Boo's physics box.
 */
export function perchAbovePopup({ popupTop, popupLeft, popupWidth, chatTop = null, viewportWidth, gap = 8, minSize = 0.5 }) {
  // The lowest thing Boo must stay above: the popup, or the chat if it sits higher.
  const roof = chatTop == null ? popupTop : Math.min(popupTop, chatTop)
  // Room from the top of the viewport down to the roof, minus the room his bubble needs.
  const room = roof - gap - BUBBLE_ROOM
  const size = Math.max(minSize, Math.min(1, room / BOO_BOX))
  // Boo draws scaled up from the bottom of his box, so the box bottom (y + 64) lands just above
  // the roof. Never let the box top go off the top of the screen.
  const y = Math.max(gap, roof - gap - BOO_BOX)
  // Centre his box on the popup, but keep the whole box on screen.
  const x = Math.max(8, Math.min(viewportWidth - BOO_BOX - 8, popupLeft + popupWidth / 2 - BOO_BOX / 2))
  return { size, x, y }
}

export function initOrientationDetection() {
  if (typeof window === 'undefined') return;
  
  // Initial update
  updateOrientation();
  
  // Debounced resize handler
  const handleResize = () => {
    if (orientationTimeout) {
      clearTimeout(orientationTimeout);
    }
    orientationTimeout = setTimeout(updateOrientation, 16);
  };
  
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);
}
