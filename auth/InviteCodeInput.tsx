import React, { useRef, useState } from 'react';
import { useText } from '../ui/textStore';

const SEGMENTS = 4;
const SEGMENT_LENGTH = 4;
const INVALID = /[^A-Z0-9]/g;

interface Props {
  /** 입력이 바뀔 때마다 하이픈 없이 이어 붙인 값을 전달 (서버가 하이픈과 대소문자를 정리한다) */
  onChange: (code: string) => void;
  disabled?: boolean;
}

/**
 * [1] 초대 코드 입력: 4글자씩 4칸
 *
 * 4글자가 차면 다음 칸으로 넘어가고, 빈 칸에서 지우면 앞 칸으로 돌아간다. 전체 코드를 붙여넣으면 하이픈과 공백을 빼고 칸에 나눠 채운다.
 */
const InviteCodeInput: React.FC<Props> = ({ onChange, disabled = false }) => {
  const { t } = useText();
  const [segments, setSegments] = useState<string[]>(Array(SEGMENTS).fill(''));
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  /** [2] 칸 배열 갱신 후 부모에 이어 붙인 값 전달 */
  const commit = (next: string[]) => {
    setSegments(next);
    onChange(next.join(''));
  };

  const focusAt = (index: number) => {
    const target = refs.current[Math.max(0, Math.min(SEGMENTS - 1, index))];
    if (target) {
      target.focus();
      target.setSelectionRange(target.value.length, target.value.length);
    }
  };

  /** [3] 칸 입력 처리: 한 칸에는 4글자까지만 받고, 가득 차면 다음 칸으로 이동 */
  const handleChange = (index: number, raw: string) => {
    const cleaned = raw.toUpperCase().replace(INVALID, '').slice(0, SEGMENT_LENGTH);
    const next = [...segments];
    next[index] = cleaned;
    commit(next);
    if (cleaned.length === SEGMENT_LENGTH && index < SEGMENTS - 1) focusAt(index + 1);
  };

  /** [3-1] 붙여넣기: 하이픈과 공백을 뺀 글자를 현재 칸부터 4글자씩 나눠 채운다 */
  const handlePaste = (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    let rest = e.clipboardData.getData('text').toUpperCase().replace(INVALID, '');
    const next = [...segments];
    let i = index;
    while (rest.length > 0 && i < SEGMENTS) {
      next[i] = rest.slice(0, SEGMENT_LENGTH);
      rest = rest.slice(SEGMENT_LENGTH);
      i += 1;
    }
    commit(next);
    focusAt(Math.min(i, SEGMENTS - 1));
  };

  /** [4] 키 처리: 빈 칸 백스페이스는 앞 칸으로, 좌우 화살표는 칸 끝에서 이웃 칸으로 */
  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    if (e.key === 'Backspace' && input.value.length === 0 && index > 0) {
      e.preventDefault();
      const next = [...segments];
      next[index - 1] = next[index - 1].slice(0, -1);
      commit(next);
      focusAt(index - 1);
    } else if (e.key === 'ArrowLeft' && input.selectionStart === 0 && index > 0) {
      e.preventDefault();
      focusAt(index - 1);
    } else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length && index < SEGMENTS - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const box = 'min-w-0 flex-1 bg-black border border-[#00f3ff]/40 focus:border-[#00f3ff] outline-none py-3 text-center text-sm text-gray-200 font-mono tracking-[0.25em] placeholder-gray-600 transition-colors disabled:opacity-50';

  return (
    <div className="flex items-center gap-2" role="group" aria-label={t('invite.title')}>
      {segments.map((value, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span className="text-gray-600 font-mono select-none" aria-hidden="true">-</span>}
          <input
            ref={(el) => { refs.current[index] = el; }}
            className={box}
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus={index === 0}
            disabled={disabled}
            placeholder={t('invite.placeholder.segment')}
            aria-label={t('invite.segment.label', { n: index + 1 })}
            value={value}
            onChange={(e) => handleChange(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={(e) => handlePaste(index, e)}
          />
        </React.Fragment>
      ))}
    </div>
  );
};

export default InviteCodeInput;
