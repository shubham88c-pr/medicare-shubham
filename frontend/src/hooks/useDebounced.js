import { useEffect, useState } from 'react';

/** Returns `value` only after it has stopped changing for `ms` (used for type-ahead search). */
export default function useDebounced(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
