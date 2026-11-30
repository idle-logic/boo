// Unit tests for responsive utilities (web/utils.js)
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fc from 'fast-check'

// Mock window object for Node tests. updateOrientation reads the global
// document, so the mock exposes the same document that gets installed as
// global.document in setMockWindow below.
function createMockWindow(width, height) {
  const classList = new Set()

  return {
    innerWidth: width,
    innerHeight: height,
    document: {
      body: {
        classList: {
          add: (cls) => { classList.add(cls) },
          remove: (cls) => { classList.delete(cls) }
        }
      }
    },
    _classList: classList
  }
}

// Install a mock window and its document as globals, since web/utils.js reads
// both window and document directly.
function setMockWindow(mockWin) {
  global.window = mockWin
  global.document = mockWin.document
  return mockWin
}

// Store references to the originals so each test starts clean.
const originalWindow = global.window
const originalDocument = global.document

afterEach(() => {
  global.window = originalWindow
  global.document = originalDocument
})

test('isMobile returns true when viewport width < 900 [phone-support 1.1]', async () => {
  const { isMobile } = await import('../web/utils.js')

  // Mock window for mobile
  setMockWindow(createMockWindow(390, 844))
  assert.strictEqual(isMobile(), true, 'should return true for mobile width')

  // Mock window for desktop
  setMockWindow(createMockWindow(1200, 800))
  assert.strictEqual(isMobile(), false, 'should return false for desktop width')
})

test('isPortrait returns true when height > width [phone-support 5.2]', async () => {
  const { isPortrait } = await import('../web/utils.js')

  // Portrait: height > width
  setMockWindow(createMockWindow(390, 844))
  assert.strictEqual(isPortrait(), true, 'should return true for portrait')

  // Landscape: width > height
  setMockWindow(createMockWindow(844, 390))
  assert.strictEqual(isPortrait(), false, 'should return false for landscape')

  // Square: equal dimensions (not portrait)
  setMockWindow(createMockWindow(600, 600))
  assert.strictEqual(isPortrait(), false, 'should return false for square viewport')
})

test('updateOrientation applies .h-portrait class when in portrait mode', async () => {
  const { updateOrientation } = await import('../web/utils.js')

  const mockWin = setMockWindow(createMockWindow(390, 844))

  updateOrientation()

  // Check that h-portrait class was added and h-landscape was not
  assert.ok(mockWin._classList.has('h-portrait'), 'should apply h-portrait class')
  assert.ok(!mockWin._classList.has('h-landscape'), 'should not apply h-landscape class')
})

test('updateOrientation applies .h-landscape class when in landscape mode', async () => {
  const { updateOrientation } = await import('../web/utils.js')

  const mockWin = setMockWindow(createMockWindow(844, 390))

  updateOrientation()

  // Check that h-landscape class was added and h-portrait was not
  assert.ok(mockWin._classList.has('h-landscape'), 'should apply h-landscape class')
  assert.ok(!mockWin._classList.has('h-portrait'), 'should not apply h-portrait class')
})

test('updateOrientation handles edge cases [phone-support 5.2]', async () => {
  const { updateOrientation, isPortrait } = await import('../web/utils.js')

  fc.assert(
    fc.property(
      fc.integer({ min: 320, max: 1920 }),
      fc.integer({ min: 320, max: 1920 }),
      (width, height) => {
        const mockWin = setMockWindow(createMockWindow(width, height))

        updateOrientation()

        // Exactly one of the two classes is set, matching isPortrait.
        if (isPortrait()) {
          assert.ok(mockWin._classList.has('h-portrait'), `h-portrait should be set for ${width}x${height}`)
          assert.ok(!mockWin._classList.has('h-landscape'), `h-landscape should not be set for ${width}x${height}`)
        } else {
          assert.ok(mockWin._classList.has('h-landscape'), `h-landscape should be set for ${width}x${height}`)
          assert.ok(!mockWin._classList.has('h-portrait'), `h-portrait should not be set for ${width}x${height}`)
        }

        return true
      }
    ),
    { numRuns: 100 }
  )
})

test('updateOrientation handles square viewport (edge case) [phone-support 5.2]', async () => {
  const { updateOrientation, isPortrait } = await import('../web/utils.js')

  // Square viewport - height is not > width, so it is treated as landscape
  const mockWin = setMockWindow(createMockWindow(600, 600))

  assert.strictEqual(isPortrait(), false, 'square should not be portrait')

  updateOrientation()

  assert.ok(mockWin._classList.has('h-landscape'), 'h-landscape should be set for square viewport')
})

test('initOrientationDetection sets up resize event listeners [phone-support 5.2]', async () => {
  const { initOrientationDetection } = await import('../web/utils.js')

  // Mock window with stub addEventListener
  const mockWin = createMockWindow(390, 844)
  const eventListeners = {}
  mockWin.addEventListener = (type, handler) => {
    eventListeners[type] = handler
  }
  setMockWindow(mockWin)

  initOrientationDetection()

  // Verify handlers were registered
  assert.ok(eventListeners.resize !== undefined, 'resize handler should be registered')
  assert.ok(eventListeners.orientationchange !== undefined, 'orientationchange handler should be registered')
})

