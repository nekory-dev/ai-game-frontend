import React, { useState } from 'react';
import { api, InviteRow, IssuedInvite } from '../api';
import { Badge, Button, Card, Confirm, CopyButton, Empty, Field, LoadError, PageHeader, Table, Td, fmtDate, inputClass, messageOf, useAsync, useToast } from '../ui';

const stateBadge = (s: InviteRow['state']) =>
  s === 'active' ? <Badge tone="ok">사용 가능</Badge> : s === 'used' ? <Badge>소진</Badge> : s === 'expired' ? <Badge tone="warn">만료</Badge> : <Badge tone="bad">폐기</Badge>;

/** 초대 코드: 직접 발급하고 목록을 관리한다. 코드 원문은 발급 직후 한 번만 보인다. */
export function Invites() {
  const { data, error, reload } = useAsync(() => api.invites(), []);
  const toast = useToast();
  const [note, setNote] = useState('');
  const [email, setEmail] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [ttlDays, setTtlDays] = useState('14');
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedInvite | null>(null);
  const [revoking, setRevoking] = useState<InviteRow | null>(null);

  /** [1] 입력값으로 코드를 발급하고, 원문을 화면에 한 번 보여준 뒤 입력을 비움 */
  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.issueInvite({ note: note.trim() || undefined, email: email.trim() || undefined, maxUses: Number(maxUses), ttlDays: Number(ttlDays) });
      setIssued(res);
      setNote('');
      setEmail('');
      reload();
    } catch (err) {
      toast('bad', messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="초대 코드" description="코드는 해시로만 저장되어 발급 직후가 아니면 다시 볼 수 없습니다. 신청 승인으로 만든 코드도 이 목록에 나타납니다." />

      {issued && (
        <Card title="새 초대 코드" className="mb-4 border-accent/50">
          <p className="num select-all break-all rounded-lg bg-sunken px-4 py-3 text-center font-mono text-xl tracking-wider">{issued.code}</p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-warn">이 화면을 닫으면 코드를 다시 볼 수 없습니다. 지금 복사해서 전달하세요.{issued.expiresAt ? ` (${fmtDate(issued.expiresAt)}까지 유효)` : ''}</p>
            <div className="flex gap-2"><CopyButton text={issued.code} label="코드 복사" /><Button small variant="ghost" onClick={() => setIssued(null)}>닫기</Button></div>
          </div>
        </Card>
      )}

      <Card title="코드 발급" className="mb-4">
        <form onSubmit={issue} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_2fr_1fr_1fr_auto] lg:items-end">
          <Field label="메모" hint="누구에게 주는 코드인지"><input className={inputClass} maxLength={100} value={note} onChange={e => setNote(e.target.value)} placeholder="예: 친구 아무개" /></Field>
          <Field label="대상 이메일 (선택)" hint="지정하면 그 이메일만 사용"><input className={inputClass} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="비워 두면 누구나" /></Field>
          <Field label="사용 횟수"><input className={inputClass} type="number" min={1} max={100} required value={maxUses} onChange={e => setMaxUses(e.target.value)} /></Field>
          <Field label="유효 일수"><input className={inputClass} type="number" min={1} max={365} required value={ttlDays} onChange={e => setTtlDays(e.target.value)} /></Field>
          <Button type="submit" variant="primary" busy={busy}>발급</Button>
        </form>
      </Card>

      <Card title="발급 목록" action={<Button small variant="ghost" onClick={reload}>새로 고침</Button>}>
        {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? <Empty>발급한 코드가 없습니다.</Empty> : (
          <Table head={['메모', '대상 이메일', '사용', '만료일', '발급일', '상태', '']}>
            {data.map(c => (
              <tr key={c.id}>
                <Td className="max-w-[14rem] truncate">{c.note || '-'}</Td>
                <Td className="text-muted">{c.email ?? '누구나'}</Td>
                <Td className="num">{c.usedCount} / {c.maxUses}</Td>
                <Td className="num whitespace-nowrap text-muted">{c.expiresAt ? fmtDate(c.expiresAt) : '없음'}</Td>
                <Td className="num whitespace-nowrap text-muted">{fmtDate(c.createdAt)}</Td>
                <Td>{stateBadge(c.state)}</Td>
                <Td className="text-right">{c.state === 'active' && <Button small variant="danger" onClick={() => setRevoking(c)}>폐기</Button>}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {revoking && (
        <Confirm title="초대 코드 폐기" danger confirmLabel="폐기"
          body={<p>이 코드를 폐기하면 더 이상 가입에 쓸 수 없습니다. 이미 가입한 계정에는 영향이 없습니다.<br /><span className="text-muted">메모: {revoking.note || '-'}</span></p>}
          onConfirm={async () => {
            try { await api.revokeInvite(revoking.id); toast('ok', '코드를 폐기했습니다.'); reload(); } catch (e) { toast('bad', messageOf(e)); throw e; }
          }}
          onClose={() => setRevoking(null)} />
      )}
    </>
  );
}
