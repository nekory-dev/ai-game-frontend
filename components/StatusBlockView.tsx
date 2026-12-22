import React from 'react';
import { t } from '../ui/textStore';
import { StatusBlock } from '../types';

interface StatusBlockViewProps {
  block: StatusBlock;
  /** 대사 강조와 서버 토큰(글리치) 처리를 거친 텍스트 렌더러 */
  renderText: (text: string, ignoreTierBlur?: boolean) => React.ReactNode;
  /** Rowan 호감도 299 의 비밀 메일 아이콘 */
  secretMail: React.ReactNode;
}

/** [1] 서버가 구조화해 내려준 상태 블록(등장인물 스캔, 호감도 변화, 신경 링크 상태) 표시 */
const StatusBlockView: React.FC<StatusBlockViewProps> = ({ block, renderText, secretMail }) => {
  const { registry, relationships, neuralLink: n, unparsed } = block;
  return (
    <div>
      <div className="mt-6 mb-2 flex items-center gap-2">
        <div className="h-[1px] flex-grow bg-yellow-900/30"></div>
        <div className="text-[10px] text-yellow-500 font-bold orbitron tracking-[0.2em] flex items-center gap-1.5 uppercase">
          <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>{t('chat.k002')}
        </div>
        <div className="h-[1px] w-4 bg-yellow-900/30"></div>
      </div>
      {registry.map((r, i) => (
        <div key={i} className="text-[12px] font-mono text-yellow-300/80 ml-2 py-0.5 border-l border-yellow-900/50 pl-3 my-1 bg-yellow-950/5">
          {renderText(`${r.name} / ${r.age} / ${r.gender} / ${r.tier} / ${r.specialty}`)}
        </div>
      ))}

      {relationships && (
        <>
          <div className="mt-6 mb-2 flex items-center gap-2">
            <div className="h-[1px] flex-grow bg-pink-900/30"></div>
            <div className="text-[10px] text-pink-500 font-bold orbitron tracking-[0.2em] flex items-center gap-1.5 uppercase">
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>{t('chat.k003')}
            </div>
            <div className="h-[1px] w-4 bg-pink-900/30"></div>
          </div>
          {relationships.length === 0 ? (
            <div className="text-[12px] font-mono text-pink-300/80 ml-2 py-0.5 border-l border-pink-900/50 pl-3 my-1 bg-pink-950/5 flex items-center flex-wrap">
              {t('chat.block.noChange')}
            </div>
          ) : relationships.map((r, i) => (
            <div key={i} className="text-[12px] font-mono text-pink-300/80 ml-2 py-0.5 border-l border-pink-900/50 pl-3 my-1 bg-pink-950/5 flex items-center flex-wrap">
              {renderText(`${r.name} / ${r.affinity}%${r.from !== undefined && r.to !== undefined ? t('chat.block.change', { from: r.from, to: r.to }) : ''}`, true)}
              {r.rowanSecret && secretMail}
            </div>
          ))}
        </>
      )}

      {n && (
        <>
          <div className="text-[11px] mt-4 text-cyan-400 font-bold opacity-60 border-t border-cyan-900/20 pt-2">{t('chat.block.neuralHeader')}</div>
          {n.tier !== undefined && (
            <div className="text-[11px] mt-2 text-cyan-400 font-bold opacity-60 border-t border-cyan-900/20 pt-2">
              {renderText(t('chat.block.state', { tier: n.tier, vitality: n.vitality ?? '', stability: n.neuralStability ?? '' }))}
            </div>
          )}
          {n.cyberware !== undefined && (
            <div className="mt-2 pt-2 border-t border-cyan-900/20">
              <span className="text-cyan-400 block text-[11px] font-bold mb-1 tracking-widest flex items-center gap-2 opacity-60">{t('chat.cyberware_system')}</span>
              <div className="text-orange-700/90 text-xs font-mono pl-2 border-l-2 border-orange-700/50">{renderText(n.cyberware)}</div>
            </div>
          )}
          {n.injuries !== undefined && (
            <div className="text-[11px] mt-2 text-cyan-400 font-bold opacity-60 border-t border-cyan-900/20 pt-2">{renderText(t('chat.block.injuries', { value: n.injuries }))}</div>
          )}
          {n.threat !== undefined && (
            <div className="text-[11px] mt-2 text-cyan-400 font-bold opacity-60 border-t border-cyan-900/20 pt-2">{renderText(t('chat.block.threat', { value: n.threat }))}</div>
          )}
          {n.survival !== undefined && (
            <div className="text-[11px] mt-2 text-cyan-400 font-bold opacity-60 border-t border-cyan-900/20 pt-2">{renderText(t('chat.block.survival', { value: n.survival }))}</div>
          )}
        </>
      )}
      {unparsed && unparsed.map((line, i) => (
        <div key={`u${i}`} className="text-[11px] mt-2 text-cyan-400 font-bold opacity-60">{renderText(line)}</div>
      ))}
    </div>
  );
};

export default StatusBlockView;
