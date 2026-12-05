---
description: Ensure the user interface remains robust and functional regardless of data inconsistencies.
---

# UI Resilience Protocol: "Unbreakable Frontend"

This protocol establishes the mandatory coding standards to prevent UI crashes, rendering failures, or visual glitches caused by malformed, missing, or unexpected data. The user experience must be preserved at all costs.

## Core Principle
**"The user interface must never break, no matter how chaotic the data is."**

## Implementation Rules

### 1. Defensive Rendering (The "Safe-Render" Pattern)
Every component that renders data must assume the data is hostile (null, undefined, wrong type, or malformed).

**❌ BAD (Fragile):**
```tsx
<div>{user.profile.name.toUpperCase()}</div> // Crashes if user, profile, or name is missing
<div id={item.id}>...</div> // Breaks layout/CSS if ID has spaces or invalid chars
```

**✅ GOOD (Resilient):**
```tsx
<div>{user?.profile?.name?.toUpperCase() || "UNKNOWN USER"}</div> // Safe fallback
<div id={`item-${(item.id || 'fallback').replace(/[^a-z0-9]/gi, '_')}`}>...</div> // Sanitized ID
```

### 2. Mandatory Null/Undefined Checks
- Never access nested properties (e.g., `a.b.c`) without optional chaining (`a?.b?.c`) or explicit checks.
- Always provide default values (e.g., `const list = props.list || []`).
- **Lists:** If an array is expected, fallback to `[]` to prevent `.map` crashes.

### 3. Sanitization of Dynamic Attributes
- **IDs & Classes:** Any data used in HTML `id` or `class` attributes MUST be sanitized to remove spaces and special characters.
- **Styles:** Numeric values used in `style` props (e.g., `width: ${value}%`) must be clamped (0-100) and checked for `NaN`.

### 4. Error Boundaries (Component Level)
- Critical UI sections (Dashboard widgets, Charts, Tables) must be wrapped in `ErrorBoundary` components.
- If a specific widget fails, it should show a "Widget Unavailable" state rather than crashing the entire page.

### 5. String & Number Safety
- **Strings:** Treat all incoming strings as potentially empty. Truncate long strings to prevent layout overflow (`text-overflow: ellipsis`).
- **Numbers:** Helper functions must handle `NaN` or `Infinity` gracefully (e.g., formatting currency or percentages).

## Enforcement
- **Code Review:** Reject any PR that accesses nested data without safety checks.
- **Testing:** Intentionally inject `null`, `undefined`, and malformed data into components during testing to verify resilience.

## Protocol Activation
This protocol is effective immediately for all frontend development.
