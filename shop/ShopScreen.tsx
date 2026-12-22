import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, CREDITS_CHANGED_EVENT } from '../api/client';
import { CreditView, Order, ShopConfig, fmtCredits, paymentApi } from '../api/paymentApi';
import { playSound } from '../audio';
import { t, uiLocale } from '../ui/textStore';

interface Props {
  credits: CreditView | null;
  /** 크레딧이 모자라 열렸을 때 위에 보여줄 안내 */
  notice?: string;
  onClose: () => void;
}

/** 결제 상태(서버 값)에 해당하는 표시 문구 (문구 키는 shop.status_<상태 소문자>) */
const statusLabel = (status: string) => t(`shop.status_${status.toLowerCase()}`);

/**
 * [0] 다음 무료 크레딧(다음 달 1일 0시, 한국 시간)까지 남은 시간과 날짜
 *
 * 서버의 월 기준(한국 시간)과 같은 기준을 쓴다.
 */
function nextFreeIn(now: number): { ms: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric' }).formatToParts(new Date(now));
  const year = Number(parts.find((p) => p.type === 'year')!.value);
  const month = Number(parts.find((p) => p.type === 'month')!.value);   // 1~12, 다음 달의 0-기준 인덱스와 같다
  const nextStart = Date.UTC(year, month, 1) - 9 * 3600_000;
  return { ms: Math.max(0, nextStart - now), month: (month % 12) + 1 };
}

/** [0-1] 남은 시간을 "N일 HH시간 MM분 SS초" 로 표기 */
function fmtRemaining(ms: number): string {
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return t('shop.remaining', { d, h: two(h), m: two(m), s: two(sec) });
}

/**
 * [0-2] 잔액 변화 연출: 숫자를 이전 값에서 새 값까지 0.6초 동안 세어 올리고(내리고), 바뀌는 동안 burst 가 true
 *
 * 처음 값은 연출 없이 그대로 보여준다. 값이 연달아 바뀌면 현재 표시 값에서 이어서 센다.
 */