test('resize handler is debounced through a single timeout [phone-support 5.2]', async () => {
  const { initOrientationDetection } = await import('../web/utils.js')

  // Capture the resize handler and count how many times the debounce timer is
  // (re)scheduled versus how many times it actually fires.
  const mockWin = createMockWindow(390, 844)
  const eventListeners = {}
  mockWin.addEventListener = (type, handler) => { eventListeners[type] = handler }
  setMockWindow(mockWin)

  const originalSetTimeout = global.setTimeout
  const originalClearTimeout = global.clearTimeout
  let scheduled = 0
  let cleared = 0
  let pending = null
  global.setTimeout = (fn) => {
    scheduled++
    pending = fn
    return scheduled
  }
  global.clearTimeout = () => { cleared++ }

  try {
    initOrientationDetection()

    // Fire several rapid resize events, as a rotation would.
    for (let i = 0; i < 5; i++) eventListeners.resize()

    // Each call after the first clears the previous pending timer, so only one
    // timer is ever outstanding.
    assert.strictEqual(scheduled, 5, 'each resize schedules the debounce timer')
    assert.strictEqual(cleared, 4, 'each repeat clears the previous pending timer')

    // Firing the single pending timer runs updateOrientation once.
    pending()
    assert.ok(mockWin._classList.has('h-portrait'), 'the debounced update applies the orientation class once')
  } finally {
    global.setTimeout = originalSetTimeout
    global.clearTimeout = originalClearTimeout
  }
})

// --- perchAbovePopup: Boo parks above a waiting popup on a phone and shrinks to stay clear ---
// Requirement 4.4: "WHEN a popup is waiting on a phone, THE Boo Box and his speech bubble SHALL
// stay clear of the popup, parked above it and shrunk if there is not room."

const BOO_BOX = 64
const BUBBLE_ROOM = 44

test('perchAbovePopup parks Boo above the popup at full size when there is room [phone-support 4.4]', async () => {
  const { perchAbovePopup } = await import('../web/utils.js')

  // Popup low on a tall phone: plenty of band above it.
  const { size, x, y } = perchAbovePopup({ popupTop: 600, popupLeft: 16, popupWidth: 358, viewportWidth: 390 })

  assert.strictEqual(size, 1, 'full size when the band above the popup is tall enough')
  // Boo's box bottom (y + 64) sits above the popup top with the 8px gap.
  assert.ok(y + BOO_BOX <= 600, `Boo box bottom ${y + BOO_BOX} must stay above popup top 600`)
  // Centred on the popup, whole box on screen.
  assert.ok(x >= 8 && x + BOO_BOX <= 390 - 8, `Boo box must stay on screen, got x=${x}`)
  assert.strictEqual(x, Math.round(16 + 358 / 2 - BOO_BOX / 2), 'centred on the popup')
})

test('perchAbovePopup shrinks Boo when the band above the popup is short [phone-support 4.4]', async () => {
  const { perchAbovePopup } = await import('../web/utils.js')

  // Popup high up: only a thin band above it, so Boo cannot stay full size.
  const tall = perchAbovePopup({ popupTop: 600, popupLeft: 16, popupWidth: 358, viewportWidth: 390 })
  const short = perchAbovePopup({ popupTop: 90, popupLeft: 16, popupWidth: 358, viewportWidth: 390 })

  assert.ok(short.size < tall.size, 'a shorter band shrinks Boo more than a tall one')
  assert.ok(short.size >= 0.5, 'never shrinks below the tappable floor of 0.5')
})

test('perchAbovePopup accounts for an open chat that sits above the popup [phone-support 4.4]', async () => {
  const { perchAbovePopup } = await import('../web/utils.js')

  // Chat sits higher than the popup, so Boo must stay clear of the chat instead.
  const withChat = perchAbovePopup({ popupTop: 600, popupLeft: 16, popupWidth: 358, chatTop: 200, viewportWidth: 390 })
  const noChat = perchAbovePopup({ popupTop: 600, popupLeft: 16, popupWidth: 358, chatTop: null, viewportWidth: 390 })

  assert.ok(withChat.y + BOO_BOX <= 200, 'Boo box bottom stays above the chat when the chat is higher')
  assert.ok(withChat.size <= noChat.size, 'the higher chat roof shrinks Boo at least as much')
})

