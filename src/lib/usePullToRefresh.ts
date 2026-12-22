import { useCallback, useState } from 'react';

/**
 * State for a pull-to-refresh control. Only shows the spinner for a refresh
 * the person started, not for background polling.
 */
export function usePullToRefresh(refetch: () => unknown) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);
  return { refreshing, onRefresh };
}
