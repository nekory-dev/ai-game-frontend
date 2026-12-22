
let audioCtx: AudioContext | null = null;

/** [1] AudioContext 싱글턴 조회 (최초 호출 시 생성, 미지원 브라우저는 null 반환) */
const getAudioContext = () => {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  return audioCtx;
};

/**
 * [2] 2초 길이 화이트 노이즈 버퍼 생성
 *
 * @param ctx 대상 AudioContext
 */
const createNoiseBuffer = (ctx: AudioContext) => {
  const bufferSize = ctx.sampleRate * 2; // 2초
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
};

/**
 * [3] 효과음 합성 재생 (오실레이터 + 게인 엔벨로프)
 *
 * 브라우저 자동재생 정책으로 suspended 상태면 resume 호출. 종류별 음색은 case 로 분기.
 *
 * @param type 효과음 종류
 */
export const playSound = (type: 'hover' | 'click' | 'jack-in' | 'error' | 'notification' | 'hacking-success') => {
  const ctx = getAudioContext();
  if (!ctx) return;

  // 자동재생 정책으로 중지된 컨텍스트 재개
  if (ctx.state === 'suspended') {
    ctx.resume();
  }

  const t = ctx.currentTime;
  const masterGain = ctx.createGain();
  masterGain.connect(ctx.destination);

  switch (type) {
    case 'hacking-success': {
      // 상승음 3단 연속 (해킹 성공)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(440, t); // A4
      osc1.frequency.exponentialRampToValueAtTime(880, t + 0.1); // A5
      gain1.gain.setValueAtTime(0.1, t);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc1.connect(gain1);
      gain1.connect(masterGain);
      osc1.start(t);
      osc1.stop(t + 0.2);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, t + 0.1); // E5
      osc2.frequency.exponentialRampToValueAtTime(1318.5, t + 0.2); // E6
      gain2.gain.setValueAtTime(0.1, t + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(t + 0.1);
      osc2.stop(t + 0.3);

      const osc3 = ctx.createOscillator();
      const gain3 = ctx.createGain();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(880, t + 0.2); // A5
      osc3.frequency.exponentialRampToValueAtTime(1760, t + 0.3); // A6
      gain3.gain.setValueAtTime(0.1, t + 0.2);
      gain3.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc3.connect(gain3);
      gain3.connect(masterGain);
      osc3.start(t + 0.2);
      osc3.stop(t + 0.5);
      break;
    }

    case 'notification': {
      // 상승음 단발 (알림)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, t); // A5
      osc.frequency.exponentialRampToValueAtTime(1760, t + 0.1); // A6
      
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

      osc.connect(gain);
      gain.connect(masterGain);
      
      osc.start(t);
      osc.stop(t + 0.5);
      break;
    }

    case 'hover': {
      // 매우 짧은 고음 블립 (호버)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, t);
      osc.frequency.exponentialRampToValueAtTime(2000, t + 0.05);
      
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      osc.connect(gain);
      gain.connect(masterGain);
      
      osc.start(t);
      osc.stop(t + 0.05);
      break;
    }
    
    case 'click': {
      // 저음 충격 + 고음 클릭 2층 구성 (클릭)
      // 1층: 저음 충격
      const oscLow = ctx.createOscillator();
      const gainLow = ctx.createGain();
      oscLow.type = 'triangle';
      oscLow.frequency.setValueAtTime(150, t);
      oscLow.frequency.exponentialRampToValueAtTime(40, t + 0.1);
      gainLow.gain.setValueAtTime(0.3, t);
      gainLow.gain.exponentialRampToValueAtTime(0.001, t + 0.1);

      // 2층: 고음 클릭
      const oscHigh = ctx.createOscillator();
      const gainHigh = ctx.createGain();
      oscHigh.type = 'square';
      oscHigh.frequency.setValueAtTime(2000, t);
      oscHigh.frequency.exponentialRampToValueAtTime(1000, t + 0.02);
      gainHigh.gain.setValueAtTime(0.05, t);
      gainHigh.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

      oscLow.connect(gainLow);
      oscHigh.connect(gainHigh);
      gainLow.connect(masterGain);
      gainHigh.connect(masterGain);

      oscLow.start(t);
      oscLow.stop(t + 0.1);
      oscHigh.start(t);
      oscHigh.stop(t + 0.02);
      break;
    }

    case 'jack-in': {
      // 저음 2단 비프 + 서브베이스 (접속)
      // 1단 비프 (낮은 음)
      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'square'; // 레트로 디지털 질감
      osc1.frequency.setValueAtTime(220, t); // A3
      
      gain1.gain.setValueAtTime(0.2, t);
      gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.1); 

      osc1.connect(gain1);
      gain1.connect(masterGain);
      osc1.start(t);
      osc1.stop(t + 0.12);

      // 2단 비프 (조금 높은 음)
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'square';
      osc2.frequency.setValueAtTime(330, t + 0.15); // E4
      
      gain2.gain.setValueAtTime(0.2, t + 0.15);
      gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

      // 묵직함을 위한 서브베이스
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(60, t);
      sub.frequency.exponentialRampToValueAtTime(30, t + 0.3);
      subGain.gain.setValueAtTime(0.5, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      
      sub.connect(subGain);
      subGain.connect(masterGain);
      sub.start(t);
      sub.stop(t + 0.4);

      osc2.connect(gain2);
      gain2.connect(masterGain);
      osc2.start(t + 0.15);
      osc2.stop(t + 0.4);
      break;
    }

    case 'error': {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, t);
      osc.frequency.linearRampToValueAtTime(100, t + 0.3);
      
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
      break;
    }
  }
};
