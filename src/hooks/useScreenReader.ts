import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether a screen reader such as TalkBack is on. */
export function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    AccessibilityInfo.isScreenReaderEnabled().then(setOn, () => {});
    return () => subscription.remove();
  }, []);
  return on;
}
