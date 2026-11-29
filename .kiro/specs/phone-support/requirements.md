# Requirements Document

## Introduction

The Boo demo works on desktop and tablet viewports but needs to be fully responsive for mobile devices. This ensures the entire user experience works seamlessly on phones.

## Requirements

### Requirement 1: No horizontal scrolling

**User Story:** As a mobile user, I want everything to fit on screen without scrolling sideways.

#### Acceptance Criteria

1. WHEN viewport is 390px wide, THE Browser Container SHALL fill 100% width
2. WHEN viewport is rotated, THE Apps SHALL remain in portrait orientation with no sideways scrolling

### Requirement 2: Start card works on phones

**User Story:** As a mobile user, I want to see and tap the start button immediately.

#### Acceptance Criteria

1. WHEN viewport is 390px, THE Start Card SHALL fit without scrolling
2. WHEN viewport is 390px, THE Play Button SHALL be large enough to tap easily

### Requirement 3: Popups fit and buttons are reachable

**User Story:** As a mobile user, I want popups to fit on screen with buttons I can reach.

#### Acceptance Criteria

1. WHEN popup appears, THE Popup Width SHALL fill available space
2. WHEN popup has buttons, THE Next Button SHALL be at bottom-right, fully visible
3. WHEN popup content is long, THE Content SHALL scroll within the popup
4. WHEN viewport rotates, THE Popup Position SHALL stay centered
5. WHEN popup requires Next button, THE Button Position SHALL be bottom: 16px right: 16px within popup

### Requirement 4: Chat and Boo stay visible

**User Story:** As a mobile user, I want Boo and the chat to always be accessible.

#### Acceptance Criteria

1. WHEN viewport is 390px, THE Chat Pop SHALL open beside Boo
2. WHEN chat opens, THE Chat Position SHALL not block popup content
3. WHEN viewport rotates, THE Chat Position SHALL adjust automatically
4. WHEN a popup is waiting on a phone, THE Boo Box and his speech bubble SHALL stay clear of the popup, parked above it and shrunk if there is not room

### Requirement 5: Raise and export work

**User Story:** As a mobile user, I want to upload files and export data with thumb-friendly controls.

#### Acceptance Criteria

1. WHEN viewport is 390px, THE Drop Zone SHALL be large enough to tap
2. WHEN sample buttons display, THEY SHALL be large enough to tap

### Requirement 6: S�ance and afterlife work

**User Story:** As a mobile user, I want to complete the full migration on my phone.

#### Acceptance Criteria

1. WHEN viewport is 390px, THE S�ance Input SHALL be large enough to tap
2. WHEN afterlife habit test triggers, THE Habit Button SHALL be reachable

### Requirement 7: Text is readable

**User Story:** As a mobile user, I want text that is easy to read without zooming.

#### Acceptance Criteria

1. WHEN viewport is 390px, THE Text SHALL be readable without zooming
2. WHEN content is truncated, THE Indicator SHALL be visible (fallback ellipsis or tooltip if unclear)

### Requirement 9: Reduced motion support

**User Story:** As a mobile user with motion sensitivity, I want animations to respect system preferences, so that I don't experience discomfort.

#### Acceptance Criteria

1. WHEN prefers-reduced-motion is set, ALL TRANSITIONS SHALL use duration 0.01ms
2. WHEN prefers-reduced-motion is set, ALL ANIMATIONS SHALL be disabled (opacity: 1 from start)
3. WHEN popup appears, THE Pop Animation SHALL use cubic-bezier with 300ms max duration
4. WHEN popup appears, THE Pop Animation SHALL be a cubic-bezier curve
## Design Constraints

### Calm Design Principles

5. **One popup at a time**: Popups float over apps, never side panels
6. **Popup stays lit**: Dim layer behind popup, not over it
7. **Waiting looks like waiting**: Spinner + one-line status message
8. **Details on demand**: Lists fold behind toggles
9. **Workers are quiet**: Ghosts move silently, Boo speaks

### Mobile-Specific Considerations

10. **Thumb reach**: Primary actions in bottom-right quadrant
11. **Screen real estate**: 390�844 is tight; prioritize core actions
12. **Keyboard awareness**: Input fields must remain visible above keyboard
13. **Touch targets**: All buttons large enough to tap easily

## Testing Strategy

### E2E Test Strategy

14. **Playwright viewport** set to {width: 390, height: 844}
15. **Verify** no horizontal scrolling
16. **Verify** all buttons are reachable
17. **Verify** popups fit on screen
18. **Verify** chat/Boo coordination

## Success Criteria

### Functional
- Start card fully visible on 390�844
- All popups fit within viewport
- No horizontal scrolling at 390px width
- All buttons reachable (bottom-right quadrant)
- Chat opens without blocking content

### Visual
- All buttons large enough to tap
- Content centered, no overflow
- Popups centered horizontally

### Testing
- All acceptance criteria covered by E2E tests
- No regressions in existing scenarios

## Files to Modify

19. **web/app.css**: Add responsive styles for 390px viewport
20. **web/main.js**: Update Boo positioning logic for mobile
21. **tests/e2e/run.mjs**: Add 390�844 scenario with named acceptance criteria
