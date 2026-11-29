# Design Document: Mobile Responsiveness for Phone-Support

## Introduction

This document outlines the technical design for making the Boo demo fully responsive for mobile devices, specifically targeting a 390×844 viewport. The goal is to ensure the entire user experience works seamlessly on phones without horizontal scrolling and with touch-friendly interactions.

## Overview

The Boo demo currently works on desktop and tablet viewports but needs adjustments for mobile devices. The primary constraints are:
- 390px width is very tight for complex UI
- Touch targets must be large enough for thumb interaction
- Popups must fit within the viewport with buttons reachable
- No horizontal scrolling at any point

## Architecture

### Responsive Design Strategy

The design follows a mobile-first approach with progressive enhancement for larger screens:

1. **Base styles**: Mobile-optimized defaults for 390px viewport
2. **Media queries**: Add enhancements for larger screens (900px+)
3. **Container queries**: Fine-tune components based on available space

### Key Components

```
┌─────────────────────────────────────────────┐
│  Browser Container (100% width, 390px)     │
├─────────────────────────────────────────────┤
│  Chrome (URL bar, tabs, etc.)               │
├─────────────────────────────────────────────┤
│  Viewport (flex, responsive layout)         │
│  ├─ Slotly App (absolute positioned)        │
│  ├─ Idle App (absolute positioned)          │
│  └─ Haunt Panel (floating popup overlay)    │
└─────────────────────────────────────────────┘
```

### Mobile-First Layout

```
[Desktop: 1200px+]          [Tablet: 768px-900px]        [Mobile: 390px]
┌────────────┬────────────┐  ┌────────────────────────┐  ┌───────────────┐
│ Slotly     │ Idle         │  │ Slotly                 │  │ Slotly        │
│            │                │  │                        │  │               │
│            │                │  │                        │  │               │
├────────────┴────────────┤  ├────────────────────────┤  │               │
│ Boo Panel               │  │ Boo Panel              │  │ Idle          │
│ (372px fixed)           │  │ (full width)           │  │               │
└─────────────────────────┘  └────────────────────────┘  │               │
                                                          └───────────────┘
```

## Components and Interfaces

### Popup System

**Current Behavior**: Popups appear in fixed positions (left/center/right) based on context.

**Mobile Changes**:
- Popups always fill available width (min 320px)
- Always centered horizontally
- Max height 60% of viewport to ensure buttons are reachable
- Content scrolls within popup if needed
- Next button always at bottom-right corner

**Structure**:
```html
<div class="pop" data-pos="center">
  <section>
    <header class="h-eyebrow">...</header>
    <h2>...</h2>
    <main class="popup-content">...</main>
    <footer class="popup-footer">
      <button class="h-btn primary" data-next>Next</button>
    </footer>
  </section>
</div>
```

### Boo the Ghost

**Current Behavior**: Boo roams freely, perches near popups.

**Mobile Changes**:
- Roaming area reduced to top 70% of viewport
- perch() logic adjusted for portrait orientation
- Touch target minimum 48×48px
- Never obscures popup content

**Positioning Logic**:
```javascript
// Desktop: perch beside popup
const perch = (text) => {
  const r = rect($('pop'))
  const x = r.left - 110  // Left of popup
  pet.handle({ type: 'guide', x, y: r.bottom - 70 })
}

// Mobile: perch above popup (portrait)
const perchMobile = (text) => {
  const r = rect($('pop'))
  const x = r.left + r.width / 2
  pet.handle({ type: 'guide', x, y: r.top - 80 })  // Above popup
}
```

### Chat Panel

**Current Behavior**: Opens beside Boo, can block content.

**Mobile Changes**:
- Always opens below Boo (bottom-left corner)
- Width 80% of viewport, min 280px
- Max height 40% of viewport
- Auto-adjusts position when keyboard appears

## Data Models

### Viewport Information

```typescript
interface ViewportInfo {
  width: number
  height: number
  isMobile: boolean  // width < 900px
  isPortrait: boolean  // height > width
  safeArea: {
    top: number
    bottom: number
    left: number
    right: number
  }
}

// Mobile-specific safe area (account for touch zones)
const MOBILE_SAFE_AREA = {
  top: 64,    // Space for Boo
  bottom: 96, // Space for footer
  left: 16,
  right: 16
}
```

### Touch Target Sizes

