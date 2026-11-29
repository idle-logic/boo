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
