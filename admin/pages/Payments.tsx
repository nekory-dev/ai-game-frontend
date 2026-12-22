import React, { useState } from 'react';
import { OrderRow, UserCredits, api } from '../api';
import { Badge, Button, Card, Empty, Field, LoadError, Modal, PageHeader, Table, Td, fmtDateTime, fmtKrw, inputClass, messageOf, useAsync, useToast } from '../ui';

const STATUSES = ['', 'CREATED', 'APPROVED', 'FAILED', 'EXPIRED', 'REFUNDED', 'PARTIAL_REFUNDED'];
const LABEL: Record<string, string> = { '': '전체', CREATED: '대기', APPROVED: '완료', FAILED: '실패', EXPIRED: '만료', REFUNDED: '환불', PARTIAL_REFUNDED: '부분 환불' };
const TONE: Record<string, 'neutral' | 'ok' | 'warn' | 'bad' | 'accent'> = { APPROVED: 'ok', CREATED: 'warn', FAILED: 'bad', EXPIRED: 'neutral', REFUNDED: 'accent', PARTIAL_REFUNDED: 'accent' };

const fmtCredits = (n: number) => `€$ ${n.toLocaleString('en-US')}`;

/** 결제 주문 목록과 환불, 계정별 크레딧 조회와 수동 지급. 환불과 지급은 감사 로그에 남는다. */
export function Payments() {
  const [status, setStatus] = useState('');
  const { data, error, reload } = useAsync(() => api.payments(status), [status]);
  const [refunding, setRefunding] = useState<OrderRow | null>(null);

  return (
    <>
      <PageHeader title="결제와 크레딧" description="환불은 크레딧을 먼저 회수한 뒤 결제사에 취소를 요청합니다. 이미 쓴 크레딧이 있으면 환불할 수 없습니다." />
      <Card
        title={<select className={`${inputClass} !w-40`} aria-label="상태" value={status} onChange={e => setStatus(e.target.value)}>
          {STATUSES.map(s => <option key={s} value={s}>{LABEL[s]}</option>)}</select>}
        action={<Button small variant="ghost" onClick={reload}>새로 고침</Button>}>
        {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? <Empty>결제 내역이 없습니다.</Empty> : (
          <Table head={['일시', '계정 ID', '상품', '금액', '크레딧', '상태', '결제사', '']}>
            {data.map(o => (
              <tr key={o.orderId}>
                <Td className="num whitespace-nowrap text-muted">{fmtDateTime(o.createdAt)}</Td>
                <Td className="num">{o.userId}</Td>
                <Td>{o.productName}</Td>
                <Td className="num">{fmtKrw(o.amountKrw)}</Td>
                <Td className="num">{fmtCredits(o.creditCredits)}</Td>
                <Td><Badge tone={TONE[o.status] ?? 'neutral'}>{LABEL[o.status] ?? o.status}</Badge></Td>
                <Td className="text-muted">{o.provider}</Td>
                <Td className="whitespace-nowrap text-right">
                  {(o.status === 'APPROVED' || o.status === 'PARTIAL_REFUNDED') && <Button small variant="danger" onClick={() => setRefunding(o)}>환불</Button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <div className="mt-6"><CreditsTool /></div>
      {refunding && <RefundModal order={refunding} onClose={() => setRefunding(null)} onDone={reload} />}
    </>
  );
}

/** 환불 금액과 사유를 입력받아 환불을 요청한다. */
function RefundModal({ order, onClose, onDone }: { order: OrderRow; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(String(order.amountKrw));
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  /** [1] 환불 요청 (서버가 감사 로그를 먼저 남긴다) */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api.refund(order.orderId, Number(amount), reason.trim());
      toast('ok', `${fmtKrw(r.amountKrw)} 환불, ${fmtCredits(r.creditsClawed)} 회수했습니다.`);
      onDone();
      onClose();
    } catch (err) {
      toast('bad', messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="환불" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm">계정 <strong>{order.userId}</strong> · {order.productName} · 결제 {fmtKrw(order.amountKrw)}</p>
        <Field label="환불 금액 (원)" hint="부분 환불은 비율만큼 크레딧을 회수하고, 남은 금액 전부를 환불하면 지급했던 크레딧을 모두 회수합니다.">
          <input className={inputClass} type="number" min={1} max={order.amountKrw} required value={amount} onChange={e => setAmount(e.target.value)} />
        </Field>
        <Field label="사유 (선택)">
          <input className={inputClass} maxLength={200} value={reason} onChange={e => setReason(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>취소</Button>
          <Button type="submit" variant="danger" busy={busy}>환불</Button>
        </div>
      </form>
    </Modal>
  );
}

/** 계정 ID 로 크레딧 잔액과 원장을 조회하고, 크레딧을 수동으로 지급한다. */
function CreditsTool() {
  const [userId, setUserId] = useState('');
  const [view, setView] = useState<UserCredits | null>(null);
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  /** [1] 계정의 크레딧 잔액과 원장 조회 */
  const lookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try {
      setView(await api.userCredits(Number(userId)));
    } catch (err) {
      setView(null);
      toast('bad', messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  /** [2] 크레딧 수동 지급 (감사 로그 기록) */
  const grant = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setView(await api.grantCredits(Number(userId), Number(amount), memo.trim()));
      toast('ok', `${fmtCredits(Number(amount))} 을 지급했습니다.`);
      setAmount('');
      setMemo('');
    } catch (err) {
      toast('bad', messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="계정 크레딧 조회와 지급">
      <form onSubmit={lookup} className="flex flex-wrap items-end gap-2">
        <div className="w-40"><Field label="계정 ID"><input className={inputClass} type="number" min={1} required value={userId} onChange={e => setUserId(e.target.value)} /></Field></div>
        <Button type="submit" busy={busy}>조회</Button>
      </form>
      {view && (
        <div className="mt-5">
          <p className="text-sm">계정 <strong>{view.userId}</strong> 잔액 <strong className="num">{fmtCredits(view.balance)}</strong></p>
          <form onSubmit={grant} className="mt-3 flex flex-wrap items-end gap-2">
            <div className="w-40"><Field label="지급 크레딧"><input className={inputClass} type="number" min={1} max={100000000} required value={amount} onChange={e => setAmount(e.target.value)} /></Field></div>
            <div className="min-w-48 flex-1"><Field label="메모"><input className={inputClass} maxLength={200} value={memo} onChange={e => setMemo(e.target.value)} /></Field></div>
            <Button type="submit" variant="primary" busy={busy}>지급</Button>
          </form>
          <div className="mt-4">
            {view.ledger.length === 0 ? <Empty>원장이 비어 있습니다.</Empty> : (
              <Table head={['일시', '구분', '증감', '잔액', '메모']}>
                {view.ledger.map(l => (
                  <tr key={l.id}>
                    <Td className="num whitespace-nowrap text-muted">{fmtDateTime(l.createdAt)}</Td>
                    <Td><Badge>{l.type}</Badge></Td>
                    <Td className={`num ${l.deltaCredits >= 0 ? 'text-ok' : 'text-bad'}`}>{l.deltaCredits >= 0 ? '+' : ''}{l.deltaCredits.toLocaleString('en-US')}</Td>
                    <Td className="num">{l.balanceAfter.toLocaleString('en-US')}</Td>
                    <Td className="text-muted">{l.memo}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
