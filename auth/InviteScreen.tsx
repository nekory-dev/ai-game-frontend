import React, { useState } from 'react';
import { api } from '../api/client';
import { useText } from '../ui/textStore';
import InviteCodeInput from './InviteCodeInput';

interface Props {
  /** 로그인한 계정의 이메일 (코드 요청 안내에 표시) */
  email: string;
  /** 코드 입력에 성공했을 때 (게임에 들어갈 준비가 됨) */
  onRedeemed: () => void;
  /** 로그아웃 */
  onLogout: () => void;
}

/**
 * [1] 초대 코드 입력 화면
 *
 * 로그인은 되었지만 초대 코드를 입력하지 않은 계정에게만 보인다. 관리자가 만든 코드를 입력하면 게임에 들어갈 수 있고,
 * 코드가 없으면 관리자에게 코드를 요청할 수 있다 (승인되면 이 계정의 이메일로 코드가 발송됨).
 */
const InviteScreen: React.FC<Props> = ({ email, onRedeemed, onLogout }) => {
  const { t } = useText();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [requested, setRequested] = useState(false);

  /** [2] 코드 제출: 맞으면 입장, 틀리면 서버 문구를 그대로 안내 (이유는 서버가 구분하지 않음) */
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('POST', '/api/auth/redeem-invite', { code: code.trim() });
      onRedeemed();
    } catch (err: any) {
      setError(err.message || t('common.requestFailed'));
    } finally {
      setBusy(false);
    }
  };

  /** [3] 관리자에게 코드 요청 (메모는 선택) */
  const requestCode = async () => {
    setError('');
    setBusy(true);
    try {
      await api('POST', '/api/auth/invite-request', { note: note.trim() });
      setRequested(true);
    } catch (err: any) {
      setError(err.message || t('common.requestFailed'));
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full bg-black border border-[#00f3ff]/40 focus:border-[#00f3ff] outline-none px-4 py-3 text-sm text-gray-200 font-mono tracking-wider placeholder-gray-600 transition-colors';
  const button = 'py-4 bg-black border border-[#00f3ff]/50 hover:border-[#00f3ff] hover:shadow-[0_0_20px_rgba(0,243,255,0.3)] text-[#00f3ff] transition-all orbitron font-black text-lg tracking-[0.2em] uppercase disabled:opacity-50';

  return (
    <div className="h-full w-full flex items-center justify-center bg-black px-6">
      <form onSubmit={submit} className="w-full max-w-sm flex flex-col gap-4 border p-6 shadow-[0_0_40px_rgba(0,243,255,0.12)] border-[#00f3ff]/30">
        <div className="h-px w-full bg-[#00f3ff]/70" />
        <span className="self-center orbitron text-[10px] font-black tracking-[0.3em] border px-3 py-1 uppercase text-[#00f3ff] border-[#00f3ff]/60 bg-[#00f3ff]/10">{t('invite.tag')}</span>
        <h1 className="orbitron font-black text-2xl tracking-[0.2em] text-center mb-2 text-[#00f3ff]">{t('invite.title')}</h1>
        <p className="text-[11px] text-gray-400 font-mono text-center leading-relaxed">
          {t('invite.description.line1')}<br />{t('invite.description.line2')}
        </p>
        <p className="orbitron text-[10px] tracking-[0.2em] text-gray-500 text-center break-all">{email}</p>
        <InviteCodeInput onChange={setCode} disabled={busy} />
        {error && <p className="text-[11px] text-red-400 font-mono text-center">{error}</p>}
        <button type="submit" disabled={busy || code.trim().length === 0} className={button}>{busy ? '...' : t('invite.submit')}</button>

        {requested ? (
          <p className="text-[11px] text-green-400 font-mono text-center leading-relaxed">
            {t('invite.requested')}
          </p>
        ) : asking ? (
          <div className="flex flex-col gap-2">
            <input className={input} type="text" maxLength={200} placeholder={t('invite.placeholder.note')} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" onClick={requestCode} disabled={busy} className="orbitron text-[10px] tracking-[0.3em] text-[#00f3ff] hover:text-white uppercase disabled:opacity-50">
              {t('invite.request.send')}
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className="orbitron text-[10px] tracking-[0.3em] text-gray-400 hover:text-white uppercase">
            {t('invite.ask.prompt')}<span className="text-[#00f3ff]">{t('invite.ask.action')}</span>
          </button>
        )}
        <button type="button" onClick={onLogout} className="orbitron text-[10px] tracking-[0.3em] text-gray-500 hover:text-white uppercase">{t('invite.logout')}</button>
      </form>
    </div>
  );
};

export default InviteScreen;
