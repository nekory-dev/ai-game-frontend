
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { playSound } from '../audio';
import { Relationship } from '../types';
import { gameApi, GalleryItem, GalleryView } from '../api/gameApi';
import { t } from '../ui/textStore';

/** 갤러리 상세 화면에 표시할 댓글 한 건 */
interface GalleryComment {
  author: string;
  content: string;
  color: string;
}

interface GalleryDisplayProps {
  gameId: string;
  relationships?: Relationship[];
  isRowanEasterEggActive?: boolean;
  encounteredNPCs?: string[];
  seenMilestones?: string[];
  /** 인물 카드의 더보기로 들어올 때 바로 열 인물 id (서버 항목의 characterId 와 같은 값) */
  focusCharacterId?: string | null;
  onFocusDone?: () => void;
}

/** [0] 상세에 보여줄 이미지 주소: 고른 번호의 일러스트, 없으면 가장 최근에 공개된 일러스트(imageUrl) */
const shownImage = (item: GalleryItem, no: number | null): string | undefined =>
  (no !== null ? item.images?.find(image => image.no === no)?.url : undefined) ?? item.imageUrl;

/**
 * [0-1] 화면에 글자로 보일 파일 경로: 서버가 표시용 이름(label)을 준 보호된 그림은 그 이름만 보인다.
 * 보호된 그림의 실제 주소(세션 ID, 토큰 포함)는 이미지 요청에만 쓰고 글자로 그리지 않는다.
 */
const shownLabel = (item: GalleryItem, no: number | null): string | undefined => {
  const picked = no !== null ? item.images?.find(image => image.no === no) : undefined;
  return picked ? (picked.label ?? picked.url) : (item.imageLabel ?? item.imageUrl);
};

