import React, { useState } from 'react';
import { api, AdminMe } from '../api';
import { Button, inputClass, messageOf } from '../ui';

/** 관리자 로그인 화면. 실패 이유는 서버가 구분하지 않으므로 같은 문구만 보여준다. */
export function Login({ onLogin }: { onLogin: (me: AdminMe) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /** [1] 로그인 요청 후 성공하면 상위로 관리자 정보 전달 */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api.login(email.trim(), password));
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-line bg-surface p-7 shadow-sm">
        <h1 className="text-lg font-semibold">관리자 로그인</h1>
        <p className="mt-1 text-sm text-muted">관리자 권한이 있는 계정으로 로그인하세요.</p>
        <div className="mt-6 space-y-4">
          <label className="block text-sm">
            <span className="mb-1 block font-medium">이메일</span>
            <input className={inputClass} type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">비밀번호</span>
            <input className={inputClass} type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
          </label>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-bad">{error}</p>}
        <Button type="submit" variant="primary" busy={busy} className="mt-6 w-full">로그인</Button>
      </form>
    </main>
  );
}
