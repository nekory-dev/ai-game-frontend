
import React, { useState } from 'react';
import { Message } from '../types';
import NoiseText from './NoiseText';
import DevTurnMonitor from './DevTurnMonitor';
import DevPromptModal from './DevPromptModal';
import { Mail } from 'lucide-react';
import { playSound } from '../audio';
import { t } from '../ui/textStore';
import StatusBlockView from './StatusBlockView';

/** [1] Rowan 비밀 메일 아이콘 (클릭 시 말풍선 토글, 부모 클릭 이벤트 전파 차단) */
const RowanSecretMail: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  
  return (
    <div className="inline-block relative ml-2 align-middle">
      <button 
        onClick={(e) => { e.stopPropagation(); setIsOpen(!isOpen); playSound('click'); }}
        className="text-[#fcee0a] hover:text-white animate-bounce transition-colors cursor-pointer flex items-center"
        title={t('secret.mail.chat_incoming_encrypted_mail')}
      >
        <Mail size={12} strokeWidth={3} />
      </button>
      
      {isOpen && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 z-[100] bg-black/95 border border-[#fcee0a] p-3 rounded-md shadow-[0_0_25px_#fcee0a66] w-[240px] animate-fade-in pointer-events-auto">
          <div className="text-[#fcee0a] text-[10px] font-black orbitron mb-1 border-b border-[#fcee0a]/30 pb-1 flex justify-between">
            <span>{t('secret.mail.chat_secret_link_rowan')}</span>
            <span className="text-[8px] animate-pulse">{t('secret.mail.chat_encrypted')}</span>
          </div>
          <div className="text-gray-200 text-[11px] font-mono leading-relaxed italic">{t('secret.mail.chat_k001')}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * [2] 시스템 로그 줄에서 본문 추출
 *
 * @param line 대괄호 태그가 포함된 로그 줄
 * @returns 태그와 강조 기호를 제거한 본문
 */
const extractLogContent = (line: string) => {
  // [ TAG: 본문 ] 형태면 본문만 추출
  const match = line.match(/\[[^\]]*?(SYSTEM[ _]WARNING|CRITICAL ERROR|BREAKING NEWS|SYSTEM[ _]ALERT|Affinity Updated|SYSTEM OVERRIDE|IDENTITY[ _]REVEALED|MISSION[ _]REPORTED|TARGET[ _]DECEASED|ROWAN[ _]MESSAGE|ROWAN[ _]POSSESSION|CRITICAL ACCESS)[^:\]]*:\s*([^\]]+)\s*\]/i);
  if (match) {
    return match[2].replace(/\*\*/g, '').trim();
  }
  // 형태가 맞지 않으면 태그만 제거
  return line.replace(/\[[^\]]*?(SYSTEM[ _]WARNING|CRITICAL ERROR|BREAKING NEWS|SYSTEM[ _]ALERT|Affinity Updated|SYSTEM OVERRIDE|IDENTITY[ _]REVEALED|MISSION[ _]REPORTED|TARGET[ _]DECEASED|ROWAN[ _]MESSAGE|ROWAN[ _]POSSESSION|CRITICAL ACCESS)[^\]]*\]/gi, '').replace(/\*\*/g, '').trim();
};

/** ChatMessage 속성 */
interface ChatMessageProps {
  message: Message;
  isRowanEasterEggActive?: boolean;
  isDeveloperMode?: boolean;
  gameId: string;
}

/**
 * [3] 채팅 메시지 렌더링 (모델 응답은 줄 단위로 로그 태그를 판별해 전용 카드로 표시)
 *
 * 개발자 모드에서는 원본 status JSON 과 턴 성능 모니터를 함께 표시한다.
 */
