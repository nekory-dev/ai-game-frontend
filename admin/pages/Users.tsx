import React, { useEffect, useState } from 'react';
import { api, MessageRow, SessionRow, UserRow } from '../api';
import { Badge, Button, Card, Confirm, Empty, LoadError, Modal, PageHeader, Table, Td, fmtDateTime, fmtKrw, inputClass, messageOf, useAsync, useToast } from '../ui';

/** 계정 목록: 검색, 비활성화와 복구, 게임 대화 열람 (열람은 사유가 감사 로그에 남는다). */
export function Users() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);
  const { data, error, reload } = useAsync(() => api.users(debounced), [debounced]);
  const toast = useToast();
  const [toggling, setToggling] = useState<UserRow | null>(null);
  const [viewing, setViewing] = useState<UserRow | null>(null);

  return (
    <>
      <PageHeader title="계정" description="비활성화한 계정은 이미 로그인한 세션도 즉시 차단됩니다. 관리자 계정은 비활성화할 수 없습니다." />
      <Card
        title={<input className={`${inputClass} !w-64`} type="search" placeholder="이메일 검색" aria-label="이메일 검색" value={query} onChange={e => setQuery(e.target.value)} />}
        action={<Button small variant="ghost" onClick={reload}>새로 고침</Button>}>
        {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? <Empty>일치하는 계정이 없습니다.</Empty> : (
          <Table head={['이메일', '가입일', '마지막 플레이', '오늘', '이번 달', '상태', '']}>
            {data.map(u => (
              <tr key={u.id}>
                <Td className="font-medium">{u.email} {u.role.toLowerCase() === 'admin' && <Badge tone="accent">관리자</Badge>}{u.nickname && <span className="mt-0.5 block text-xs font-normal text-muted">{u.nickname}#{u.tag}</span>}</Td>
                <Td className="num whitespace-nowrap text-muted">{fmtDateTime(u.createdAt)}</Td>
                <Td className="num whitespace-nowrap text-muted">{fmtDateTime(u.lastPlayedAt)}</Td>
                <Td className="num">{fmtKrw(u.todayKrw)}</Td>
                <Td className="num">{fmtKrw(u.monthKrw)}</Td>
                <Td>{u.disabled ? <Badge tone="bad">비활성</Badge> : !u.emailVerified ? <Badge tone="warn">미인증</Badge> : <Badge tone="ok">활성</Badge>}
                  {u.role.toLowerCase() !== 'admin' && !u.invited && <span className="ml-1"><Badge tone="warn">코드 미입력</Badge></span>}</Td>
                <Td className="whitespace-nowrap text-right">
                  <Button small onClick={() => setViewing(u)}>게임 보기</Button>
                  {u.role.toLowerCase() !== 'admin' && (
                    <Button small variant={u.disabled ? 'secondary' : 'danger'} className="ml-2" onClick={() => setToggling(u)}>{u.disabled ? '복구' : '비활성화'}</Button>
                  )}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {toggling && (
        <Confirm title={toggling.disabled ? '계정 복구' : '계정 비활성화'} danger={!toggling.disabled} confirmLabel={toggling.disabled ? '복구' : '비활성화'}
          body={toggling.disabled
            ? <p><strong>{toggling.email}</strong> 계정을 다시 사용할 수 있게 합니다.</p>
            : <p><strong>{toggling.email}</strong> 계정의 로그인과 모든 API 사용을 막습니다. 게임 데이터는 그대로 보존됩니다.</p>}
          onConfirm={async () => {
            try { await api.setDisabled(toggling.id, !toggling.disabled); toast('ok', toggling.disabled ? '계정을 복구했습니다.' : '계정을 비활성화했습니다.'); reload(); } catch (e) { toast('bad', messageOf(e)); throw e; }
          }}
          onClose={() => setToggling(null)} />
      )}
      {viewing && <Sessions user={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** 계정의 게임 목록을 보여주고, 사유를 입력하면 대화 원문을 연다. */
function Sessions({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const { data, error, reload } = useAsync(() => api.sessions(user.id), [user.id]);
  const [target, setTarget] = useState<SessionRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<MessageRow[] | null>(null);
  const toast = useToast();

  /** [1] 사유와 함께 대화 원문을 요청 (서버가 감사 로그를 남긴 뒤에만 응답) */
  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    try {
      setMessages(await api.messages(user.id, target.id, reason.trim()));
    } catch (err) {
      toast('bad', messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const slotLabel = (s: SessionRow) => (s.slot == null ? '진행 중' : `슬롯 ${s.slot}`);

  if (messages && target) {
    return (
      <Modal title={`${user.email} · ${slotLabel(target)} 대화`} wide onClose={() => { setMessages(null); setTarget(null); setReason(''); }}>
        <p className="mb-3 rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">가려지기 전의 원문입니다. 이 열람은 감사 로그에 기록되었습니다.</p>
        <ol className="space-y-3">
          {messages.map(m => (
            <li key={m.seq} className="rounded-lg border border-line bg-sunken px-4 py-3">
              <div className="mb-1 flex items-center justify-between text-xs text-muted">
                <span className="font-semibold">{m.role === 'user' ? '플레이어' : '진행'}</span>
                <span className="num">#{m.seq} · {fmtDateTime(m.createdAt)}</span>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>
            </li>
          ))}
        </ol>
      </Modal>
    );
  }

  if (target) {
    return (
      <Modal title="열람 사유" onClose={() => { setTarget(null); setReason(''); }}>
        <form onSubmit={open}>
          <p className="text-sm">플레이어의 대화 원문을 엽니다. <strong>열람 사유가 감사 로그에 기록됩니다.</strong></p>
          <label className="mt-4 block text-sm">
            <span className="mb-1 block font-medium">사유 (4자 이상)</span>
            <textarea className={inputClass} rows={3} required minLength={4} maxLength={200} value={reason} onChange={e => setReason(e.target.value)} placeholder="예: 신고 접수 확인" />
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <Button type="button" onClick={() => { setTarget(null); setReason(''); }}>취소</Button>
            <Button type="submit" variant="primary" busy={busy} disabled={reason.trim().length < 4}>열람</Button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal title={`${user.email} 의 게임`} onClose={onClose}>
      {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? <Empty>게임 기록이 없습니다.</Empty> : (
        <Table head={['구분', '턴', '마지막 갱신', '']}>
          {data.map(s => (
            <tr key={s.id}>
              <Td>{s.slot == null ? <Badge tone="accent">진행 중</Badge> : <Badge>슬롯 {s.slot}</Badge>}</Td>
              <Td className="num">{s.turnNo}</Td>
              <Td className="num whitespace-nowrap text-muted">{fmtDateTime(s.updatedAt)}</Td>
              <Td className="text-right"><Button small onClick={() => setTarget(s)}>대화 열람</Button></Td>
            </tr>
          ))}
        </Table>
      )}
    </Modal>
  );
}
