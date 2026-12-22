import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AdminApiError } from './api';

/** 관리자 화면 공용 구성 요소: 버튼, 카드, 배지, 모달, 알림, 비동기 로딩 훅, 표기 도우미. */

// ---- 표기 도우미 ----

const dateTime = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
const dateOnly = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

/** [1] epoch ms 를 한국 시간 "2026. 10. 08. 15:30" 형태로 표기 (없으면 "-") */
export const fmtDateTime = (ms: number | null | undefined) => (ms == null ? '-' : dateTime.format(new Date(ms)));

/** [2] epoch ms 를 한국 시간 날짜로 표기 (없으면 "-") */
export const fmtDate = (ms: number | null | undefined) => (ms == null ? '-' : dateOnly.format(new Date(ms)));

/** [3] 원 단위 금액 표기 */
export const fmtKrw = (n: number) => `${n.toLocaleString('ko-KR')}원`;

/** [4] 예외에서 사용자에게 보여줄 메시지 추출 */
export const messageOf = (e: unknown) => (e instanceof AdminApiError ? e.message : e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.');

// ---- 비동기 로딩 ----

/**
 * [5] 목록 같은 읽기 요청을 불러오고 다시 불러오는 훅
 *
 * deps 가 바뀌면 다시 불러오고, 불러오는 동안에는 이전 데이터를 유지해 화면이 깜빡이지 않게 한다.
 */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(s => ({ ...s, loading: true, error: undefined }));
    loader()
      .then(data => alive && setState({ data, loading: false }))
      .catch(e => alive && setState(s => ({ ...s, error: messageOf(e), loading: false })));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: useCallback(() => setTick(t => t + 1), []) };
}

// ---- 알림 ----

type Tone = 'ok' | 'bad';
interface Toast { id: number; tone: Tone; text: string }
const ToastContext = createContext<(tone: Tone, text: string) => void>(() => {});

/** [6] 알림 표시 함수를 꺼내는 훅 */
export const useToast = () => useContext(ToastContext);

/** [7] 알림 제공자: 오른쪽 아래에 4초 동안 표시 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const push = useCallback((tone: Tone, text: string) => {
    const id = next.current++;
    setToasts(t => [...t, { id, tone, text }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} role="status"
            className={`rounded-lg border px-4 py-3 text-sm shadow-lg ${t.tone === 'ok' ? 'border-ok/40 bg-surface text-ink' : 'border-bad/50 bg-surface text-ink'}`}>
            <span className={t.tone === 'ok' ? 'text-ok' : 'text-bad'}>{t.tone === 'ok' ? '완료  ' : '오류  '}</span>{t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

// ---- 기본 요소 ----

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:opacity-90',
  secondary: 'border border-line bg-surface text-ink hover:bg-sunken',
  danger: 'border border-bad/50 bg-surface text-bad hover:bg-bad/10',
  ghost: 'text-muted hover:bg-sunken hover:text-ink',
};

/** [8] 버튼. 진행 중(busy)이면 눌리지 않고 문구가 바뀐다. */
export function Button({ variant = 'secondary', busy, small, className = '', children, ...rest }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean; small?: boolean }) {
  return (
    <button {...rest} disabled={rest.disabled || busy}
      className={`inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${small ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-2 text-sm'} ${variants[variant]} ${className}`}>
      {busy ? '처리 중…' : children}
    </button>
  );
}

/** [9] 제목이 있는 카드 */
export function Card({ title, action, children, className = '' }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-line bg-surface ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const tones = {
  neutral: 'bg-sunken text-muted',
  ok: 'bg-ok/15 text-ok',
  warn: 'bg-warn/15 text-warn',
  bad: 'bg-bad/15 text-bad',
  accent: 'bg-accent/15 text-accent',
};

/** [10] 상태 배지 */
export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof tones; children: React.ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

/** [11] 페이지 제목과 설명 */
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** [12] 목록이 비었을 때 안내 */
export const Empty = ({ children }: { children: React.ReactNode }) => <p className="px-2 py-10 text-center text-sm text-muted">{children}</p>;

/** [13] 불러오기 실패 안내와 다시 시도 */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-bad/40 bg-bad/10 px-4 py-3 text-sm">
      <span className="text-bad">{message}</span>
      <Button small onClick={onRetry}>다시 시도</Button>
    </div>
  );
}

/** [14] 표 래퍼: 좁은 화면에서는 가로 스크롤 */
export function Table({ head, children }: { head: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            {head.map((h, i) => <th key={i} className="whitespace-nowrap px-3 py-2.5 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className = '' }: { children?: React.ReactNode; className?: string }) => <td className={`px-3 py-3 align-middle ${className}`}>{children}</td>;

// ---- 모달 ----

/**
 * [15] 모달: ESC 와 바깥 클릭으로 닫히고, 열리면 첫 입력이나 버튼에 포커스를 둔다.
 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const body = useRef<HTMLDivElement>(null);
  // 호출하는 쪽이 매 렌더마다 새 onClose 를 넘겨도 효과가 다시 실행되지 않도록 최신 값만 보관
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  // 처음 열릴 때만 본문의 첫 입력 요소로 포커스 (헤더의 닫기 버튼이 아니라) — 다시 그릴 때마다 옮기면 입력 중 포커스를 뺏는다
  useEffect(() => {
    body.current?.querySelector<HTMLElement>('textarea, input, select, button')?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`flex max-h-[88vh] w-full flex-col rounded-xl border border-line bg-surface shadow-xl ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <button onClick={onClose} aria-label="닫기" className="rounded p-1 text-muted hover:bg-sunken hover:text-ink">✕</button>
        </header>
        <div ref={body} className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

/** [16] 확인 대화상자: 되돌리기 어려운 동작 전에 한 번 더 묻는다. */
export function Confirm({ title, body, confirmLabel, danger, onConfirm, onClose }:
  { title: string; body: React.ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose}>
      <div className="text-sm text-ink">{body}</div>
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>취소</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={run}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

/** [17] 클립보드 복사 버튼 (복사하면 잠깐 "복사됨" 표시) */
export function CopyButton({ text, label = '복사' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button small onClick={async () => {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    }}>{done ? '복사됨' : label}</Button>
  );
}

/** [18] 입력 필드 (라벨 포함) */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass = 'w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent';