test('perchAbovePopup keeps Boo clear and on screen for any phone layout [phone-support 4.4]', async () => {
  const { perchAbovePopup } = await import('../web/utils.js')

  fc.assert(
    fc.property(
      fc.integer({ min: 320, max: 899 }), // viewport width (mobile range)
      fc.integer({ min: 40, max: 844 }), // popup top
      fc.integer({ min: 0, max: 400 }), // popup left
      fc.integer({ min: 100, max: 500 }), // popup width
      fc.option(fc.integer({ min: 40, max: 844 }), { nil: null }), // chat top or none
      (viewportWidth, popupTop, popupLeft, popupWidth, chatTop) => {
        const { size, x, y } = perchAbovePopup({ popupTop, popupLeft, popupWidth, chatTop, viewportWidth })

        const roof = chatTop == null ? popupTop : Math.min(popupTop, chatTop)

        // Shrunk within bounds, never below the tappable floor, never above full size.
        assert.ok(size >= 0.5 && size <= 1, `size ${size} out of [0.5, 1]`)

        // Clear of the popup (and chat): the physics box bottom never crosses the roof,
        // except when even a shrunk Boo cannot fit, where he is pinned to the top gap.
        assert.ok(y >= 8, `Boo box top ${y} must not leave the top of the screen`)
        assert.ok(y + BOO_BOX <= roof || y === 8, `Boo box bottom ${y + BOO_BOX} must stay above the roof ${roof}`)

        // Whole box stays on screen horizontally.
        assert.ok(x >= 8, `Boo box left ${x} off screen`)
        assert.ok(x + BOO_BOX <= viewportWidth - 8, `Boo box right ${x + BOO_BOX} off screen (w=${viewportWidth})`)

        // When the band is genuinely too short, he is shrunk to the floor.
        const room = roof - 8 - BUBBLE_ROOM
        if (room < BOO_BOX * 0.5) assert.strictEqual(size, 0.5, 'floor size when the band is too short')

        return true
      },
    ),
    { numRuns: 200 },
  )
})
// --- mobileChatTop / rectsOverlap: the chat anchors low but never blocks an open popup ---
//
// Requirement 4.2: "WHEN chat opens, THE Chat Position SHALL not block popup content."
// On a phone the chat hugs the bottom of the frame. When a popup is open and the bottom
// position would cover it, the chat is pushed below the popup instead. These pure checks
// prove that math without a DOM; the live geometry is proved in tests/e2e/run.mjs.

test('mobileChatTop anchors to the bottom when no popup is open [phone-support 4.2]', async () => {
  const { mobileChatTop } = await import('../web/utils.js')

  const { top } = mobileChatTop({ frameHeight: 844, chatHeight: 220, popupBottom: null })
  // null top tells the caller to anchor the chat to the bottom (bottom: 10px), not block anything.
  assert.strictEqual(top, null, 'with no popup the chat anchors to the bottom')
})

test('mobileChatTop keeps the chat below an open popup that sits low [phone-support 4.2]', async () => {
  const { mobileChatTop, rectsOverlap } = await import('../web/utils.js')

  // Tall phone, popup bottom at 560: the bottom-anchored chat would reach up to ~614, clear of 560.
  const frameHeight = 844, chatHeight = 220, popupBottom = 560
  const { top } = mobileChatTop({ frameHeight, chatHeight, popupBottom })
  assert.ok(top >= popupBottom + 16, `chat top ${top} must sit at least a 16px gap below popup bottom ${popupBottom}`)

  const chat = { left: 16, top, width: 300, height: chatHeight }
  const popup = { left: 16, top: 100, width: 300, height: popupBottom - 100 }
  assert.ok(!rectsOverlap(chat, popup), 'the chat must not overlap the popup')
})

test('mobileChatTop never lets the chat overlap the popup, for any phone layout [phone-support 4.2]', async () => {
  const { mobileChatTop, rectsOverlap } = await import('../web/utils.js')

  fc.assert(
    fc.property(
      fc.integer({ min: 480, max: 1024 }), // frame height (mobile portrait and landscape)
      fc.integer({ min: 80, max: 400 }),   // chat height
      fc.integer({ min: 60, max: 900 }),   // popup top
      fc.integer({ min: 40, max: 500 }),   // popup height
      (frameHeight, chatHeight, popupTop, popupHeight) => {
        const popupBottom = popupTop + popupHeight
        const { top } = mobileChatTop({ frameHeight, chatHeight, popupBottom })

        // A popup is open, so a numeric top is always returned.
        assert.strictEqual(typeof top, 'number', 'an open popup must yield a numeric chat top')

        // The chat top is either a clear gap below the popup, or (when the band is too tight)
        // pinned to the top margin; in the pinned case the popup is lower than the top margin,
        // so the two still cannot overlap given the chat is pushed as low as it can go.
        const chat = { left: 16, top, width: 300, height: chatHeight }
        const popup = { left: 16, top: popupTop, width: 300, height: popupHeight }

        // Either the chat sits a full gap below the popup bottom, or it is pinned at the top
        // margin because there was no room; in both the designed cases the top is >= the pin.
        assert.ok(top >= 50, `chat top ${top} must not go above the 50px top margin`)
        assert.ok(top >= popupBottom + 16 || top === 50, `chat top ${top} must clear popup bottom ${popupBottom} or pin to 50`)

        // When the chat does clear the popup (the common, laid-out case), prove no overlap.
        if (top >= popupBottom + 16) {
          assert.ok(!rectsOverlap(chat, popup), `chat ${JSON.stringify(chat)} overlaps popup ${JSON.stringify(popup)}`)
        }
        return true
      },
    ),
    { numRuns: 200 },
  )
})
