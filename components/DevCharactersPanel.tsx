import React, { useEffect, useState } from 'react';
import { gameApi, DevCharacter } from '../api/gameApi';
import { t } from '../ui/textStore';

interface DevCharactersPanelProps {
  gameId: string;
}

/** 공개 설정 칸 (서버 응답의 칸 이름 그대로 표시, 프롬프트에 들어가는 순서) */
const PUBLIC_FIELDS = ['name', 'id', 'title', 'age', 'gender', 'tier', 'origin', 'job', 'relation', 'callSign', 'appearance', 'gear', 'personality', 'background'];

/** [1] 개발자 모드 인물 설정 뷰: 인물별 공개 설정과 AI 전용 비밀 설정을 나란히 보여준다 */
const DevCharactersPanel: React.FC<DevCharactersPanelProps> = ({ gameId }) => {
  const [list, setList] = useState<DevCharacter[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [tick, setTick] = useState(0);

  /** [2] 서버에서 인물 설정 조회 (비밀 설정이 있는 인물은 처음부터 펼침) */
  useEffect(() => {
    let cancelled = false;
    setState('loading');
    gameApi.devCharacters(gameId)
      .then(res => {
        if (cancelled) return;
        setList(res.characters);
        setOpen(Object.fromEntries(res.characters.map(c => [c.id, !!c.secretNote])));
        setState('ready');
      })
      .catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [gameId, tick]);

  return (
    <div className="animate-fade-in flex h-full flex-col gap-3 overflow-y-auto p-4 font-mono">
      <h3 className="orbitron flex items-center justify-between text-sm font-black tracking-widest text-cyan-400">
        <span>{t('dev.chars.title')}</span>
        <button onClick={() => setTick(n => n + 1)} className="orbitron rounded border border-cyan-900/50 px-2 py-0.5 text-[10px] text-cyan-300 hover:text-white">{t('dev.chars.refresh')}</button>
      </h3>
      {state === 'loading' && <p className="text-xs text-gray-400">{t('dev.chars.loading')}</p>}
      {state === 'error' && <p className="text-xs text-red-400">{t('dev.chars.error')}</p>}
      {state === 'ready' && list.map(c => (
        <section key={c.id} className="rounded border border-cyan-900/40 bg-black/40">
          <button onClick={() => setOpen(o => ({ ...o, [c.id]: !o[c.id] }))} className="flex w-full items-center justify-between px-3 py-2 text-left">
            <span className="text-xs font-bold text-cyan-200">{String(c.name)} <span className="text-gray-500">({c.id})</span></span>
            <span className={`orbitron text-[10px] ${c.secretNote ? 'text-yellow-400' : 'text-gray-500'}`}>
              {c.secretNote ? t('dev.chars.badge_secret') : t('dev.chars.no_secret')} {open[c.id] ? '▲' : '▼'}
            </span>
          </button>
          {open[c.id] && (
            <div className="grid gap-3 border-t border-cyan-900/30 p-3 md:grid-cols-2">
              <div>
                <h4 className="orbitron mb-1 text-[10px] tracking-widest text-green-400">{t('dev.chars.public')}</h4>
                <dl className="space-y-1 text-[11px] leading-relaxed text-gray-300">
                  {PUBLIC_FIELDS.filter(f => String(c[f] ?? '') !== '').map(f => (
                    <div key={f}><dt className="inline text-gray-500">{f}: </dt><dd className="inline whitespace-pre-wrap">{String(c[f])}</dd></div>
                  ))}
                  {c.look && <div><dt className="inline text-gray-500">look: </dt><dd className="inline">{JSON.stringify(c.look)}</dd></div>}
                  {c.ageNote && <div><dt className="inline text-gray-500">ageNote: </dt><dd className="inline">{c.ageNote}</dd></div>}
                </dl>
              </div>
              <div>
                <h4 className="orbitron mb-1 text-[10px] tracking-widest text-yellow-400">{t('dev.chars.secret')}</h4>
                {c.secretNote
                  ? (<>
                      <p className="whitespace-pre-wrap rounded border border-yellow-900/40 bg-yellow-950/10 p-2 text-[11px] leading-relaxed text-yellow-100">{c.secretNote}</p>
                      {c.secretInPrompt && <p className="mt-1 text-[10px] text-green-400">✓ {t('dev.chars.in_prompt')}</p>}
                    </>)
                  : <p className="text-[11px] text-gray-500">{t('dev.chars.no_secret')}</p>}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

export default DevCharactersPanel;
