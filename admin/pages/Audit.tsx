import React, { useState } from 'react';
import { api } from '../api';
import { Badge, Button, Card, Empty, LoadError, PageHeader, Table, Td, fmtDateTime, useAsync } from '../ui';

const LABELS: Record<string, string> = {
  login: '로그인',
  'login.fail': '로그인 실패',
  'signup.approve': '가입 승인',
  'signup.reject': '가입 거절',
  'invite.issue': '초대 코드 발급',
  'invite.revoke': '초대 코드 폐기',
  'user.disable': '계정 비활성화',
  'user.enable': '계정 복구',
  'story.read': '대화 열람',
};

/** 감사 로그: 관리자 행위의 기록. 대화 열람은 사유만 남고 본문은 남지 않는다. */
export function Audit() {
  const [limit, setLimit] = useState(100);
  const { data, error, reload } = useAsync(() => api.audit(limit), [limit]);
  return (
    <>
      <PageHeader title="감사 로그" description="관리자 행위가 최신순으로 기록됩니다." />
      <Card title={`최근 ${limit}건`} action={
        <div className="flex items-center gap-2">
          <select aria-label="표시 개수" className="rounded-md border border-line bg-surface px-2 py-1 text-xs" value={limit} onChange={e => setLimit(Number(e.target.value))}>
            {[50, 100, 200].map(n => <option key={n} value={n}>{n}건</option>)}
          </select>
          <Button small variant="ghost" onClick={reload}>새로 고침</Button>
        </div>}>
        {error && !data ? <LoadError message={error} onRetry={reload} /> : !data ? <p className="text-sm text-muted">불러오는 중…</p> : data.length === 0 ? <Empty>기록이 없습니다.</Empty> : (
          <Table head={['시각', '관리자', '행위', '대상', '내용', 'IP']}>
            {data.map(a => (
              <tr key={a.id}>
                <Td className="num whitespace-nowrap text-muted">{fmtDateTime(a.createdAt)}</Td>
                <Td className="num">{a.adminUserId || '-'}</Td>
                <Td><Badge tone={a.action === 'login.fail' ? 'bad' : a.action === 'story.read' ? 'warn' : 'neutral'}>{LABELS[a.action] ?? a.action}</Badge></Td>
                <Td className="num whitespace-nowrap text-muted">{a.targetType ? `${a.targetType} ${a.targetId ?? ''}` : '-'}</Td>
                <Td className="max-w-[22rem] break-words text-muted">{a.detail ?? '-'}</Td>
                <Td className="num whitespace-nowrap text-muted">{a.ip ?? '-'}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
