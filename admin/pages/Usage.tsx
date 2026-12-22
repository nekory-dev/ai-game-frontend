import React from 'react';
import { api } from '../api';
import { Card, Empty, LoadError, PageHeader, Table, Td, fmtKrw, useAsync } from '../ui';

/** 사용량 현황: 이번 달 합계와 한도, 일별 사용량. 금액은 단가표로 환산한 추정치다. */
export function Usage() {
  const { data, error, loading, reload } = useAsync(() => api.usage(30), []);
  if (error && !data) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <p className="text-sm text-muted">불러오는 중…</p>;

  const ratio = data.monthLimitKrw > 0 ? data.monthKrw / data.monthLimitKrw : 0;
  const percent = Math.min(100, Math.round(ratio * 100));
  const bar = ratio >= 0.9 ? 'bg-bad' : ratio >= 0.7 ? 'bg-warn' : 'bg-ok';
  const peak = Math.max(1, ...data.days.map(d => d.playersKrw + d.adminKrw));

  return (
    <>
      <PageHeader title="사용량" description="모델 호출 비용의 추정치입니다. 실제 청구액과 다를 수 있습니다." />
      <div className="grid gap-4 md:grid-cols-3">
        <Card title="이번 달 (일반 사용자)" className="md:col-span-2">
          <div className="flex items-baseline justify-between">
            <p className="num text-2xl font-semibold">{fmtKrw(data.monthKrw)}</p>
            <p className="num text-sm text-muted">한도 {fmtKrw(data.monthLimitKrw)} · {percent}%</p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="월 한도 사용률">
            <div className={`h-full rounded-full ${bar}`} style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-3 text-xs text-muted">한도에 닿으면 새 대화가 모두 멈춥니다 (관리자 제외). 관리자 사용분은 합계에 넣지 않습니다.</p>
        </Card>
        <Card title="1인 일일 한도">
          <p className="num text-2xl font-semibold">{fmtKrw(data.dailyLimitKrw)}</p>
          <p className="mt-3 text-xs text-muted">한국 시간 0시에 초기화됩니다. 환율 {data.rate.toLocaleString('ko-KR')}원/USD 기준.</p>
        </Card>
      </div>

      <Card title="일별 사용량 (최근 30일)" className="mt-4">
        {data.days.length === 0 ? <Empty>아직 기록이 없습니다.</Empty> : (
          <Table head={['날짜', '일반 사용자', '관리자', '호출', '']}>
            {data.days.map(d => (
              <tr key={d.day}>
                <Td className="num whitespace-nowrap">{d.day}</Td>
                <Td className="num">{fmtKrw(d.playersKrw)}</Td>
                <Td className="num text-muted">{fmtKrw(d.adminKrw)}</Td>
                <Td className="num text-muted">{d.calls.toLocaleString('ko-KR')}회</Td>
                <Td className="w-1/3">
                  <div className="flex h-2 overflow-hidden rounded-full bg-sunken" aria-hidden>
                    <div className="h-full bg-accent" style={{ width: `${(d.playersKrw / peak) * 100}%` }} />
                    <div className="h-full bg-muted/50" style={{ width: `${(d.adminKrw / peak) * 100}%` }} />
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {loading && <p className="mt-2 text-xs text-muted">새로 고치는 중…</p>}
      </Card>
    </>
  );
}