```typescript
const TOUCH_TARGETS = {
  minimum: 44,      // Apple HIG minimum
  comfortable: 48,  // Comfortable for thumb
  large: 56,        // Large buttons (start, next)
  extraLarge: 64    // Hero buttons
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: No Horizontal Scrolling

*For any* viewport width from 320px to 480px, the total page width including all elements shall not exceed the viewport width, and horizontal scrolling shall be disabled.

**Validates: Requirements 1.1, 1.2**

**Test Strategy**: Generate viewports from 320-480px width, verify `document.documentElement.scrollWidth <= viewport.width`

**Implemented**: `tests/e2e/run.mjs`, scenario `phone-prop-1`, tagged `[phone-support 1.1] [phone-support 1.2]`. fast-check generates viewports 320-1024px wide in both orientations and drives the real page in Edge through playwright-core. It both reads `documentElement.scrollWidth <= innerWidth` and probes `scrollLeft` to prove the page cannot actually be scrolled sideways.

**What it found**: a real bug. The counterexample `322x323` scrolled sideways 8px (`scrollWidth 330 > innerWidth 322`). At `max-width: 390px`, `.browser` was `width: 100%` plus `margin: 0 8px`, so with `box-sizing: border-box` the box was the full viewport width *plus* 16px of margin, overflowing by 16px. The fixed-390 test missed it because 390 is the exact breakpoint and its old assertion encoded the bug (it asserted a 390px-wide container with 8px margins inside a 390px viewport, which must overflow). **Fix**: `.browser { width: calc(100% - 16px) }` at that breakpoint, so the container fills the width minus its two 8px margins. Screenshot: `tests/e2e/shots/prop1-horizontal-scroll-BUG.png`.

### Property 2: All Buttons Reachable

*For any* popup with actions, the bottom-right quadrant of the viewport shall contain all primary action buttons, and they shall be at least 44px from the viewport edge.

**Validates: Requirements 3.2, 5.1, 5.2, 6.1, 6.2**

**Test Strategy**: Verify all `.h-btn` elements have `y >= viewport.height - 96 - button.height` and `x <= viewport.width - 44`

**Implemented**: `tests/e2e/run.mjs`, scenario `phone-prop-2`, tagged `[phone-support 3.2] [phone-support 5.1] [phone-support 5.2]`. It checks every on-screen start-card action (Play, the drop zone, the sample buttons) across random viewports: each is a 44px+ touch target below the 900px mobile breakpoint (the spec's `isMobile` cutoff) and fully inside the viewport at every width. It does not tag 6.1/6.2 (the séance input and habit button), which only exist at the end of the full demo and are proved in `phone-seance`, not here.

**What it found**: a real bug. The Excel sample button rendered 34px tall (below the 44px touch target) at counterexamples like `523x718` and `914x1019`, and intermittently 40-43px at `448x1018`. `min-height: 48px` for sample buttons was scoped to `max-width: 390px` only, so across the rest of the mobile range (391-900px) the button that wrapped onto its own flex line was left short, its height decided by the parent flex line's cross-axis sizing rather than its own minimum. **Fix**: at the mobile breakpoint, `.h-samples button` gets `min-height: 44px` and becomes its own `display: flex` box (`align-items/justify-content: center`), so each button owns its 44px touch height regardless of how it wraps. The property runner also now waits for `document.fonts.ready` and for the layout to stop changing before measuring, so it fails on a real geometry bug, not a transient load frame. Screenshot: `tests/e2e/shots/prop2-touch-target-BUG.png`.

### Property 3: Popups Fit Within Viewport

*For any* popup that appears, its dimensions shall not exceed the viewport minus safe areas, and it shall be fully visible without scrolling the page.

**Validates: Requirements 3.1, 3.3**

**Test Strategy**: Verify `popup.getBoundingClientRect()` is within viewport bounds

**Implemented**: `tests/e2e/run.mjs`, scenario `phone-prop-3`, tagged `[phone-support 3.1] [phone-support 3.3]`. Across random viewports it checks the visible popup sits fully inside the viewport bounds, and when its content is taller than the card it scrolls inside the card (`overflow-y: auto|scroll`) rather than pushing the page.

**What it found**: a real bug. At the counterexample `573x572` the start card spilled off the left edge (left edge at -4px). The `.pop` box itself was pinned correctly (left 16, right 16) in the mobile layout, but the inner start card kept a desktop-only `margin-left: -20px` centering nudge (added so the card looks centered next to Boo's spot on desktop) that was never reset for the mobile layout, shoving the card past the viewport edge. **Fix**: reset `.pop[data-pos='center'] > .h-start` to `margin: auto` inside the `max-width: 900px` block. Screenshot: `tests/e2e/shots/prop3-popup-spill-BUG.png`.

### Property 4: Content Centering Preserved

*For any* viewport rotation from portrait to landscape, all centered elements shall maintain their horizontal center position.

**Validates: Requirements 3.4, 4.3**

**Test Strategy**: Record element positions before rotation, rotate viewport, verify center alignment

### Property 5: Chat Doesn't Block Popups

*For any* popup that appears while chat is open, the chat shall automatically reposition to not overlap the popup.

**Validates: Requirements 4.2**

**Test Strategy**: Open chat, open popup, verify `popup.getBoundingClientRect()` and `chat.getBoundingClientRect()` don't overlap

### Property 6: Text Readable at 390px

*For any* text element displayed at 390px viewport width, the font size shall be at least 13px, and truncated text shall display an ellipsis indicator.

**Validates: Requirements 7.1, 7.2**

**Test Strategy**: Render text at 390px, verify font size >= 13px, check for `text-overflow: ellipsis` or tooltip

## Error Handling

### Responsive Fail-Safe

If responsive styles fail to load:

1. **CSS Not Applied**: Show "Try rotating your device" message
2. **JavaScript Error**: Fallback to minimal layout with one app at a time
3. **Touch Event Failed**: Show visual feedback, allow retry

### Mobile-Specific Edge Cases

```javascript
// Keyboard appearing (iOS/Android)
window.addEventListener('resize', () => {
  if (window.innerHeight < 500) {
    // Keyboard is likely up
    positionChatAboveKeyboard()
  }
})

