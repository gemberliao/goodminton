import { useEffect, useRef, useState } from 'react';
import { Check, Coins, LockKeyhole, PawPrint, X } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { usePetStore, type DrawCount, type PetPrize } from '../../store/usePetStore';
import { findPet, PET_ACTIONS, PET_ACTION_LABELS, PET_CATALOG, PET_RARITIES, PET_TIERS, type Pet, type PetAction, type PetRarity } from './petCatalog';
import { useNavigate } from 'react-router-dom';
import { PetSprite } from './PetSprite';

const REVEAL_MS = 1600;
const LOCKED_PET_NAME = '未解鎖寵物';

function PetPortrait({pet, locked, scale = 1}: {pet: Pet; locked: boolean; scale?: 1 | 2}) {
  if (!locked) return <PetSprite pet={pet} still scale={scale} />;
  return <span className="pet-silhouette" aria-hidden="true"><PetSprite pet={pet} still scale={scale} /></span>;
}

export default function PetPanel() {
  const navigate = useNavigate();
  const { panel, open, config, inventory, fragments, preferences, pending, busy, message, draw, redeem, refresh, savePreferences } = usePetStore();
  const balance = useAppStore((state) => state.coinWallets.find((wallet) => wallet.user_id === state.currentUser.id)?.balance ?? 0);
  const dialog = useRef<HTMLElement>(null);
  const detail = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<PetRarity | 'all'>('all');
  const [selected, setSelected] = useState<string | null>(null);
  const [previewAction, setPreviewAction] = useState<PetAction>('idle');
  const [previewRun, setPreviewRun] = useState(0);
  const [prizes, setPrizes] = useState<PetPrize[] | null>(null);
  const [revealed, setRevealed] = useState(false);
  const owned = new Map(inventory.map((pet) => [pet.pet_id, pet.quantity]));
  const hiddenUntilReveal = new Set(!revealed ? prizes?.filter(prize => prize.is_new).map(prize => prize.pet_id) : []);
  const isOwned = (id: Pet['id']) => owned.has(id) && !hiddenUntilReveal.has(id);
  const selectedPet = findPet(selected);
  const redeemCost = selectedPet ? config?.redeemCosts?.[selectedPet.rarity] : undefined;
  const revealRarity = [...PET_RARITIES].reverse().find((rarity) =>
    prizes?.some((prize) => findPet(prize.pet_id)?.rarity === rarity)) ?? 'N';
  const earnedFragments = prizes?.reduce((sum, prize) => sum + (prize.fragments_earned ?? 0), 0) ?? 0;

  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector('button')?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);

  useEffect(() => {
    if (!prizes || revealed) return;
    const timer = window.setTimeout(() => setRevealed(true), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [prizes, revealed]);

  useEffect(() => {
    if (panel === 'collection' && selected) detail.current?.scrollIntoView({ block: 'nearest' });
  }, [panel, selected]);

  const beginDraw = async (count: DrawCount) => {
    const result = await draw(count);
    if (!result) return;
    setRevealed(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setPrizes(result.results);
  };

  return (
    <div className="pet-backdrop">
      <section ref={dialog} className="pet-panel" role="dialog" aria-modal="true" aria-labelledby="pet-panel-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) {
            event.stopPropagation();
            if (prizes) setPrizes(null);
            else open(null);
          }
          if (event.key !== 'Tab') return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
          const first = buttons[0];
          const last = buttons.at(-1);
          if (event.shiftKey && document.activeElement === first && last) { event.preventDefault(); last.focus(); }
          else if (!event.shiftKey && document.activeElement === last && first) { event.preventDefault(); first.focus(); }
        }}>
        <header className="pet-panel__header">
          <PawPrint className="size-5 shrink-0 text-emerald-300" aria-hidden="true" />
          <h2 id="pet-panel-title">寵物</h2>
          <span className="pet-panel__dock" data-pet-panel-dock aria-hidden="true" />
          {panel !== 'room' && <span className="pet-balance" aria-label={`目前有 ${balance} 枚金幣`}>
            <Coins className="size-4" aria-hidden="true" />{balance.toLocaleString()}
          </span>}
          <button type="button" className="pet-close" aria-label="關閉寵物" disabled={busy} onClick={() => open(null)}>
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        <nav className="pet-tabs" aria-label="寵物頁籤">
          <button type="button" aria-pressed={panel === 'gacha'} onClick={() => open('gacha')}>寵物扭蛋</button>
          <button type="button" aria-pressed={panel === 'collection'} onClick={() => open('collection')}>寵物圖鑑</button>
          <button type="button" onClick={() => { open(null); navigate('/member/pets'); }}>寵物房間</button>
        </nav>
        <div className="pet-panel__scroll">
          {panel !== 'room' && message && <p className="pet-status" role="status">{message}
            {!config && <button type="button" onClick={() => void refresh()}>重新載入</button>}
          </p>}
          {panel !== 'room' && config?.redeemCosts && (
            <p className="pet-status">
              通用碎片：<strong>{fragments.toLocaleString()}</strong>
              {panel === 'gacha' && (
                <> · 重複寵物自動轉為碎片，可到圖鑑兌換
                  <button type="button" onClick={() => open('collection')}>前往兌換</button>
                </>
              )}
            </p>
          )}
          {panel === 'gacha' ? (
            <>
              <div className="pet-gacha">
                <div className={`pet-machine${prizes && !revealed ? ' pet-machine--drawing' : ''}`}
                  data-rarity={prizes && !revealed ? revealRarity : undefined} aria-hidden="true">
                  <span className="pet-machine__glass"><i /><i /><i /><i /><i /><i /></span>
                  <span className="pet-machine__base"><i /><b /></span>
                  {prizes && !revealed && <>
                    <span className="pet-capsule" />
                    <span className="pet-capsule-fx"><i /><i /><i /><i /><i /><i /></span>
                  </>}
                </div>
                <div className="pet-gacha__actions">
                  {pending ? (
                    <button type="button" className="pet-primary" disabled={busy || !config}
                      onClick={() => void beginDraw(pending.count)}>
                      {busy ? '確認抽取中…' : `繼續確認${pending.count === 1 ? '單抽' : '十連抽'}`}
                    </button>
                  ) : ([1, 10] as const).map((count) => {
                    const cost = config?.[count === 1 ? 'single' : 'ten'];
                    return <button key={count} type="button" className="pet-primary"
                      disabled={busy || Boolean(prizes) || cost === undefined || balance < cost}
                      onClick={() => void beginDraw(count)}>
                      {count === 1 ? '單抽' : '十連抽'}
                      <span>{cost === undefined ? '—' : `${cost.toLocaleString()} 枚金幣`}</span>
                    </button>;
                  })}
                </div>
              </div>
              {prizes && (
                <section className="pet-results" aria-label="抽取結果">
                  {!revealed ? (
                    <div className="pet-reveal-wait" role="status">
                      <span>扭蛋開箱中</span>
                      <button type="button" onClick={() => setRevealed(true)}>跳過動畫</button>
                    </div>
                  ) : (
                    <>
                      <header><h3>抽取結果{earnedFragments > 0 && ` · +${earnedFragments} 碎片`}</h3><button type="button" onClick={() => setPrizes(null)}>完成</button></header>
                      <div className="pet-results__grid">
                        {prizes.map((prize, index) => {
                          const pet = findPet(prize.pet_id);
                          if (!pet) return null;
                          return <div key={index} className="pet-prize" data-rarity={pet.rarity} data-pet={pet.id} style={{ animationDelay: `${index * 45}ms` }}>
                            {prize.is_new && <span className="pet-new">NEW</span>}
                            <div className="pet-prize__stage">
                              <span className="pet-prize__glints" aria-hidden="true"><i /><i /><i /><i /></span>
                              <PetSprite pet={pet} action="jump" once />
                            </div>
                            <strong>{pet.name}</strong>
                            <small>{PET_TIERS[pet.rarity].label} {pet.rarity}</small>
                            {Boolean(prize.fragments_earned) && <small>重複 · +{prize.fragments_earned} 碎片</small>}
                          </div>;
                        })}
                      </div>
                      <button type="button" className="pet-text-button" onClick={() => open('collection')}>前往寵物圖鑑</button>
                    </>
                  )}
                </section>
              )}
              <h3 className="pet-section-title">本期寵物池</h3>
              {PET_RARITIES.map((rarity) => {
                const pool = PET_CATALOG.filter((pet) => pet.rarity === rarity);
                const rate = config?.rates[rarity];
                return <section key={rarity} className="pet-pool" data-rarity={rarity}>
                  <header><strong>{PET_TIERS[rarity].label} {rarity}</strong><span>{rate === undefined ? '—' : `${rate}% · 單隻 ${rate / pool.length}%${config?.fragmentRewards ? ` · 重複 +${config.fragmentRewards[rarity]} 碎片` : ''}`}</span></header>
                  <div className="pet-pool__grid">
                    {pool.map((pet) => <div key={pet.id}>
                      <PetPortrait pet={pet} locked={!isOwned(pet.id)} />
                      <span>{isOwned(pet.id) ? pet.name : LOCKED_PET_NAME}</span>
                    </div>)}
                  </div>
                </section>;
              })}
            </>
          ) : (
            <>
              <div className="pet-collection-controls">
                <strong>收藏 {owned.size - hiddenUntilReveal.size}/{PET_CATALOG.length}</strong>
                <label><input type="checkbox" checked={preferences.visible} disabled={busy || !config}
                  onChange={(event) => void savePreferences({ ...preferences, visible: event.currentTarget.checked })} />全站顯示寵物</label>
              </div>
              <nav className="pet-filters" aria-label="篩選寵物稀有度">
                {(['all', ...PET_RARITIES] as const).map((rarity) => (
                  <button key={rarity} type="button" aria-pressed={filter === rarity}
                    onClick={() => { setFilter(rarity); setSelected(null); }}>{rarity === 'all' ? '全部' : rarity}</button>
                ))}
              </nav>
              {selectedPet && isOwned(selectedPet.id) && (
                <section ref={detail} className="pet-detail" data-rarity={selectedPet.rarity} aria-label={`${selectedPet.name} 動畫預覽`}>
                  <PetSprite key={previewRun} pet={selectedPet} action={previewAction} scale={2} />
                  <div>
                    <h3>{selectedPet.name} <small>{selectedPet.englishName}</small></h3>
                    <div className="pet-filters" aria-label="預覽動作">
                      {PET_ACTIONS.map((action) => <button key={action} type="button" aria-pressed={previewAction === action}
                        onClick={() => {
                          setPreviewAction(action);
                          setPreviewRun((current) => current + 1);
                        }}>{PET_ACTION_LABELS[action]}</button>)}
                    </div>
                    <button type="button" className="pet-primary" disabled={busy || !config}
                      onClick={() => void savePreferences({
                        ...preferences, equipped_pet_id: preferences.equipped_pet_id === selectedPet.id ? null : selectedPet.id,
                      })}>
                      {preferences.equipped_pet_id === selectedPet.id ? '取消陪伴' : '選擇陪伴'}
                    </button>
                  </div>
                </section>
              )}
              {selectedPet && !isOwned(selectedPet.id) && redeemCost !== undefined && (
                <section ref={detail} className="pet-detail" data-rarity={selectedPet.rarity} aria-label={`兌換${LOCKED_PET_NAME}`}>
                  <PetPortrait pet={selectedPet} locked scale={2} />
                  <div>
                    <h3>{LOCKED_PET_NAME} <small>{selectedPet.rarity}</small></h3>
                    <button type="button" className="pet-primary" disabled={busy || Boolean(pending) || hiddenUntilReveal.has(selectedPet.id) || fragments < redeemCost}
                      onClick={() => void redeem(selectedPet.id)}>
                      {fragments < redeemCost ? `還差 ${redeemCost - fragments} 碎片` : `用 ${redeemCost} 碎片兌換`}
                    </button>
                    {pending && <small>請先回扭蛋頁確認上一筆抽取。</small>}
                  </div>
                </section>
              )}
              {PET_RARITIES.filter((rarity) => filter === 'all' || filter === rarity).map((rarity) => (
                <section key={rarity} className="pet-pool" data-rarity={rarity}>
                  <header><strong>{PET_TIERS[rarity].label} {rarity}</strong></header>
                  <div className="pet-pool__grid">
                    {PET_CATALOG.filter((pet) => pet.rarity === rarity).map((pet) => {
                      const quantity = isOwned(pet.id) ? owned.get(pet.id) ?? 0 : 0;
                      const equipped = preferences.equipped_pet_id === pet.id;
                      return <button type="button" key={pet.id} className="pet-card" disabled={!quantity && !config?.redeemCosts}
                        aria-pressed={selected === pet.id} data-locked={quantity === 0 || undefined}
                        onClick={() => { setSelected(pet.id); setPreviewAction('idle'); }}>
                        <span className="pet-card__sprite"><PetPortrait pet={pet} locked={!quantity} />
                          {!quantity && <LockKeyhole className="pet-card__lock" aria-hidden="true" />}</span>
                        <strong>{quantity ? pet.name : LOCKED_PET_NAME}</strong>
                        <small>{quantity && equipped ? <><Check className="size-3" aria-hidden="true" />陪伴中 · {quantity}</> : quantity ? `持有 ${quantity}` : config?.redeemCosts ? `兌換 ${config.redeemCosts[rarity]} 碎片` : '未解鎖'}</small>
                      </button>;
                    })}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
