import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => { let active = true; const update = (value: boolean) => { if (active) setReduced(value); };
    void Promise.resolve().then(() => AccessibilityInfo.isReduceMotionEnabled()).then(update).catch(() => { /* Keep the conservative reduced-motion default if the native query fails. */ });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => { active = false; subscription.remove(); };
  }, []);
  return reduced;
}