// Orientation change
window.addEventListener('orientationchange', async () => {
  await pause(300) // Wait for rotation animation
  recenterAllPopups()
  adjustBooPosition()
})
```

## Testing Strategy

### Unit Testing

**Test File**: `tests/viewport.test.js`

**Scenarios**:
1. Viewport 390×844 - All buttons reachable
2. Viewport 390×680 (shorter) - Popups adapt
3. Viewport 412×915 (larger phone) - Scaling works
4. Viewport 768×1024 (tablet) - Desktop layout maintained

### Property-Based Testing

**Library**: `fast-check`

**Configuration**:
- 100 iterations per property test
- Viewport range: 320-480px width, 600-915px height
- Aspect ratios: portrait (0.4-0.5), landscape (1.5-1.8)

**Properties**:
1. Scroll width never exceeds viewport
2. All interactive elements 44px+ from edges
3. Popup dimensions within safe area
4. Centered elements maintain alignment

### Integration Testing

**File**: `tests/e2e/run.mjs`

**Scenarios**:
1. Full demo on 390×844 viewport
2. Navigate all phases (Collect→Analyse→Clean→Migrate→Verify)
3. Open chat during popup
4. Rotate viewport during demo
5. Upload file on mobile
6. Export data on mobile

### Test Tags

```javascript
// Tag format: Feature: phone-support, Property N: <title>
it('Property 1: No horizontal scrolling', async () => {
  // Feature: phone-support, Property 1: No Horizontal Scrolling
})

it('Property 2: All buttons reachable', async () => {
  // Feature: phone-support, Property 2: All Buttons Reachable
})
```

## Implementation Notes

### CSS Organization

```
web/app.css
├─ Base styles (mobile-first)
│  ├─ Layout (flex, grid, positioning)
│  ├─ Typography (font sizes, line heights)
│  └─ Components (buttons, popups, forms)
├─ Mobile utilities
│  ├─ .sr-only (accessibility)
│  └─ .h-ellipsis (text truncation)
├─ Medium screens (768px+)
│  └─ Tablet optimizations
└─ Large screens (900px+)
   └─ Desktop layout restoration
```

### JavaScript Updates

**File**: `web/main.js`

**Changes**:
1. Add `isMobile()` utility
2. Adjust `perch()` for portrait orientation
3. Update `placeChat()` with mobile logic
4. Add viewport change detection

**File**: `web/pet.js` ( Boo's roaming logic)

**Changes**:
1. Reduce roaming area for mobile
2. Adjust perch position based on orientation
3. Ensure touch targets don't overlap content

### Key Patterns

```css
/* Mobile-first container */
.pop {
  width: min(380px, calc(100% - 32px));
  max-height: 60vh;
}

/* Button always at bottom-right */
.popup-footer {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: flex-end;
}

/* Text truncation with ellipsis */
.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Multiline truncation */
.ellipsis-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
```

### Accessibility

1. **Touch target minimum**: 44×44px (Apple HIG)
2. **Contrast ratio**: 4.5:1 minimum
3. **Keyboard navigation**: Maintain focus order
4. **Screen reader**: Hidden popups `aria-hidden="true"`
5. **Reduced motion**: Respect `prefers-reduced-motion`

### Performance

1. **Avoid layout thrashing**: Batch DOM reads/writes
2. **Use transform for animations**: GPU acceleration
3. **Lazy load images**: Deferred loading for samples
4. **Debounce resize**: 16ms throttle for orientation changes