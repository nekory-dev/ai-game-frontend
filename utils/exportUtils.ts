
import { Message } from '../types';

/**
 * [1] 채팅 기록 텍스트 내보내기 (파일 다운로드)
 *
 * 모델 서사만 턴 단위로 추려 담는다. 시스템 메시지, 사용자 입력, 상태 패스(pass2) 블록, 시스템 로그/알림은 제외.
 *
 * @param messages 대화 메시지 목록
 * @param playerName 헤더와 파일명에 쓸 플레이어 이름
 * @returns 생성된 내보내기 텍스트
 */
export const downloadChatHistory = (messages: Message[], playerName: string) => {
  let exportText = `[ AI GAME - SESSION LOG ]\n`;
  exportText += `PLAYER: ${playerName}\n`;
  exportText += `DATE: ${new Date().toLocaleString()}\n`;
  exportText += `==========================================\n\n`;

  let turnCount = 1;
  
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    
    const content = msg.content.trim();
    
    // 시스템 메시지 판별 (알려진 마커 포함 여부)
    const isSystemMessage = 
      content.includes('### 🚨 PROTAGONIST IDENTITY') || 
      content.includes('[ ERROR ]') ||
      content.includes('[ SYSTEM ]') ||
      content.includes('[ SAVE ]') ||
      content.includes('[ LOAD ]') ||
      content.includes('[ SYSTEM BOOT SEQUENCE COMPLETE ]') ||
      content.includes('[ NEURAL LINK ESTABLISHED ]') ||
      content.includes('>>> SUBJECT IDENTITY') ||
      content.includes('[ SYSTEM ALERT') ||
      content.includes('[ SYSTEM OVERRIDE ]') ||
      content.includes('🚫 [ SYSTEM ALERT ]') ||
      content.includes('[ CRITICAL ERROR') ||
      content.includes('ERROR_CODE:') ||
      content.includes('NEURAL ARCHIVE COMPRESSION') ||
      content.includes('SYSTEM_NOTE:') ||
      content.includes('ADMIN_MESSAGE_INCOMING') ||
      content.includes('INCOMING_VOICE_SYNC') ||
      content.includes('[ NEURAL LINK') ||
      // 메시지 전체가 대괄호 형태의 짧은 시스템 로그/알림인 경우
      (content.startsWith('[') && (content.includes('SYSTEM') || content.includes('ALERT') || content.includes('ERROR') || content.includes('SAVE') || content.includes('LOAD')) && content.includes(']') && content.length < 200);

    if (isSystemMessage) {
        continue;
    }

    if (msg.role === 'user') {
      // 사용자 입력은 내보내지 않음
      continue;
    } else {
      let cleanContent = msg.content;
      
      // <think> 블록 제거
      cleanContent = cleanContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();

      // 상태 패스(pass2) 마커와 그 뒤 전부 제거 (가장 먼저 수행)
      const pass2Markers = [
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*CHARACTER REGISTRY[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*NEURAL LINK STATUS[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*RELATIONSHIP UPDATE[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*AFFINITY UPDATE[\s\S]*$/i,
        /\[\s*SYSTEM_WARNING:[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*등장인물[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*상태 업데이트[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*호감도 업데이트[\s\S]*$/i,
        /\[\s*(👤|⚠️|📊|💗|💔)?\s*관계 업데이트[\s\S]*$/i,
        /\[\s*시스템 경고:[\s\S]*$/i
      ];
      
      for (const marker of pass2Markers) {
        const match = cleanContent.match(marker);
        if (match) {
          cleanContent = cleanContent.substring(0, match.index).trim();
        }
      }
      
      // 서사 앞머리의 시스템 헤더 제거
      const systemHeaders = [
        /^\[ SYSTEM BOOT SEQUENCE COMPLETE \][\s\S]*?\n\n/gi,
        /^\[ NEURAL LINK ESTABLISHED \][\s\S]*?\n\n/gi,
        /^\[ SYSTEM OVERRIDE \][\s\S]*?\n/gi,
        /^\[ SYSTEM ALERT \][\s\S]*?\n/gi,
        /^\[ SYSTEM: [\s\S]*? \][\s\S]*?\n/gi,
        /^>>> SUBJECT IDENTITY[\s\S]*?\n\n/gi
      ];

      for (const headerRegex of systemHeaders) {
        cleanContent = cleanContent.replace(headerRegex, '').trim();
      }

      // 개별 시스템 로그 줄 제거
      const logLines = [
        /^\[\s*(SYSTEM|ALERT|ERROR|SAVE|LOAD|UPDATE|REGISTRY|STATUS|NEURAL LINK|RELATIONSHIP|AFFINITY)[\s\S]*?\]\s*$/gm,
        /^\[\s*(👤|⚠️|📊|💗|💔)[\s\S]*?\]\s*$/gm,
        /^\[\s*호감도[\s\S]*?\]\s*$/gm,
        /^\[\s*Affinity[\s\S]*?\]\s*$/gm,
        /^>>> .*$/gm
      ];

      for (const logRegex of logLines) {
        cleanContent = cleanContent.replace(logRegex, '').trim();
      }

      // 문장 중간에 끼어든 시스템/호감도 로그 제거
      cleanContent = cleanContent.replace(/\[\s*(호감도|Affinity|💗|💔|📊|👤|⚠️)[\s\S]*?\]/gi, '').trim();
      
      // 연속 빈 줄 정리
      cleanContent = cleanContent.replace(/\n{3,}/g, '\n\n').trim();

      // 서사 끝에 덧붙은 시스템 알림 제거
      const appendedAlerts = [
        /\n\n\[ SYSTEM_ALERT \] [^\n]*/gi,
        /\n\n\[ SYSTEM_ALERT :: [\s\S]*? \]/gi,
        /\n\n\[ SYSTEM ALERT :: [\s\S]*? \]/gi,
        /\n\n\[ SYSTEM: [\s\S]*? \]/gi,
        /\n\n\[ (👤|⚠️|📊|💗|💔) [\s\S]*? \]/gi,
        /\n\n\[ 호감도 [\s\S]*? \]/gi,
        /\n\n\[ Affinity [\s\S]*? \]/gi
      ];

      for (const alertRegex of appendedAlerts) {
        cleanContent = cleanContent.replace(alertRegex, '').trim();
      }

      if (!cleanContent) {
        continue;
      }

      exportText += `[ TURN ${turnCount} ]\n`;
      exportText += `${cleanContent}\n\n`;
      exportText += `------------------------------------------\n\n`;
      turnCount++;
    }
  }

  const blob = new Blob([exportText], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `aigame_log_${playerName}_${new Date().getTime()}.txt`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return exportText;
};