function useCreditCounter(target: number): { shown: number; burst: boolean } {
  const [shown, setShown] = useState(target);
  const [burst, setBurst] = useState(false);
  const shownRef = useRef(target);
  useEffect(() => {
    if (shownRef.current === target) return;
    const from = shownRef.current;
    const started = performance.now();
    let raf = 0;
    setBurst(true);
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / 600);
      const value = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      shownRef.current = value;
      setShown(value);
      if (t < 1) raf = requestAnimationFrame(step);
      else setBurst(false);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return { shown, burst };
}

/** [1] 상점 화면: 잔액, 매달 무료 크레딧 수령, 충전 상품, 시험용 결제창, 최근 결제 내역 */
const ShopScreen: React.FC<Props> = ({ credits, notice, onClose }) => {
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [checkout, setCheckout] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const nextFree = nextFreeIn(now);
  const counter = useCreditCounter(credits?.balance ?? 0);

  const refresh = useCallback(() => {
    paymentApi.config().then(setConfig).catch(() => {});
    paymentApi.orders().then(setOrders).catch(() => {});
    window.dispatchEvent(new Event(CREDITS_CHANGED_EVENT));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  // 다음 무료 크레딧까지 남은 시간을 1초마다 갱신 (상점이 열려 있는 동안만)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** [2] 서버 오류 메시지를 안내 문구로 표시 */
  const fail = (e: unknown) => setMessage({ tone: 'bad', text: e instanceof ApiError || e instanceof Error ? e.message : t('shop.k001') });

  /** [3] 수령 가능한 무료 크레딧을 모두 받는다 (버튼을 눌러야만 들어온다) */
  const claim = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const r = await paymentApi.claimFree();
      playSound('click');
      setMessage(r.granted > 0 ? { tone: 'ok', text: t('shop.k002', { granted: fmtCredits(r.granted) }) } : { tone: 'ok', text: t('shop.k003') });
      refresh();
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  /** [4] 상품 선택: 주문을 만들고 시험용 결제창을 연다 */
  const buy = async (code: string) => {
    setBusy(true);
    setMessage(null);
    try {
      setCheckout(await paymentApi.createOrder(code));
    } catch (e) { fail(e); refresh(); } finally { setBusy(false); }
  };

  /** [5] 시험용 결제창의 승인 또는 실패 시험 (가짜 결제사: "fake_" 로 시작하는 키만 승인, "fake_fail" 은 거절) */
  const pay = async (succeed: boolean) => {
    if (!checkout) return;
    setBusy(true);
    setMessage(null);
    try {
      const key = (succeed ? 'fake_' : 'fake_fail_') + crypto.randomUUID();
      const r = await paymentApi.confirm(key, checkout.orderId, checkout.amountKrw);
      setMessage({ tone: 'ok', text: t('shop.k004', { creditedCredits: fmtCredits(r.creditedCredits) }) });
      setCheckout(null);
    } catch (e) {
      fail(e);
      setCheckout(null);
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const panel = 'border border-[#00f3ff]/30 bg-black/70 p-4';
  const label = 'orbitron text-[10px] tracking-[0.3em] text-gray-400 uppercase mb-2';
  const btn = 'orbitron text-xs font-black tracking-[0.2em] px-4 py-2 border transition-all disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="fixed inset-0 z-[400] bg-black/95 backdrop-blur-sm overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('shop.k005')}>
      <div className="mx-auto w-full max-w-2xl px-4 py-8 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="orbitron font-black text-xl tracking-[0.25em] text-[#00f3ff]">{t('shop.harbor_city_shop')}</h2>
          <button onClick={onClose} className="orbitron text-[10px] font-bold border border-gray-600 px-3 py-1 text-gray-300 hover:text-white tracking-widest">{t('shop.k006')}</button>
        </div>

        {notice && <p className="text-[12px] font-mono text-red-400 border border-red-500/40 bg-red-950/20 px-3 py-2">{notice}</p>}
        {message && (
          <p role="status" className={`text-[12px] font-mono px-3 py-2 border ${message.tone === 'ok' ? 'text-green-400 border-green-500/40 bg-green-950/20' : 'text-red-400 border-red-500/40 bg-red-950/20'}`}>{message.text}</p>
        )}

        <section className={`${panel} credit-scan`}>
          <p className={label}>{t('shop.k007')}</p>
          <p className={`orbitron font-black text-2xl sm:text-3xl break-all text-[#fcee0a] tabular-nums [text-shadow:0_0_10px_rgba(252,238,10,0.5)] ${counter.burst ? 'credit-burst' : 'credit-glitch'}`}>{fmtCredits(counter.shown)}</p>
          <p className="mt-1 text-[11px] font-mono text-gray-500">{t('shop.k008')}</p>
        </section>

        <section className={panel}>
          <p className={label}>{t('shop.k009')}</p>
          {credits && credits.free.credits > 0 ? (
            <>
              <p className="text-sm font-mono text-gray-300">{credits.free.months.length}{t('shop.k010')} <span className="text-[#00ff9d] font-bold">{fmtCredits(credits.free.credits)}</span>{t('shop.k011')}</p>
              <p className="mt-1 text-[11px] font-mono text-gray-500">{t('shop.k012')}</p>
              <button onClick={claim} disabled={busy} className={`${btn} mt-3 text-[#00ff9d] border-[#00ff9d]/60 hover:bg-[#00ff9d]/10`}>{t('shop.k013')}</button>
            </>
          ) : (
            <>
              <p className="text-sm font-mono text-gray-500">{t('shop.k014')} {fmtCredits(credits?.free.monthlyCredits ?? 0)}{t('shop.k015')}</p>
              <p className="mt-2 text-sm font-mono text-[#00ff9d]">{t('shop.k016')} <span className="font-black tabular-nums">{fmtRemaining(nextFree.ms)}</span> <span className="text-gray-500">({nextFree.month}{t('shop.k017')}</span></p>
            </>
          )}
        </section>

        <section className={panel}>
          <p className={label}>{t('shop.k018')}</p>
          {!config ? (
            <p className="text-sm font-mono text-gray-500">{t('shop.k019')}</p>
          ) : !config.enabled ? (
            <p className="text-sm font-mono text-gray-500">{t('shop.k020')}</p>
          ) : (
            <>
              {config.limitReached && <p className="mb-3 text-[12px] font-mono text-yellow-400">{t('shop.k021')}</p>}
              <ul className="grid grid-cols-2 gap-3">
                {config.products.map((p) => {
                  const available = p.enabled && !config.limitReached && config.provider === 'fake';
                  return (
                    <li key={p.code} className="border border-gray-700 p-2.5 sm:p-3 flex flex-col gap-1 min-w-0">
                      <span className="orbitron font-black text-[#fcee0a] text-[13px] sm:text-base whitespace-nowrap [text-shadow:0_0_6px_rgba(252,238,10,0.35)]">{fmtCredits(p.credits)}</span>
                      <span className="text-[11px] font-mono text-gray-400">{p.priceKrw.toLocaleString(uiLocale())}{t('shop.k022')}</span>
                      <button onClick={() => buy(p.code)} disabled={busy || !available} className={`${btn} mt-2 !px-2 text-[#00f3ff] border-[#00f3ff]/50 hover:bg-[#00f3ff]/10`}>
                        {available ? t('shop.k023') : t('shop.k024')}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-[10px] font-mono text-gray-600">{t('shop.k025')}</p>
            </>
          )}
        </section>

        {checkout && (
          <section className="border border-[#fcee0a]/60 bg-black p-4" aria-label={t('shop.k026')}>
            <p className={label}>{t('shop.k027')}</p>
            <p className="text-sm font-mono text-gray-300">{checkout.productName} · {checkout.amountKrw.toLocaleString(uiLocale())}{t('shop.k028')} {fmtCredits(checkout.creditCredits)}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => pay(true)} disabled={busy} className={`${btn} text-[#00ff9d] border-[#00ff9d]/60 hover:bg-[#00ff9d]/10`}>{t('shop.k029')}</button>
              <button onClick={() => pay(false)} disabled={busy} className={`${btn} text-red-400 border-red-500/60 hover:bg-red-500/10`}>{t('shop.k030')}</button>
              <button onClick={() => setCheckout(null)} disabled={busy} className={`${btn} text-gray-400 border-gray-600 hover:text-white`}>{t('shop.k031')}</button>
            </div>
          </section>
        )}

        <section className={panel}>
          <p className={label}>{t('shop.k032')}</p>
          {orders.length === 0 ? <p className="text-sm font-mono text-gray-500">{t('shop.k033')}</p> : (
            <ul className="divide-y divide-gray-800">
              {orders.map((o) => (
                <li key={o.orderId} className="py-2 flex items-center justify-between gap-2 text-[12px] font-mono">
                  <span className="text-gray-300">{new Date(o.createdAt).toLocaleString(uiLocale())}</span>
                  <span className="text-gray-400">{fmtCredits(o.creditCredits)} · {o.amountKrw.toLocaleString(uiLocale())}{t('shop.k022')}</span>
                  <span className={o.status === 'APPROVED' ? 'text-green-400' : 'text-gray-500'}>{statusLabel(o.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={panel}>
          <p className={label}>{t('shop.k034')}</p>
          {!credits || credits.history.length === 0 ? <p className="text-sm font-mono text-gray-500">{t('shop.k035')}</p> : (
            <ul className="divide-y divide-gray-800 max-h-64 overflow-y-auto custom-scrollbar">
              {credits.history.map((h, i) => (
                <li key={i} className="py-1.5 flex items-center justify-between gap-2 text-[12px] font-mono">
                  <span className="text-gray-500">{new Date(h.createdAt).toLocaleString(uiLocale())}</span>
                  <span className="text-gray-400 truncate">{h.memo || h.type}</span>
                  <span className={h.deltaCredits >= 0 ? 'text-green-400' : 'text-red-400'}>{h.deltaCredits >= 0 ? '+' : ''}{h.deltaCredits.toLocaleString('en-US')}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};

export default ShopScreen;
