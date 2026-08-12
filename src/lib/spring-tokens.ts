/**
 * Apple Spring Tokens
 * 
 * Based on Apple's "Designing Fluid Interfaces" (WWDC 2018)
 * Damping ratio + Response mapping to Framer Motion's bounce + duration
 * 
 * Apple's parameters:
 * - Damping ratio (0-1): 1.0 = critically damped, <1.0 = bouncy
 * - Response (seconds): how quickly to reach target
 * 
 * Framer Motion mapping:
 * - bounce: 0 = critically damped, 0.15-0.3 = slight bounce
 * - duration: response time in seconds
 */

export interface SpringConfig {
  bounce: number;
  duration: number;
}

// Layered shadow system — subtle, Apple-style elevation
// Base + hover + featured allow composable depth via boxShadow strings
export const shadows = {
  // Resting state for cards/panels — crisp 1px edge + soft ambient
  cardBase: '0 1px 2px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.06)',
  // Hover/focus elevation — slightly deeper for interactive surfaces
  cardHover: '0 2px 4px rgba(0,0,0,0.06), 0 4px 8px rgba(0,0,0,0.08)',
  // Featured card — brand-tinted glow on top of hover elevation
  cardFeatured: '0 2px 4px rgba(0,0,0,0.06), 0 8px 16px rgba(0,0,0,0.10)',
  // Pressed — reduced depth, tactile feedback
  cardPressed: '0 0 0 1px rgba(0,0,0,0.04), 0 1px 2px rgba(0,0,0,0.05)',
  // Modal/drawer/sheet — highest elevation, diffused on all edges
  modal: '0 10px 25px rgba(0,0,0,0.12), 0 2px 10px rgba(0,0,0,0.08)',
  // Focus ring shadow — pairs with ring color, keeps 1px visible gap
  focusRing: '0 0 0 3px rgba(179,124,28,0.35)',
  // Small interactive elements (buttons, badges)
  button: '0 1px 2px rgba(0,0,0,0.08)',
  buttonHover: '0 2px 4px rgba(0,0,0,0.12)',
} as const;

// Brand-tinted ring helpers (used with ring utilities, e.g. ring-1)
export const brandRing = {
  subtle: 'rgba(179,124,28,0.20)',
  strong: 'rgba(179,124,28,0.45)',
} as const;

// Apple's canonical spring configurations
export const appleSprings = {
  // Default UI - critically damped, no overshoot
  // Use for: modals, drawers, sheets, toggles, buttons, loading states
  ui: { bounce: 0, duration: 0.35 } as SpringConfig,

  // Momentum-driven - slight bounce for physical gestures
  // Use for: flick gestures, drag release, carousel, pull-to-refresh
  momentum: { bounce: 0.15, duration: 0.4 } as SpringConfig,

  // Quick response - snappy, for small UI elements
  // Use for: checkboxes, radio buttons, switches, badges
  quick: { bounce: 0, duration: 0.2 } as SpringConfig,

  // Gentle - for entrance animations, page transitions
  // Use for: page mounts, list item stagger, toast entrance
  gentle: { bounce: 0, duration: 0.5 } as SpringConfig,

  // Springy - playful, for delightful moments
  // Use for: empty state illustrations, success celebrations, onboarding
  springy: { bounce: 0.25, duration: 0.5 } as SpringConfig,

  // Rubber-band - progressive resistance at boundaries
  // Use for: drawer overscroll, scroll boundaries, zoom limits
  rubberBand: { bounce: 0.4, duration: 0.35 } as SpringConfig,
} as const;

// Domain-specific spring assignments
export const springDomain = {
  // Dashboard/Admin - crisp, professional, no bounce
  dashboard: appleSprings.ui,

  // Storefront/Customer - slight warmth, subtle bounce on momentum
  storefront: {
    default: appleSprings.ui,
    momentum: appleSprings.momentum,
    entrance: appleSprings.gentle,
  },

  // Vendor Studio - professional but responsive
  vendorStudio: {
    default: appleSprings.ui,
    quick: appleSprings.quick,
  },

  // Checkout/Critical flows - no bounce, predictable
  checkout: {
    default: appleSprings.ui,
    quick: appleSprings.quick,
  },

  // Delight/Onboarding - playful
  delight: appleSprings.springy,

  // Boundaries/Overscroll
  boundary: appleSprings.rubberBand,
} as const;

// Framer Motion transition presets
export const transitions = {
  // Standard UI transition
  ui: {
    type: 'spring',
    bounce: appleSprings.ui.bounce,
    duration: appleSprings.ui.duration,
  },

  // Momentum gesture handoff
  momentum: {
    type: 'spring',
    bounce: appleSprings.momentum.bounce,
    duration: appleSprings.momentum.duration,
  },

  // Quick micro-interactions
  quick: {
    type: 'spring',
    bounce: appleSprings.quick.bounce,
    duration: appleSprings.quick.duration,
  },

  // Gentle entrance
  gentle: {
    type: 'spring',
    bounce: appleSprings.gentle.bounce,
    duration: appleSprings.gentle.duration,
  },

  // Springy delight
  springy: {
    type: 'spring',
    bounce: appleSprings.springy.bounce,
    duration: appleSprings.springy.duration,
  },

  // Rubber-band boundary
  rubberBand: {
    type: 'spring',
    bounce: appleSprings.rubberBand.bounce,
    duration: appleSprings.rubberBand.duration,
  },

  // Reduced motion - cross-fade only
  reduced: {
    type: 'tween',
    duration: 0.2,
    ease: 'easeOut',
  },

  // Asymmetric: slow deliberate, fast response
  asymmetric: {
    press: { type: 'spring', bounce: 0, duration: 0.15 },
    release: { type: 'spring', bounce: 0, duration: 0.08 },
  },
} as const;

// Stagger configs for lists/grids
export const stagger = {
  // Standard list stagger
  list: { delay: 0.05, maxDelay: 0.3 },

  // Grid stagger (slower)
  grid: { delay: 0.03, maxDelay: 0.4 },

  // Fast stagger for frequent UI
  fast: { delay: 0.02, maxDelay: 0.15 },
} as const;

// Viewport configs for scroll-triggered animations
export const viewport = {
  once: true,
  margin: '0px 0px -50px 0px',
  amount: 0.1,
} as const;