const ChatMessage: React.FC<ChatMessageProps> = ({ message, isRowanEasterEggActive = false, isDeveloperMode = false, gameId }) => {
  const isModel = message.role === 'model';
  const [isThinkingExpanded, setIsThinkingExpanded] = useState(false);
  const [isStatusThinkingExpanded, setIsStatusThinkingExpanded] = useState(false);
  const [devPopup, setDevPopup] = useState<null | 'raw' | 1 | 2>(null);
  
  const displayContent = message.content;

  /**
   * [4] 서버 토큰 구간을 노이즈로 치환
   *
   * 잠긴 값은 서버가 토큰({{NOA_NAME}}, {{NOA_TIER}})으로 바꿔 보내므로 화면에서 판별하지 않는다.
   * 모든 토큰을 글리치로 그리고, 해금되면 서버가 원문을 보낸다.
   */
  const renderNoaAndTier = (subText: string, _ignoreTierBlur: boolean = false) => {
    if (!subText.includes('{{')) return subText;
    const noiseColor = isRowanEasterEggActive ? 'yellow' : 'red';
    const parts = subText.split(/(\{\{[A-Z_]+\}\})/g);
    return (
      <>
        {parts.map((part, i) => (/^\{\{[A-Z_]+\}\}$/.test(part)
          ? <NoiseText key={i} text="???" isLocked={true} color={noiseColor} mode="single" />
          : part))}
      </>
    );
  };

  /** [5] 한 줄 렌더링 (큰따옴표 대사는 강조 스타일, 나머지는 일반 스타일) */
  const renderContent = (text: string, ignoreTierBlur: boolean = false) => {
    // 큰따옴표 대사("..." 또는 “...”) 포함 여부 확인
    const dialogueRegex = /("[^"\n]+(?:"|$)|“[^”\n]+(?:”|$))/g;
    if (!dialogueRegex.test(text)) {
      return renderNoaAndTier(text, ignoreTierBlur);
    }

    const segments = text.split(dialogueRegex);
    return (
      <>
        {segments.map((segment, idx) => {
          if (!segment) return null;
          const isDialogue = segment.startsWith('"') || segment.startsWith('“');
          if (isDialogue) {
            return (
              <span key={idx} className="font-semibold text-white/95 tracking-normal">
                {renderNoaAndTier(segment, ignoreTierBlur)}
              </span>
            );
          }
          return <span key={idx} className="font-normal">{renderNoaAndTier(segment, ignoreTierBlur)}</span>;
        })}
      </>
    );
  };

  return (
    <div className={`flex w-full mb-6 ${isModel ? 'justify-start' : 'justify-end'}`}>
      <div className={`max-w-[90%] md:max-w-[80%] rounded-lg p-4 ${
        isModel 
          ? 'bg-gray-900/80 border-l-2 border-cyan-500 text-gray-200' 
          : 'bg-cyan-950/30 border-r-2 border-pink-500 text-cyan-50'
      } shadow-xl relative overflow-hidden`}>
        {isModel && (
          <div className="absolute top-0 right-0 p-1 opacity-10">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm-1-13h2v6h-2zm0 8h2v2h-2z" />
            </svg>
          </div>
        )}
        
        {isModel && (
          <div className="mb-4">
            <button 
              onClick={() => setIsThinkingExpanded(!isThinkingExpanded)}
              className={`flex items-center gap-2 text-[10px] orbitron transition-colors bg-cyan-950/20 px-3 py-1.5 rounded border w-full text-left ${
                message.thinking 
                  ? 'text-cyan-500/70 hover:text-cyan-400 border-cyan-900/30' 
                  : 'text-gray-600/50 border-gray-900/20'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${message.thinking ? 'bg-cyan-500 animate-pulse' : 'bg-gray-700'}`}></span>
              {isThinkingExpanded ? t('chat.hide_neural_processing') : t('chat.show_neural_processing')}
              <svg 
                className={`w-3 h-3 ml-auto transform transition-transform ${isThinkingExpanded ? 'rotate-180' : ''}`} 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isThinkingExpanded && (
              <div className="mt-2 p-3 bg-black/40 border border-cyan-900/30 rounded text-xs font-mono text-cyan-300/80 whitespace-pre-wrap">
                {message.thinking || t('chat.no_neural_process_logs_available')}
              </div>
            )}
          </div>
        )}

        {isModel && message.statusThinking && (
          <div className="mb-4">
            <button 
              onClick={() => setIsStatusThinkingExpanded(!isStatusThinkingExpanded)}
              className="flex items-center gap-2 text-[10px] orbitron transition-colors bg-yellow-950/20 px-3 py-1.5 rounded border border-yellow-900/30 w-full text-left text-yellow-500/70 hover:text-yellow-400"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 animate-pulse"></span>
              {isStatusThinkingExpanded ? t('chat.hide_status_processing') : t('chat.show_status_processing')}
              <svg 
                className={`w-3 h-3 ml-auto transform transition-transform ${isStatusThinkingExpanded ? 'rotate-180' : ''}`} 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isStatusThinkingExpanded && (
              <div className="mt-2 p-3 bg-black/40 border border-yellow-900/30 rounded text-xs font-mono text-yellow-300/80 whitespace-pre-wrap">
                {message.statusThinking}
              </div>
            )}
          </div>
        )}

        {isDeveloperMode && isModel && (message.status || message.seq !== undefined) && (
          <div className="mb-4 flex flex-wrap gap-2">
            {message.status && (
              <button onClick={() => setDevPopup('raw')} className="flex items-center gap-1.5 text-[9px] orbitron transition-colors bg-purple-950/20 px-2.5 py-1 rounded border border-purple-900/30 text-purple-400 hover:text-purple-300">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                {t('dev.prompt.btn_raw')}
              </button>
            )}
            {message.seq !== undefined && ([1, 2] as const).map(n => (
              <button key={n} onClick={() => setDevPopup(n)} className="flex items-center gap-1.5 text-[9px] orbitron transition-colors bg-purple-950/20 px-2.5 py-1 rounded border border-purple-900/30 text-purple-400 hover:text-purple-300">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                {t(n === 1 ? 'dev.prompt.btn_p1' : 'dev.prompt.btn_p2')}
              </button>
            ))}
          </div>
        )}

        {devPopup === 'raw' && message.status && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setDevPopup(null); }}>
            <div role="dialog" aria-modal="true" className="flex max-h-[88vh] w-full max-w-3xl flex-col rounded border border-purple-900/60 bg-[#0a0612] font-mono shadow-[0_0_30px_rgba(168,85,247,0.25)]">
              <header className="flex items-center justify-between border-b border-purple-900/50 px-4 py-2.5">
                <h2 className="orbitron text-xs font-bold tracking-widest text-purple-300">{t('dev.chat.json_data_title')}</h2>
                <button onClick={() => setDevPopup(null)} className="orbitron rounded border border-purple-900/50 px-2 py-0.5 text-[10px] text-purple-300 hover:text-white">{t('dev.prompt.close')}</button>
              </header>
              <div className="overflow-auto p-4 text-[10px] text-purple-300/80">
                <pre>{JSON.stringify(message.status, null, 2)}</pre>
              </div>
            </div>
          </div>
        )}
        {(devPopup === 1 || devPopup === 2) && message.seq !== undefined && (
          <DevPromptModal gameId={gameId} seq={message.seq} pass={devPopup} onClose={() => setDevPopup(null)} />
        )}

        <div className="whitespace-pre-wrap leading-relaxed text-sm md:text-base selection:bg-pink-500/50">
          {displayContent.split('\n').map((line, i) => {
             // 시스템 경고 및 오류 메시지
             if ((/SYSTEM[ _]WARNING/i.test(line) || /CRITICAL ERROR/i.test(line)) && line.includes('[')) {
                const title = /CRITICAL ERROR/i.test(line) ? 'CRITICAL_SYSTEM_FAILURE' : 'SYSTEM_WARNING_LOG';
                return (
                  <div key={i} className="mt-4 mb-4 border border-red-500/50 bg-red-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(239,68,68,0.1)]">
                    <div className="bg-red-500/20 px-3 py-1 border-b border-red-500/50 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-red-500 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>
                        {title}
                      </span>
                      <span className="text-[8px] font-mono text-red-500/50">{t('chat.fatal_exception')}</span>
                    </div>
                    <div className="p-3 text-red-400 text-xs font-medium leading-relaxed italic">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/CRITICAL ACCESS/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-orange-500/50 bg-orange-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(249,115,22,0.1)]">
                    <div className="bg-orange-500/20 px-3 py-1 border-b border-orange-500/50 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-orange-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-orange-500 rounded-full animate-pulse"></span>{t('chat.critical_access_log')}
                      </span>
                      <span className="text-[8px] font-mono text-orange-500/50">{t('chat.encrypt_key_recovered')}</span>
                    </div>
                    <div className="p-3 text-orange-300 text-xs font-medium leading-relaxed italic">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM OVERRIDE[\s\S]{0,10}M\.?X\.?[\s\S]{0,10}PROTOCOL[\s\S]{0,10}INITIATED/i.test(line)) {
                return (
                  <div key={i} className="mt-6 mb-6 border-2 border-yellow-500 bg-black rounded-sm overflow-hidden shadow-[0_0_30px_rgba(234,179,8,0.5)] animate-pulse">
                    <div className="bg-yellow-500 px-3 py-2 flex items-center justify-between">
                      <span className="text-[12px] font-black orbitron text-black tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 bg-black rounded-full animate-ping"></span>{t('secret.egg.critical_system_override')}
                      </span>
                      <span className="text-[10px] font-mono text-black font-bold">{t('secret.rowan.m_x_protocol')}</span>
                    </div>
                    <div className="p-4 text-yellow-500 text-sm font-bold leading-relaxed font-mono text-center">{t('secret.rowan.warning_neural_link_compromised')}<br/>{t('secret.rowan.m_x_extension_installed')}<br/>{t('secret.rowan.ownership_transferred')}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM OVERRIDE[\s\S]{0,10}R\.?X\.?[\s\S]{0,10}PROTOCOL[\s\S]{0,10}INITIATED/i.test(line)) {
                return (
                  <div key={i} className="mt-6 mb-6 border-2 border-cyan-400 bg-black rounded-sm overflow-hidden shadow-[0_0_30px_rgba(34,211,238,0.5)] animate-pulse">
                    <div className="bg-cyan-400 px-3 py-2 flex items-center justify-between">
                      <span className="text-[12px] font-black orbitron text-black tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 bg-black rounded-full animate-ping"></span>{t('secret.egg.critical_system_override')}
                      </span>
                      <span className="text-[10px] font-mono text-black font-bold">{t('secret.noa.r_x_protocol')}</span>
                    </div>
                    <div className="p-4 text-cyan-400 text-sm font-bold leading-relaxed font-mono text-center">{t('secret.noa.warning_neural_link_rewritten')}<br/>{t('secret.noa.r_x_extension_installed')}<br/>{t('secret.noa.eternal_devotion_locked')}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM OVERRIDE[\s\S]{0,10}M\.?X\.?[\s\S]{0,10}PROTOCOL[\s\S]{0,10}DEACTIVATED/i.test(line)) {
                return (
                  <div key={i} className="mt-6 mb-6 border-2 border-green-500 bg-black rounded-sm overflow-hidden shadow-[0_0_30px_rgba(34,197,94,0.5)]">
                    <div className="bg-green-500 px-3 py-2 flex items-center justify-between">
                      <span className="text-[12px] font-black orbitron text-black tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 bg-black rounded-full"></span>{t('secret.egg.system_restored')}
                      </span>
                      <span className="text-[10px] font-mono text-black font-bold">{t('secret.rowan.m_x_protocol')}</span>
                    </div>
                    <div className="p-4 text-green-500 text-sm font-bold leading-relaxed font-mono text-center">{t('secret.egg.neural_link_restored')}<br/>{t('secret.rowan.m_x_extension_uninstalled')}<br/>{t('secret.rowan.ownership_released')}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM OVERRIDE[\s\S]{0,10}R\.?X\.?[\s\S]{0,10}PROTOCOL[\s\S]{0,10}DEACTIVATED/i.test(line)) {
                return (
                  <div key={i} className="mt-6 mb-6 border-2 border-green-500 bg-black rounded-sm overflow-hidden shadow-[0_0_30px_rgba(34,197,94,0.5)]">
                    <div className="bg-green-500 px-3 py-2 flex items-center justify-between">
                      <span className="text-[12px] font-black orbitron text-black tracking-widest flex items-center gap-2">
                        <span className="w-2 h-2 bg-black rounded-full"></span>{t('secret.egg.system_restored')}
                      </span>
                      <span className="text-[10px] font-mono text-black font-bold">{t('secret.noa.r_x_protocol')}</span>
                    </div>
                    <div className="p-4 text-green-500 text-sm font-bold leading-relaxed font-mono text-center">{t('secret.egg.neural_link_restored')}<br/>{t('secret.noa.r_x_extension_uninstalled')}<br/>{t('secret.noa.eternal_devotion_released')}
                    </div>
                  </div>
                );
             }

             if (/ROWAN[ _]MESSAGE/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-pink-500/40 bg-pink-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(236,72,153,0.1)]">
                    <div className="bg-pink-500/20 px-3 py-1 border-b border-pink-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-pink-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse"></span>{t('secret.rowan.rowan_direct_link')}
                      </span>
                      <span className="text-[8px] font-mono text-pink-500/50">{t('secret.rowan.encrypted_comms')}</span>
                    </div>
                    <div className="p-3 text-pink-300 text-xs font-medium leading-relaxed italic">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/ROWAN[ _]POSSESSION/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-red-600/50 bg-red-950/30 rounded-sm overflow-hidden shadow-[0_0_20px_rgba(220,38,38,0.2)] animate-pulse">
                    <div className="bg-red-600/20 px-3 py-1 border-b border-red-600/50 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-red-500 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-ping"></span>{t('secret.rowan.rowan_possession_override')}
                      </span>
                      <span className="text-[8px] font-mono text-red-600/50">{t('secret.rowan.neural_sync_locked')}</span>
                    </div>
                    <div className="p-3 text-red-400 text-xs font-bold leading-relaxed text-center">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM OVERRIDE/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-cyan-500/50 bg-cyan-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(6,182,212,0.1)]">
                    <div className="bg-cyan-500/20 px-3 py-1 border-b border-cyan-500/50 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-cyan-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse"></span>{t('secret.egg.system_override_active')}
                      </span>
                      <span className="text-[8px] font-mono text-cyan-500/50">{t('secret.egg.admin_access')}</span>
                    </div>
                    <div className="p-3 text-cyan-300 text-xs font-medium leading-relaxed">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/BREAKING NEWS/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-yellow-500/40 bg-yellow-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(234,179,8,0.1)]">
                    <div className="bg-yellow-500/20 px-3 py-1 border-b border-yellow-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-yellow-500 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-yellow-500 rounded-full animate-ping"></span>{t('chat.breaking_news_log')}
                      </span>
                      <span className="text-[8px] font-mono text-yellow-500/50">{t('chat.priority_high')}</span>
                    </div>
                    <div className="p-3 text-yellow-400 text-xs font-medium leading-relaxed">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/SYSTEM[ _]ALERT/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-teal-500/40 bg-teal-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(20,184,166,0.1)]">
                    <div className="bg-teal-500/20 px-3 py-1 border-b border-teal-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-teal-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-teal-500 rounded-full animate-pulse"></span>{t('chat.system_alert_log')}
                      </span>
                      <span className="text-[8px] font-mono text-teal-500/50">{t('chat.status_update')}</span>
                    </div>
                    <div className="p-3 text-teal-300 text-xs font-medium leading-relaxed">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/IDENTITY[ _]REVEALED/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-purple-500/40 bg-purple-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(168,85,247,0.1)]">
                    <div className="bg-purple-500/20 px-3 py-1 border-b border-purple-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-purple-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-purple-500 rounded-full animate-pulse"></span>{t('chat.identity_revealed_log')}
                      </span>
                      <span className="text-[8px] font-mono text-purple-500/50">{t('chat.data_decrypted')}</span>
                    </div>
                    <div className="p-3 text-purple-300 text-xs font-medium leading-relaxed italic">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }
             
             if (/TARGET[ _]DECEASED/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-red-500/40 bg-red-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(239,68,68,0.1)]">
                    <div className="bg-red-500/20 px-3 py-1 border-b border-red-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-red-500 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse"></span>{t('chat.target_deceased_log')}
                      </span>
                      <span className="text-[8px] font-mono text-red-500/50">{t('chat.termination_confirmed')}</span>
                    </div>
                    <div className="p-3 text-red-400 text-xs font-medium leading-relaxed">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/MISSION[ _]REPORTED/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-blue-500/40 bg-blue-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(59,130,246,0.1)]">
                    <div className="bg-blue-500/20 px-3 py-1 border-b border-blue-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-blue-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse"></span>{t('chat.mission_report_log')}
                      </span>
                      <span className="text-[8px] font-mono text-blue-500/50">{t('chat.contract_completed')}</span>
                    </div>
                    <div className="p-3 text-blue-300 text-xs font-medium leading-relaxed">
                      {renderContent(extractLogContent(line))}
                    </div>
                  </div>
                );
             }

             if (/Affinity Updated/i.test(line) && line.includes('[')) {
                return (
                  <div key={i} className="mt-4 mb-4 border border-pink-500/40 bg-pink-950/20 rounded-sm overflow-hidden shadow-[0_0_15px_rgba(236,72,153,0.1)]">
                    <div className="bg-pink-500/20 px-3 py-1 border-b border-pink-500/40 flex items-center justify-between">
                      <span className="text-[10px] font-bold orbitron text-pink-400 tracking-tighter flex items-center gap-2">
                        <span className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse"></span>{t('chat.affinity_sync_log')}
                      </span>
                      <span className="text-[8px] font-mono text-pink-500/50">{t('chat.neural_bond_update')}</span>
                    </div>
                    <div className="p-3 text-pink-300 text-xs font-medium leading-relaxed italic">
                      {renderContent(extractLogContent(line), true)}
                    </div>
                  </div>
                );
             }

             return line.trim() ? <p key={i} className="mb-2">{renderContent(line)}</p> : null;
          })}
        </div>

        {isModel && message.statusBlock && (
          <StatusBlockView block={message.statusBlock} renderText={renderContent} secretMail={<RowanSecretMail />} />
        )}

        {/* Google Search 출처 표시 */}
        {isModel && message.sources && message.sources.length > 0 && (
          <div className="mt-4 pt-3 border-t border-cyan-900/40">
            <div className="text-[9px] orbitron text-cyan-500 mb-2 tracking-widest flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 bg-cyan-500 rounded-full animate-pulse"></span>{t('chat.source_links_found')}
            </div>
            <div className="flex flex-wrap gap-2">
              {message.sources.map((source, idx) => (
                <a 
                  key={idx} 
                  href={source.uri} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="px-2 py-1 bg-black/40 border border-cyan-900/50 rounded text-[9px] text-cyan-300 hover:border-cyan-400 hover:text-white transition-all max-w-[150px] truncate"
                >
                  {source.title}
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-between items-center text-[10px] mt-2 opacity-30 uppercase tracking-widest">
          <div className="text-cyan-500 font-mono truncate mr-2">
            {isModel && message.cacheName ? (
              typeof message.cacheName === 'string' 
                ? t('dev.chat.cache', { v: message.cacheName.split('/').pop()?.slice(-6) })
                : (
                    <div className="flex flex-col leading-tight">
                        <span>{t('dev.chat.cache_narrative')}{message.cacheName.narrative?.split('/').pop()?.slice(-6) || t('chat.none')}]</span>
                        <span>{t('dev.chat.cache_status')}{message.cacheName.status?.split('/').pop()?.slice(-6) || t('chat.none')}]</span>
                    </div>
                )
            ) : ''}
          </div>
          <div className="text-right shrink-0">
            {isModel ? t('chat.system_core_log') : t('chat.user_bio_input')}
          </div>
        </div>
        
        {/* 턴 성능 모니터 (개발자 모드에서 메시지마다 표시) */}
        {isDeveloperMode && isModel && message.usage && (
          <div className="mt-4 -mx-4 -mb-4 pt-1">
            <DevTurnMonitor lastMessage={message} isDevModeActive={true} gameId={gameId} />
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
