import React, { createContext, useContext } from 'react';
import { GateFlags, LOCKED_GATE } from '../api/gameApi';

/** 히든 캐릭터 노출 허용 범위. 앱이 서버 view 에서 받아 주입 */
const GateContext = createContext<GateFlags>(LOCKED_GATE);

/** [1] 게이트 플래그 컨텍스트 제공자 */
export const GateProvider: React.FC<{ gate: GateFlags; children: React.ReactNode }> = ({ gate, children }) => (
  <GateContext.Provider value={gate}>{children}</GateContext.Provider>
);

/** [2] 게이트 플래그 조회 */
export const useGate = (): GateFlags => useContext(GateContext);

/** 고정 캐스트 구성 (서버 view 표기 기준) */
export interface Cast {
  coreIds: string[];
  nameToId: Record<string, string>;
  /** 추가 캐릭터 id (매뉴얼에서 별도 탭) */
  extraIds: string[];
  /** 플레이어 캐릭터가 히든 캐릭터인지 여부 */
  selfIsHidden: boolean;
  /** 캐릭터 id별 Rowan의 평가 (현재 적용되는 것만) */
  rowanEvaluations: Record<string, string>;
  rowanInsults: { npc: Record<string, string>; lore: Record<string, string> };
}

const CastContext = createContext<Cast>({ coreIds: [], nameToId: {}, extraIds: [], selfIsHidden: false, rowanEvaluations: {}, rowanInsults: { npc: {}, lore: {} } });

/** [3] 캐스트 컨텍스트 제공자 */
export const CastProvider: React.FC<{ cast: Cast; children: React.ReactNode }> = ({ cast, children }) => (
  <CastContext.Provider value={cast}>{children}</CastContext.Provider>
);

/** [4] 캐스트 조회 */
export const useCast = (): Cast => useContext(CastContext);
