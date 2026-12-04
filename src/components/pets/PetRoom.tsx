import { useEffect, useState } from 'react';
import { ArrowLeft, Heart, PawPrint, Gift } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePetStore } from '../../store/usePetStore';
import { usePetBondStore } from '../../store/usePetBondStore';
import { findPet, PET_TIERS, type Pet, type PetId } from './petCatalog';
import { PetSprite } from './PetSprite';
import { PetRoomPlayStage } from './PetRoomPlayStage';
import { PetRoomEvolution } from './PetRoomEvolution';
import { PetBondTasks } from './PetBondTasks';
import './petRoom.css';

function RoomScene() {
  return <svg className="pet-room-scene" viewBox="0 0 860 416" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="pet-room-wall" x2="0" y2="1"><stop stopColor="#172f31"/><stop offset="1" stopColor="#294942"/></linearGradient>
      <linearGradient id="pet-room-floor" x2="0" y2="1"><stop stopColor="#483832"/><stop offset="1" stopColor="#8b6050"/></linearGradient>
      <linearGradient id="pet-room-sky" x2="0" y2="1"><stop stopColor="#203b54"/><stop offset="1" stopColor="#6f908c"/></linearGradient>
      <radialGradient id="pet-room-lamp"><stop stopColor="#ffdb9b" stopOpacity=".28"/><stop offset="1" stopColor="#ffd393" stopOpacity="0"/></radialGradient>
      <pattern id="pet-room-board" width="40" height="32" patternUnits="userSpaceOnUse"><path d="M0 0H40M0 16H40M10 0v16M28 16v16" stroke="#0e292a" strokeOpacity=".27" fill="none"/></pattern>
      <clipPath id="pet-room-window"><rect x="338" y="44" width="184" height="153" rx="29"/></clipPath>
    </defs>
    <path fill="url(#pet-room-wall)" d="M0 0h860v269H0z"/>
    <path fill="url(#pet-room-board)" opacity=".65" d="M0 0h860v255H0z"/>
    <path fill="#1e3433" d="M0 211h860v52H0z"/>
    <path fill="#37534a" d="M0 207h860v6H0z"/>
    <path d="M28 216v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43m41-43v43" stroke="#243f3c" strokeWidth="3"/>
    <path fill="url(#pet-room-floor)" d="M0 258h860v158H0z"/>
    <path d="M0 258h860m-860 22h860m-860 28h860m-860 38h860m-860 51h860M381 258 310 416m169-158 70 158M271 258 86 416m503-158 185 158M165 258-80 359m775-101 245 101" stroke="#302b2a" strokeOpacity=".35" strokeWidth="2"/>
    <g clipPath="url(#pet-room-window)">
      <path fill="url(#pet-room-sky)" d="M338 44h184v153H338z"/>
      <circle cx="474" cy="80" r="17" fill="#f3d6a6"/>
      <circle cx="480" cy="75" r="16" fill="#405a69"/>
      <path d="M354 78h4m-2-2v4m38-14h4m-2-2v4m115 30h4m-2-2v4m-66-42h3m-1.5-1.5v3" fill="none" stroke="#e5d7b2" strokeWidth="1.7"/>
      <path fill="#2c5658" d="M330 159l40-40 23 10 34-29 32 32 22-14 51 42v42H330z"/>
      <path fill="#1c4648" d="m322 189 37-33 26 9 34-20 28 19 28-17 56 25v30H322z"/>
      <path fill="#83a889" d="M340 176c26-7 51 4 81-3s57-5 101 7v20H340z"/>
    </g>
    <rect x="337" y="43" width="186" height="154" rx="30" fill="none" stroke="#11282b" strokeWidth="15"/>
    <rect x="337" y="43" width="186" height="154" rx="30" fill="none" stroke="#b78e67" strokeWidth="7"/>
    <path d="M430 43v153m-89-69h179" stroke="#aa7c58" strokeWidth="6"/>
    <path d="M330 201h200" stroke="#c69a70" strokeWidth="9" strokeLinecap="round"/>
    <path d="M339 206h183" stroke="#122725" strokeWidth="4"/>
    <ellipse cx="430" cy="336" rx="157" ry="38" fill="#3d302c" opacity=".42"/>
    <ellipse cx="430" cy="333" rx="144" ry="36" fill="#224c48"/>
    <ellipse cx="430" cy="331" rx="135" ry="31" fill="#416e61" stroke="#799981" strokeWidth="2"/>
    <path d="M342 331h176m-139-12-17 24m119-24 17 24m-68-29v34" stroke="#b0b9a0" strokeOpacity=".6" strokeWidth="1.8"/>
    <g strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="230" cy="181" rx="110" ry="120" fill="url(#pet-room-lamp)"/>
      <path d="M231 139v142m-19 0h38" stroke="#c89765" strokeWidth="4"/>
      <path d="M213 118h36l12 31h-59z" fill="#e9b779" stroke="#8a5f46" strokeWidth="3"/>
      <path d="M224 122h14l6 23h-25z" fill="#f6cf98" opacity=".65"/>
      <path d="M147 254h84m-77-6h64m-64 5v31m68-30v30" stroke="#382c28" strokeWidth="5"/>
      <rect x="151" y="231" width="73" height="22" rx="7" fill="#876252" stroke="#513c35" strokeWidth="3"/>
      <path d="M154 240h68" stroke="#bd8366" strokeWidth="3"/>
      <path d="M599 157h117" stroke="#172728" strokeWidth="10"/>
      <path d="M598 153h119" stroke="#ac7e5f" strokeWidth="7"/>
      <path d="M606 158v12m99-12v12" stroke="#4d3b36" strokeWidth="4"/>
      <path d="M629 147l9-17m-1 17 8-17m-7 20h10" stroke="#e1c38f" strokeWidth="3"/>
      <path d="M672 125h12l-2 18h-8z" fill="#b8a36b"/>
      <path d="M671 129h-5v7l7 2m11-9h5v7l-7 2m-4 4v8m-7 0h13" stroke="#d1ba7e" strokeWidth="2.5"/>
      <ellipse cx="638" cy="212" rx="13" ry="23" transform="rotate(22 638 212)" fill="none" stroke="#b98f69" strokeWidth="3"/>
      <path d="m626 221 19-24m-17 4 17 18m-16 36 8-22" stroke="#a5795f" strokeWidth="2.5"/>
      <path d="M699 250c0-28-11-42-25-49 4 15 11 28 25 37-1-19 6-37 16-46 0 20-5 34-15 44 7-16 21-21 32-21-8 13-17 18-31 23l-1 12" fill="#4c806d" stroke="#4c806d" strokeWidth="2"/>
      <path d="M683 245h32l-6 32h-20z" fill="#b77860" stroke="#764e43" strokeWidth="3"/>
      <path d="M681 247h36" stroke="#cc9575" strokeWidth="5"/>
    </g>
  </svg>;
}

