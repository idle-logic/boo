# Implementation Plan: Phone-Support for Boo Demo

## Overview

This implementation adds full mobile responsiveness to the Boo demo, targeting 390×844 viewport while maintaining desktop functionality. The work is organized into three phases: CSS updates, Boo positioning adjustments, and E2E testing.

## Tasks

- [x] 1. Update CSS for mobile-first responsive design
  - [x] 1.1 Add mobile viewport constraints
    - Remove horizontal scroll by setting `width: 100%` on browser container
    - Add `overflow-x: hidden` to body
    - Make viewport fill available space without stretching
    - _Requirements: 1.1, 1.2_
  
  - [x] 1.2 Update popup layout
    - Change popup width from fixed to responsive: `min(380px, calc(100% - 32px))`
    - Add max-height: `60vh` to ensure buttons reachable
    - Content scrolls within popup (not body)
    - Footer sticky at bottom-right corner
    - _Requirements: 3.1, 3.2, 3.3_
  
  - [x] 1.3 Add touch target sizes
    - Minimum button height: 44px
    - Start button: 48-56px height
    - Sample buttons: 48px minimum
    - _Requirements: 2.2, 5.1, 5.2, 6.1, 6.2_
  
  - [x] 1.4 Implement text truncation
    - Single-line: `text-overflow: ellipsis`
    - Multi-line: `-webkit-line-clamp: 2`
    - Add tooltip for truncated text on hover/focus
    - _Requirements: 7.2_

- [x] 2. Update Boo positioning logic for mobile
  - [x] 2.1 Add mobile detection utility
    - Create `isMobile()` function (viewport < 900px)
    - Export to shared utilities
    - _Requirements: All mobile-specific logic_
  
  - [x] 2.2 Adjust roaming area
    - Reduce Boo's roaming area to top 70% of viewport on mobile
    - Adjust nap spot to bottom-left corner
    - _Requirements: Mobile Boo behavior_
  
  - [x] 2.3 Update perch logic
    - Desktop: perch beside popup (current behavior)
    - Mobile portrait: perch above popup
    - Mobile landscape: perch beside popup (wider)
    - _Requirements: 4.1, 4.3_
  
  - [x] 2.5 Shrink Boo out of a popup's way on a phone
    - Expose `setSize`/`size`/`boxAt` on the pet so his drawn box can be measured and scaled
    - When his box would overlap an open popup on a phone, shrink until it clears
    - _Requirements: 4.4_
  
  - [x] 2.4 Fix popup recentering
    - Re-center popups on orientation change
    - Debounce resize event (16ms)
    - _Requirements: 3.4, 4.3_

- [ ] 3. Update chat positioning for mobile
  - [x] 3.1 Add mobile chat positioning
    - Desktop: opens beside Boo
    - Mobile: opens below Boo (bottom-left)
    - Auto-adjust when keyboard appears
    - _Requirements: 4.1, 4.2_
  
  - [x] 3.2 Ensure chat doesn't block popups
    - Calculate popup position before opening
    - Move popup above chat if overlap detected on mobile
    - _Requirements: 4.2_

- [x] 4. Update E2E test suite
  - [x] 4.1 Add 390×844 viewport tests
    - Set Playwright viewport to {width: 390, height: 844}
    - Test each phase of demo
    - _Requirements: 8.1_
  
  - [x] 4.2 Verify no horizontal scrolling
    - Check `document.documentElement.scrollWidth <= viewport.width`
    - Run on multiple viewport sizes (320-480px)
    - _Requirements: 8.2_
  
  - [x] 4.3 Verify buttons reachable
    - Confirm all primary buttons in bottom-right quadrant
    - Verify 44px minimum from viewport edges
    - _Requirements: 8.3_
  
  - [x] 4.4 Verify popups fit
    - Check popup dimensions within viewport
    - Test on short viewports (680px height)
    - _Requirements: 8.4_
  
  - [x] 4.5 Verify Boo/chat coordination
    - Test popup with Boo nearby
    - Test chat opening during popup
    - _Requirements: 8.5_

- [x] 5. Add responsive utilities
  - [x] 5.1 Create mobile CSS utilities
    - `.h-mobile-only` (show only on mobile)
    - `.h-desktop-only` (hide on mobile)
    - `.h-ellipsis` (text truncation)
    - _Requirements: All responsive behaviors_
  
  - [x] 5.2 Add orientation detection
    - Portrait vs landscape detection
    - Apply different styles accordingly
    - _Requirements: 1.2_

- [x] 6. Run unit tests for responsive utilities
  - Run unit tests for responsive utilities
  - Ensure all tests pass

- [x] 7. Run E2E tests on 390×844 viewport
  - Set Playwright viewport to {width: 390, height: 844}
  - Test each phase of demo
  - Ensure all tests pass

- [x] 8. Verify demo flows work end-to-end
  - Test Collect→Analyse→Clean→Migrate→Verify phases
  - Test on 390×844 viewport
  - Ensure all tests pass

- [x] 9. Update documentation
  - [x] 9.1 Add mobile testing notes to README
  - [x] 9.2 Document responsive design principles

- [x] 10. Checkpoint - Final review
  - Ask the user if questions arise.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4"] },
    { "id": 3, "tasks": ["3.1", "3.2"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5"] },
    { "id": 5, "tasks": ["5.1", "5.2"] },
    { "id": 6, "tasks": ["6"] },
    { "id": 7, "tasks": ["7"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9.1", "9.2"] },
    { "id": 10, "tasks": ["10"] }
  ]
}
```

## Notes

- Tasks 1-5 implement the mobile responsive design
- Tasks 6-8 are E2E verification steps
- Task 9 updates documentation
- Task 10 is a checkpoint for final review
- Each task references specific requirements for traceability