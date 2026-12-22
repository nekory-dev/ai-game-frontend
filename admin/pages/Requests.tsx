import React, { useState } from 'react';
import { api, RequestRow } from '../api';
import { Badge, Button, Card, Confirm, Empty, LoadError, PageHeader, Table, Td, fmtDateTime, messageOf, useAsync, useToast } from '../ui';

const TABS: { key: RequestRow['status']; label: string }[] = [
  { key: 'pending', label: '대기' },
  { key: 'approved', label: '승인' },
  { key: 'rejected', label: '거절' },
];

const statusBadge = (s: RequestRow['status']) =>
  s === 'approved' ? <Badge tone="ok">승인</Badge> : s === 'rejected' ? <Badge tone="bad">거절</Badge> : <Badge tone="warn">대기</Badge>;

/** 가입 신청 목록: 승인하면 그 이메일에 묶인 초대 코드가 메일로 발송되고, 거절은 메일을 보내지 않는다. */
export function Requests() {
  const [status, setStatus] = useState<RequestRow['status']>('pending');
  const { data, error, reload } = useAsync(() => api.requests(status), [status]);
  const [asking, setAsking] = useState<{ row: RequestRow; kind: 'approve' | 'reject' } | null>(null);
  const toast = useToast();

  /** [1] 확인 후 승인 또는 거절을 실행하고 알림을 띄운 뒤 목록을 새로 고침 */
  const decide = async () => {
    if (!asking) return;
    const { row, kind } = asking;
    try {
      if (kind === 'approve') {
        await api.approve(row.id);
        toast('ok', `${row.email} 로 초대 코드를 보냈습니다.`);
      } else {
        await api.reject(row.id);
        toast('ok', `${row.email} 신청을 거절했습니다.`);
      }
      reload();
    } catch (e) {
      toast('bad', messageOf(e));
      throw e;
    }
  };

  return (
    <>
      <PageHeader title="가입 신청" description="승인하면 신청한 이메일로만 쓸 수 있는 1회용 초대 코드가 메일로 발송됩니다." />
      <Card
        title={<div className="flex gap-1" role="tablist">
          {TABS.map(t => (
            <button key={t.key} role="tab" aria-selected={status === t.key} onClick={() => setStatus(t.key)}
              className={`rounded-md px-3 py-1 text-sm ${status === t.key ? 'bg-accent/15 font-semibold text-accent' : 'text-muted hover:bg-sunken'}`}>{t.label}</button>
          ))}
        </div>}
        action={<Button small variant="ghost" onClick={reload}>새로 고침</Button>}>
        {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? (
          <Empty>{status === 'pending' ? '대기 중인 신청이 없습니다.' : '해당하는 신청이 없습니다.'}</Empty>
        ) : (
          <Table head={['이메일', '메모', '신청일', '상태', '']}>
            {data.map(r => (
              <tr key={r.id}>
                <Td className="font-medium">{r.email}</Td>
                <Td className="max-w-[16rem] truncate text-muted" >{r.note || '-'}</Td>
                <Td className="num whitespace-nowrap text-muted">{fmtDateTime(r.createdAt)}</Td>
                <Td>{statusBadge(r.status)}</Td>
                <Td className="whitespace-nowrap text-right">
                  {r.status !== 'approved' && <Button small variant="primary" onClick={() => setAsking({ row: r, kind: 'approve' })}>승인</Button>}
                  {r.status === 'pending' && <Button small className="ml-2" onClick={() => setAsking({ row: r, kind: 'reject' })}>거절</Button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {asking && (
        <Confirm
          title={asking.kind === 'approve' ? '가입 신청 승인' : '가입 신청 거절'}
          danger={asking.kind === 'reject'}
          confirmLabel={asking.kind === 'approve' ? '승인하고 메일 보내기' : '거절'}
          body={asking.kind === 'approve'
            ? <p><strong>{asking.row.email}</strong> 로 초대 코드가 발송됩니다. 메일 발송에 실패하면 승인은 취소됩니다.</p>
            : <p><strong>{asking.row.email}</strong> 의 신청을 거절합니다. 상대에게는 메일이 가지 않으며, 같은 이메일로 다시 신청할 수 있습니다.</p>}
          onConfirm={decide} onClose={() => setAsking(null)} />
      )}
    </>
  );
}
