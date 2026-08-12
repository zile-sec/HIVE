/**
 * useReducedMotion Hook
 * 
 * React hook to detect and respond to user's prefers-reduced-motion preference
 * Provides both SSR-safe detection and runtime updates
 * 
 * Usage:
 *   const prefersReducedMotion = useReducedMotion();
 *   const transition = prefersReducedMotion ? transitions.reduced : transitions.ui;
 * 
 * Framer Motion integration:
 *   <motion.div transition={prefersReducedMotion ? transitions.reduced : transitions.ui} />
 */

import { useEffect, useState, useCallback } from 'react';

/**
 * Check if reduced motion is preferred (SSR-safe)
 * Returns false during SSR to avoid hydration mismatch
 */
function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Check if reduced transparency is preferred
 */
function getPrefersReducedTransparency(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
}

/**
 * Check if high contrast is preferred
 */
function getPrefersContrast(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-contrast: more)').matches;
}

/**
 * Check if hover is available (fine pointer + hover capability)
 */
function getHoverCapability(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export interface ReducedMotionState {
  prefersReducedMotion: boolean;
  prefersReducedTransparency: boolean;
  prefersContrast: boolean;
  hoverCapable: boolean;
}

/**
 * Main hook for reduced motion preferences
 * Updates in real-time when user changes system settings
 */
export function useReducedMotion(): ReducedMotionState {
  const [state, setState] = useState<ReducedMotionState>({
    prefersReducedMotion: getPrefersReducedMotion(),
    prefersReducedTransparency: getPrefersReducedTransparency(),
    prefersContrast: getPrefersContrast(),
    hoverCapable: getHoverCapability(),
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const transparencyQuery = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const contrastQuery = window.matchMedia('(prefers-contrast: more)');
    const hoverQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

    const handleChange = () => {
      setState({
        prefersReducedMotion: motionQuery.matches,
        prefersReducedTransparency: transparencyQuery.matches,
        prefersContrast: contrastQuery.matches,
        hoverCapable: hoverQuery.matches,
      });
    };

    // Add listeners
    motionQuery.addEventListener('change', handleChange);
    transparencyQuery.addEventListener('change', handleChange);
    contrastQuery.addEventListener('change', handleChange);
    hoverQuery.addEventListener('change', handleChange);

    // Initial sync
    handleChange();

    return () => {
      motionQuery.removeEventListener('change', handleChange);
      transparencyQuery.removeEventListener('change', handleChange);
      contrastQuery.removeEventListener('change', handleChange);
      hoverQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return state;
}

/**
 * Hook for just the reduced motion boolean
 * Most common use case
 */
export function usePrefersReducedMotion(): boolean {
  const [prefers, setPrefers] = useState(getPrefersReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = () => setPrefers(query.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return prefers;
}

/**
 * Hook for hover capability
 * Useful for gating hover animations
 */
export function useHoverCapability(): boolean {
  const [hover, setHover] = useState(getHoverCapability);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = window.matchMedia('(hover: hover) and (pointer: fine)');
    const handler = () => setHover(query.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return hover;
}

/**
 * Hook for reduced transparency
 */
export function usePrefersReducedTransparency(): boolean {
  const [prefers, setPrefers] = useState(getPrefersReducedTransparency);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = window.matchMedia('(prefers-reduced-transparency: reduce)');
    const handler = () => setPrefers(query.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return prefers;
}

/**
 * Hook for high contrast preference
 */
export function usePrefersContrast(): boolean {
  const [prefers, setPrefers] = useState(getPrefersContrast);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = window.matchMedia('(prefers-contrast: more)');
    const handler = () => setPrefers(query.matches);
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, []);

  return prefers;
}

/**
 * Utility hook to get the appropriate Framer Motion transition
 * based on reduced motion preference
 */
import { transitions } from '@/lib/spring-tokens';

export function useMotionTransition(
  normalKey: keyof typeof transitions = 'ui'
): typeof transitions.ui | typeof transitions.reduced {
  const { prefersReducedMotion } = useReducedMotion();
  return prefersReducedMotion ? transitions.reduced : transitions[normalKey];
}

/**
 * Hook to get spring config based on domain and reduced motion
 */
import { springDomain } from '@/lib/spring-tokens';

export function useSpringConfig(
  domain: keyof typeof springDomain = 'dashboard',
  variant: string = 'default'
): { bounce: number; duration: number } {
  const { prefersReducedMotion } = useReducedMotion();
  
  if (prefersReducedMotion) {
    return { bounce: 0, duration: 0.2 };
  }

  const domainConfig = springDomain[domain];
  if (typeof domainConfig === 'object' && variant in domainConfig) {
    return domainConfig[variant as keyof typeof domainConfig];
  }
  
  // Fallback to UI default
  return { bounce: 0, duration: 0.35 };
}

/**
 * Create a motion style object that respects reduced motion
 * Useful for inline styles or styled-components
 */
export function useMotionStyle(
  normalStyle: React.CSSProperties,
  reducedStyle: React.CSSProperties = {}
): React.CSSProperties {
  const { prefersReducedMotion } = useReducedMotion();
  return prefersReducedMotion ? { ...normalStyle, ...reducedStyle } : normalStyle;
}

/**
 * Hook for conditional animation class names
 * Returns className string that includes reduced-motion utilities
 */
export function useMotionClassNames(
  baseClasses: string,
  reducedClasses: string = 'reduce-motion'
): string {
  const { prefersReducedMotion } = useReducedMotion();
  return prefersReducedMotion ? `${baseClasses} ${reducedClasses}` : baseClasses;
}

export default useReducedMotion;