/** [1] 갤러리 화면 (상위 분류, 하위 분류, 목록, 상세 단계로 탐색) */
const GalleryDisplay: React.FC<GalleryDisplayProps> = ({ gameId, relationships = [], isRowanEasterEggActive = false, focusCharacterId = null, onFocusDone }) => {
  // 항목 구성, 잠금 여부, 진행 상황에 따른 모든 문구는 서버가 결정 (화면은 계산하지 않음)
  const [gallery, setGallery] = useState<GalleryView | null>(null);
  const [failed, setFailed] = useState(false);
  /** [2] gameId 별 갤러리 조회 (언마운트 또는 gameId 변경 시 늦은 응답 무시) */
  useEffect(() => {
    let alive = true;
    setFailed(false);
    gameApi.gallery(gameId).then(g => { if (alive) setGallery(g); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [gameId]);
  const TOP_CATEGORIES = gallery?.categories.top ?? [];
  const SUB_CATEGORIES = gallery?.categories.sub ?? {};
  const GALLERY_DATA = gallery?.items ?? [];

  const [selectedTop, setSelectedTop] = useState<string | null>(null);
  const [selectedSub, setSelectedSub] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<GalleryItem | null>(null);
  // 여러 장의 일러스트가 공개된 항목에서 고른 번호 (없으면 가장 최근에 공개된 것)
  const [imageNo, setImageNo] = useState<number | null>(null);
  const [activeComments, setActiveComments] = useState<GalleryComment[]>([]);

  /** [3] 상위 분류 선택 */
  const handleTopClick = (id: string) => {
    playSound('click');
    setSelectedTop(id);
  };

  /** [4] 하위 분류 선택 */
  const handleSubClick = (id: string) => {
    playSound('click');
    setSelectedSub(id);
  };

  /**
   * [5] 항목 선택
   *
   * 잠긴 항목이면 오류음만 재생하고 종료. 해금 항목은 댓글 풀마다 변형 문구를 무작위로 하나씩 선택.
   */
  const handleItemClick = (item: GalleryItem) => {
    if (item.locked) {
      playSound('error');
      return;
    }

    playSound('click');

    // 진행 상황에 맞지 않는 문구는 서버가 이미 제거/대체한 상태
    const randomComments: GalleryComment[] = item.commentPools?.map(pool => ({
      author: pool.author,
      content: pool.variants[Math.floor(Math.random() * pool.variants.length)],
      color: pool.color
    })) ?? [];

    setActiveComments(randomComments);
    setImageNo(null);
    setSelectedItem(item);
  };

  /** [5-1] 인물 카드의 더보기로 들어오면 해당 인물의 상세를 바로 연다 (항목이 없거나 잠겨 있으면 목록 그대로) */
  useEffect(() => {
    if (!focusCharacterId || !gallery) return;
    const item = gallery.items.find(i => !i.locked && i.characterId === focusCharacterId);
    if (item) {
      setSelectedTop(item.topCategory);
      setSelectedSub('all');
      setActiveComments(item.commentPools?.map(pool => ({ author: pool.author, content: pool.variants[Math.floor(Math.random() * pool.variants.length)], color: pool.color })) ?? []);
      setImageNo(null);
      setSelectedItem(item);
    }
    onFocusDone?.();
  }, [focusCharacterId, gallery]);

  /** [6] 한 단계 뒤로 이동 (상세, 하위 분류, 상위 분류 순) */
  const handleBack = () => {
    playSound('click');
    if (selectedItem) {
      setSelectedItem(null);
      setActiveComments([]);
    } else if (selectedSub) {
      setSelectedSub(null);
    } else {
      setSelectedTop(null);
    }
  };

  // 선택한 상위 분류 항목 중 하위 분류 일치분 (all 이면 하위 분류 필터 없음)
  const filteredItems = GALLERY_DATA.filter(item =>
    item.topCategory === selectedTop &&
    (selectedSub === 'all' ? true : (selectedSub ? item.categories.includes(selectedSub) : true))
  );

  return (
    <div className="h-full flex flex-col animate-fade-in overflow-hidden">
      <div className="mb-4 p-4 bg-cyan-950/20 border border-cyan-900/50 rounded-lg shrink-0">
        <h3 className="orbitron text-cyan-400 font-bold tracking-widest mb-1 flex items-center gap-2">
          <span className="text-xl">◰</span>{t('gallery.neural_gallery')}
        </h3>
        <div className="flex items-center gap-2 text-[9px] font-mono text-cyan-700">
          <span className={!selectedTop ? 'text-cyan-400' : ''}>{t('gallery.root')}</span>
          {selectedTop && <><span className="opacity-30">/</span> <span className={!selectedSub ? 'text-cyan-400' : ''}>{selectedTop}</span></>}
          {selectedSub && <><span className="opacity-30">/</span> <span className={!selectedItem ? 'text-cyan-400' : ''}>{selectedSub.toUpperCase()}</span></>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar pr-2">
        {!gallery && (
          <div className="p-10 text-center text-gray-600 font-mono text-xs italic">
            {failed ? t('gallery.no_data_found') : t('gallery.loading_data')}
          </div>
        )}
        <AnimatePresence mode="wait">
          {!selectedTop ? (
            <motion.div
              key="top"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="grid grid-cols-1 gap-3"
            >
              {TOP_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => handleTopClick(cat.id)}
                  className="w-full text-left p-5 bg-black/40 border border-cyan-900/30 rounded-lg hover:border-cyan-400 hover:bg-cyan-900/10 transition-all group"
                >
                  <div className="flex items-center gap-4">
                    <div className="text-3xl opacity-50 group-hover:opacity-100 transition-opacity">{cat.icon}</div>
                    <div>
                      <h4 className="orbitron text-base font-black text-cyan-400 group-hover:text-cyan-300 transition-colors">
                        {cat.title}
                      </h4>
                      <p className="text-xs text-gray-500 font-mono mt-1">{cat.description}</p>
                    </div>
                  </div>
                </button>
              ))}
            </motion.div>
          ) : !selectedSub ? (
            <motion.div
              key="sub"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between mb-2 px-1">
                <div className="text-[10px] orbitron text-cyan-600 font-bold tracking-[0.2em]">{t('gallery.select_sub_category')}</div>
                <button onClick={handleBack} className="text-[10px] orbitron text-cyan-400 hover:underline">{t('gallery.back_to_root')}</button>
              </div>
              {SUB_CATEGORIES[selectedTop]?.map((sub) => (
                <button
                  key={sub.id}
                  onClick={() => handleSubClick(sub.id)}
                  className="w-full text-left p-4 bg-black/40 border border-cyan-900/30 rounded-md hover:border-cyan-500 hover:bg-cyan-900/10 transition-all group"
                >
                  <h4 className="orbitron text-sm font-bold text-cyan-400 group-hover:text-cyan-300 transition-colors">
                    {sub.title}
                  </h4>
                  <p className="text-[10px] text-gray-500 font-mono mt-1">{sub.description}</p>
                </button>
              ))}
            </motion.div>
          ) : !selectedItem ? (
            <motion.div
              key="list"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between mb-2 px-1">
                <div className="text-[10px] orbitron text-cyan-600 font-bold tracking-[0.2em]">
                  {SUB_CATEGORIES[selectedTop].find(s => s.id === selectedSub)?.title}{t('gallery.data_grid')}
                </div>
                <button onClick={handleBack} className="text-[10px] orbitron text-cyan-400 hover:underline">{t('gallery.back_to_sub')}</button>
              </div>
              
              {filteredItems.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredItems.map((item) => {
                    const isLocked = !!item.locked;
                    const lockTheme = isRowanEasterEggActive ? 'yellow' : 'red';
                    
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleItemClick(item)}
                        className={`group relative aspect-[3/4] rounded-lg overflow-hidden border transition-all ${
                          isLocked 
                            ? (lockTheme === 'yellow' 
                                ? 'border-yellow-900/40 bg-yellow-950/10 cursor-not-allowed' 
                                : 'border-red-900/40 bg-red-950/10 cursor-not-allowed')
                            : 'border-cyan-900/30 hover:border-cyan-400 hover:shadow-[0_0_15px_rgba(34,211,238,0.2)]'
                        }`}
                      >
                        {isLocked ? (
                          <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center">
                            <span className={`text-xl mb-1 ${lockTheme === 'yellow' ? 'text-yellow-500' : 'text-red-600'}`}>🔒</span>
                            <span className={`orbitron text-[8px] font-black ${lockTheme === 'yellow' ? 'text-yellow-500' : 'text-red-500'}`}>{t('gallery.data_locked')}</span>
                          </div>
                        ) : (
                          <>
                            <img 
                              src={item.thumbUrl ?? item.imageUrl} 
                              alt={item.title ?? ''} 
                              className="w-full h-full object-cover grayscale-[0.3] group-hover:grayscale-0 transition-all duration-500 group-hover:scale-110"
                              referrerPolicy="no-referrer"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
                            <div className="absolute bottom-0 left-0 right-0 p-2 transform translate-y-1 group-hover:translate-y-0 transition-transform">
                              <div className="orbitron text-[9px] font-black text-white truncate drop-shadow-md">{item.title}</div>
                              <div className="text-[7px] text-cyan-400 font-mono uppercase tracking-tighter opacity-0 group-hover:opacity-100 transition-opacity">{t('gallery.k001')}</div>
                            </div>
                          </>
                        )}
                        
                        {/* 호버 시 스캔라인 효과 */}
                        {!isLocked && (
                          <div className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-20 transition-opacity">
                            <div className="w-full h-1 bg-cyan-400 absolute top-0 animate-[scan_2s_linear_infinite]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="p-10 text-center text-gray-600 font-mono text-xs italic">{t('gallery.no_data_found_in_this')}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="detail"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="bg-black/60 border border-cyan-500/30 rounded-lg overflow-hidden flex flex-col"
            >
              <div className="p-4 border-b border-cyan-500/30 flex justify-between items-center bg-cyan-950/20 sticky top-0 z-10 backdrop-blur-md">
                <h4 className="orbitron text-sm md:text-lg font-black text-cyan-400 tracking-tighter">
                  {selectedItem.detailTitle ?? selectedItem.title}
                </h4>
                <button 
                  onClick={handleBack}
                  className="px-3 py-1 text-[10px] font-bold orbitron bg-cyan-900/50 border border-cyan-500 text-cyan-400 hover:bg-cyan-500 hover:text-black transition-all rounded"
                >{t('gallery.back')}
                </button>
              </div>
              
              <div className="p-4 md:p-6 space-y-6">
                <div className="w-full rounded-lg border border-cyan-500/20 overflow-hidden bg-gray-900 shadow-[0_0_30px_rgba(0,243,255,0.1)]">
                  <img 
                    src={shownImage(selectedItem, imageNo)} 
                    alt={selectedItem.title} 
                    className="w-full h-auto max-h-[70vh] object-contain mx-auto block"
                    referrerPolicy="no-referrer"
                  />
                </div>
                
                {selectedItem.images && selectedItem.images.length > 1 && (
                  <div className="flex items-center justify-center gap-2">
                    {selectedItem.images.map(image => {
                      const active = shownImage(selectedItem, imageNo) === image.url;
                      return (
                        <button key={image.no} onClick={() => { playSound('click'); setImageNo(image.no); }}
                          className={`w-9 h-9 orbitron text-sm font-black border transition-all ${active ? 'bg-cyan-500 text-black border-cyan-300 shadow-[0_0_12px_rgba(0,243,255,0.5)]' : 'bg-black/60 text-cyan-400 border-cyan-900 hover:border-cyan-400'}`}>
                          {image.no}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-4 pb-4">
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-gradient-to-r from-cyan-500/50 to-transparent"></div>
                    <span className="orbitron text-[10px] text-cyan-500 font-bold tracking-[0.3em]">{t('gallery.data_description')}</span>
                    <div className="h-px flex-1 bg-gradient-to-l from-cyan-500/50 to-transparent"></div>
                  </div>
                  
                  <p className="text-gray-300 text-sm leading-relaxed font-sans break-keep">
                    {selectedItem.description}
                  </p>

                  {selectedItem.look && Object.keys(selectedItem.look).length > 0 && (
                    <div className="mt-4 border border-cyan-900/40 bg-black/40 rounded">
                      <div className="orbitron text-[9px] tracking-[0.25em] text-cyan-600 px-3 pt-2">{t('gallery.look')}</div>
                      <dl className="p-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                        {Object.entries(selectedItem.look).map(([label, value]) => (
                          <React.Fragment key={label}>
                            <dt className="font-mono text-[11px] text-gray-500 pt-0.5">{label}</dt>
                            <dd className="text-gray-300 break-keep">{value}</dd>
                          </React.Fragment>
                        ))}
                      </dl>
                    </div>
                  )}

                  {activeComments.length > 0 && (
                    <div className="mt-8 space-y-4">
                      <div className="flex items-center gap-2">
                        <div className="h-px flex-1 bg-gradient-to-r from-pink-500/50 to-transparent"></div>
                        <span className="orbitron text-[9px] text-pink-500 font-bold tracking-[0.2em]">{t('gallery.neural_comments')}</span>
                        <div className="h-px flex-1 bg-gradient-to-l from-pink-500/50 to-transparent"></div>
                      </div>
                      <div className="space-y-2">
                        {activeComments.map((comment, idx) => (
                          <div key={idx} className="p-3 bg-black/40 border-l-2 border-pink-900/50 rounded-r flex flex-col gap-1">
                            <span className={`font-mono text-[10px] font-bold ${comment.color}`}>
                              {comment.author}
                            </span>
                            <p className="text-gray-400 text-xs font-sans">
                              {comment.content}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="p-3 bg-cyan-950/10 border border-cyan-900/30 rounded font-mono text-[9px] text-cyan-700">{t('gallery.k002')} {shownLabel(selectedItem, imageNo)}<br/>{t('gallery.k003')} {selectedTop}<br/>{t('gallery.k004')} {SUB_CATEGORIES[selectedTop!].find(s => s.id === selectedSub)?.title}<br/>{t('gallery.k005')}<br/>{t('gallery.k006')} {relationships.find(r => r.targetName.includes((selectedItem.title ?? '').split(' ')[0]) || r.targetId === selectedItem.characterId)?.affinity || t('gallery.n_a')}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default GalleryDisplay;
