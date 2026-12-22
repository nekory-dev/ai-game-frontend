import React, { useCallback, useEffect, useState } from 'react';
import { AdminMe, UNAUTHORIZED_EVENT, api } from './api';
import { Button, ToastProvider, useToast } from './ui';
import { Audit } from './pages/Audit';
import { Invites } from './pages/Invites';
import { Login } from './pages/Login';
import { Payments } from './pages/Payments';
import { Requests } from './pages/Requests';
import { Usage } from './pages/Usage';
import { Users } from './pages/Users';

const PAGES = [
  { key: 'usage', label: '사용량', view: Usage },
  { key: 'requests', label: '가입 신청', view: Requests },
  { key: 'invites', label: '초대 코드', view: Invites },
  { key: 'users', label: '계정', view: Users },
  { key: 'payments', label: '결제와 크레딧', view: Payments },
  { key: 'audit', label: '감사 로그', view: Audit },
] as const;

/** [1] 주소의 #/페이지 에서 현재 페이지 키를 읽는 훅 (없거나 모르면 첫 페이지) */
function usePage() {
  const read = () => PAGES.find(p => p.key === window.location.hash.replace(/^#\/?/, ''))?.key ?? PAGES[0].key;
  const [page, setPage] = useState<string>(read);
  useEffect(() => {
    const onHash = () => setPage(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return page;
}

/** 관리자 화면 최상위: 세션 확인 후 로그인 화면 또는 본 화면을 보여준다. */
export function App() {
  return <ToastProvider><Shell /></ToastProvider>;
}

function Shell() {
  const [me, setMe] = useState<AdminMe | null | undefined>(undefined);
  const page = usePage();
  const toast = useToast();

  // 첫 진입에서 세션 확인: 실패(401 포함)하면 로그인 화면
  useEffect(() => { api.me().then(setMe).catch(() => setMe(null)); }, []);

  // 요청 중 세션이 끝나면 로그인 화면으로 되돌림
  useEffect(() => {
    const onExpired = () => { setMe(prev => { if (prev) toast('bad', '세션이 만료되었습니다. 다시 로그인하세요.'); return null; }); };
    window.addEventListener(UNAUTHORIZED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onExpired);
  }, [toast]);

  /** [2] 로그아웃 요청 후 로그인 화면으로 (요청이 실패해도 화면은 로그아웃 상태로) */
  const logout = useCallback(async () => {
    try { await api.logout(); } finally { setMe(null); }
  }, []);

  if (me === undefined) return <p className="p-8 text-sm text-muted">불러오는 중…</p>;
  if (me === null) return <Login onLogin={setMe} />;

  const View = (PAGES.find(p => p.key === page) ?? PAGES[0]).view;
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-line bg-surface md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center justify-between px-5 py-4 md:block">
          <p className="text-sm font-semibold">관리자</p>
          <p className="hidden truncate text-xs text-muted md:mt-1 md:block" title={me.email}>{me.email}</p>
          <Button small variant="ghost" className="md:hidden" onClick={logout}>로그아웃</Button>
        </div>
        <nav aria-label="관리 메뉴" className="flex gap-1 overflow-x-auto px-3 pb-3 md:block md:space-y-1 md:pb-0">
          {PAGES.map(p => (
            <a key={p.key} href={`#/${p.key}`} aria-current={page === p.key ? 'page' : undefined}
              className={`block whitespace-nowrap rounded-md px-3 py-2 text-sm ${page === p.key ? 'bg-accent/15 font-semibold text-accent' : 'text-muted hover:bg-sunken hover:text-ink'}`}>{p.label}</a>
          ))}
        </nav>
        <div className="hidden px-3 pt-4 md:block"><Button small variant="ghost" className="w-full justify-start" onClick={logout}>로그아웃</Button></div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8"><div className="mx-auto max-w-5xl"><View /></div></main>
    </div>
  );
}
