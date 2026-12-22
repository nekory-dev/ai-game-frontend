import { useCallback, useEffect, useState } from 'react';
import { CREDITS_CHANGED_EVENT } from '../api/client';
import { CreditView, paymentApi } from '../api/paymentApi';

/**
 * [1] 크레딧 잔액을 불러오고 다시 불러오는 훅
 *
 * 마운트 시 한 번 불러오고, 충전이나 수령 뒤에 발행되는 이벤트에서도 다시 불러온다. 실패하면 이전 값을 유지한다.
 */
export function useCredits() {
  const [credits, setCredits] = useState<CreditView | null>(null);

  const reload = useCallback(() => {
    paymentApi.credits().then(setCredits).catch(() => {});
  }, []);

  useEffect(() => {
    reload();
    window.addEventListener(CREDITS_CHANGED_EVENT, reload);
    return () => window.removeEventListener(CREDITS_CHANGED_EVENT, reload);
  }, [reload]);

  return { credits, reload };
}
