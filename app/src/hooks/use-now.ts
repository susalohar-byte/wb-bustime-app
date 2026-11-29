import { useEffect, useState } from 'react';

import { nowMinutes } from '@/lib/time';

/** Current time in minutes after midnight; re-renders every 30 seconds. */
export function useNow(): number {
  const [now, setNow] = useState(nowMinutes());
  useEffect(() => {
    const id = setInterval(() => setNow(nowMinutes()), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