export function PetRoom() {
  const inventory = usePetStore(s => s.inventory);
  const equipped = usePetStore(s => s.preferences.equipped_pet_id);
  const visible = usePetStore(s => s.preferences.visible);
  const busy = usePetStore(s => s.busy);
  const config = usePetStore(s => s.config);
  const message = usePetStore(s => s.message);
  const snapshot = usePetBondStore(s => s.snapshot);
  const status = usePetBondStore(s => s.status);
  const refresh = usePetBondStore(s => s.refresh);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(false);
  useEffect(() => { void refresh(); }, [refresh]);
  const owned = inventory.map(x => findPet(x.pet_id)).filter((x): x is Pet => Boolean(x));
  const pet = owned.find(x => x.id === equipped);

  async function switchCompanion(petId: PetId) {
    const store = usePetStore.getState();
    if (store.busy || !store.config || store.preferences.equipped_pet_id === petId) return;
    setSwitchError(false);
    setSwitching(true);
    try {
      const saved = await store.savePreferences({ ...store.preferences, equipped_pet_id: petId });
      if (!saved) setSwitchError(true);
    } finally {
      setSwitching(false);
    }
  }
  const bond = pet && snapshot ? snapshot.points[pet.id] ?? 0 : null;

  return <section aria-label="寵物房間" className="pet-room">
    <header className="pet-room-heading">
      <Link to="/member/dashboard" className="pet-room-back"><ArrowLeft size={15} aria-hidden="true" />回儀表板</Link>
      <div className="pet-room-title-bar">
        <h1><PawPrint size={25} aria-hidden="true" />寵物房間</h1>
        <button type="button" className="pet-room-gacha" onClick={()=>usePetStore.getState().open('gacha')} aria-haspopup="dialog">
          <Gift size={17} aria-hidden="true" />寵物扭蛋
        </button>
      </div>
    </header>
    <div className="pet-room-view">
      <PetRoomPlayStage key={pet?.id ?? "empty"} pet={pet}><RoomScene /></PetRoomPlayStage>
      <div className="pet-room-status" aria-live="polite">
        {pet ? <>
          <div className="pet-room-petname"><h2>{pet.name}</h2><span className="pet-room-rank" style={{color:PET_TIERS[pet.rarity].color}}>{pet.rarity}</span>
          <span className="pet-room-tag">{visible ? '陪伴中' : '已隱藏陪伴'}</span></div>
          <div className="pet-room-progress">
            <div><span><Heart size={16} aria-hidden="true" />親密度</span><strong>{bond !== null ? bond+' / 180' : status==='unavailable' ? '暫時無法讀取' : '讀取中…'}</strong></div>
            {bond !== null && <progress value={bond} max={180} aria-label={pet.name+'的親密度'} />}
          </div>
        </> : <p>{config ? owned.length ? '還沒有選擇陪伴寵物，從下方選一隻吧。' : '房間裡還沒有寵物。' : message || '正在載入寵物…'}</p>}
      </div>
    </div>
    {pet && <PetRoomEvolution key={pet.id} pet={pet} bond={bond} />}
    {owned.length > 0 && <div className="pet-room-switcher">
      <div className="pet-room-switch-head"><h2>切換陪伴寵物</h2><span>{owned.length} 隻</span></div>
      <ul aria-label="已擁有的寵物" className="pet-room-list">
        {owned.map(item=><li key={item.id}><button type="button" aria-pressed={equipped===item.id} disabled={busy || switching || !config} onClick={()=>void switchCompanion(item.id)} aria-label={'選擇'+item.name+'陪伴'}>
          <PetSprite pet={item} still /><span>{item.name}</span>
        </button></li>)}
      </ul>
      {(switching || switchError) && <p className="pet-room-note" role="status">
        {switching ? '正在切換陪伴寵物…' : '切換沒有儲存，請再試一次。'}
      </p>}
    </div>}
    <PetBondTasks />
  </section>;
}
