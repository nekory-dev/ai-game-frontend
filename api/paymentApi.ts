import { api } from './client';

/** 크레딧 잔액과 무료 크레딧, 상점과 결제 API (/api/credits, /api/payments). */

export interface FreeStatus { months: string[]; credits: number; monthlyCredits: number }
export interface LedgerEntry { deltaCredits: number; type: string; memo: string; balanceAfter: number; createdAt: number }
export interface CreditView { enabled: boolean; balance: number; free: FreeStatus; history: LedgerEntry[] }
export interface FreeClaim { granted: number; months: number; balance: number }

export interface Product { code: string; name: string; priceKrw: number; credits: number; enabled: boolean }
export interface ShopConfig { enabled: boolean; provider: string; clientKey: string; limitReached: boolean; products: Product[] }
export interface Order {
  orderId: string; productCode: string; productName: string; amountKrw: number; creditCredits: number;
  status: string; provider: string; method: string | null; receiptUrl: string | null; createdAt: number;
}
export interface PaymentResult { orderId: string; status: string; creditedCredits: number; balance: number }

/** [1] 크레딧 표기: 3자리마다 쉼표 (예: €$ 3,000) */
export const fmtCredits = (n: number) => `€$ ${n.toLocaleString('en-US')}`;

/**
 * [1-1] 좁은 칸용 줄인 표기: 10만 미만은 그대로, 이상은 단위를 붙여 줄인다
 *
 * 한국어(scale 4): 10000 단위 만, 억 (예: 123,456 -> 12.3만, 1,234,567 -> 123만, 123,456,789 -> 1.2억)
 * 그 외(scale 3): 1000 단위 (예: 123,456 -> 123K, 1,234,567 -> 1.2M, 123,456,789 -> 123M)
 * 숫자가 커져도 칸 폭이 일정하도록 한다. 단위 글자와 단계 크기는 서버 문구(shop.unit_man, shop.unit_eok, shop.unit_scale).
 * 정확한 값은 호출하는 쪽이 title 과 aria-label 로 따로 준다.
 *
 * @param small 첫 단위 글자 (한국어 만, 영어 K)
 * @param large 둘째 단위 글자 (한국어 억, 영어 M)
 * @param scale 단위 한 단계의 10 의 거듭제곱 지수 (한국어 4, 영어 3). 숫자가 아니면 4
 */
export const fmtCreditsShort = (n: number, small: string, large: string, scale = '4'): string => {
  const abs = Math.abs(n);
  if (abs < 100_000) return n.toLocaleString('en-US');
  const step = 10 ** (Number(scale) === 3 ? 3 : 4);
  const trim = (v: number) => v.toFixed(1).replace(/\.0$/, '');
  if (step === 10_000) {
    if (abs < 99_995_000) {   // 반올림하면 10,000만 (= 1억) 이 되는 경계 전까지
      const v = n / 10_000;
      return `${abs < 1_000_000 ? trim(v) : Math.round(v).toLocaleString('en-US')}${small}`;
    }
    return `${trim(n / 100_000_000)}${large}`;
  }
  if (abs < 999_500) return `${Math.round(n / 1_000).toLocaleString('en-US')}${small}`;   // 반올림하면 1000K (= 1M) 이 되는 경계 전까지
  const v = n / 1_000_000;
  return `${abs < 100_000_000 ? trim(v) : Math.round(v).toLocaleString('en-US')}${large}`;
};

export const paymentApi = {
  credits: (limit = 20) => api<CreditView>('GET', `/api/credits?limit=${limit}`),
  claimFree: () => api<FreeClaim>('POST', '/api/credits/free/claim'),
  config: () => api<ShopConfig>('GET', '/api/payments/config'),
  createOrder: (productCode: string) => api<Order>('POST', '/api/payments/orders', { productCode }),
  confirm: (paymentKey: string, orderId: string, amount: number) => api<PaymentResult>('POST', '/api/payments/confirm', { paymentKey, orderId, amount }),
  orders: (limit = 10) => api<Order[]>('GET', `/api/payments/orders?limit=${limit}`),
};
