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
