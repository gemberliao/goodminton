import {useEffect,useRef,useState} from 'react';
import {Heart, Sparkles, Trophy} from 'lucide-react';
import type {PetId,Pet,PetAction} from './petCatalog';
import {findPet,PET_CATALOG} from './petCatalog';
import {PetSprite} from './PetSprite';
import {BOND_LEVELS,petBondLevel,petReactions} from './petBond';
import {usePetBond,initialProgress,type BondSlot} from '../../store/usePetBond';
import {usePetStore} from '../../store/usePetStore';

const slots=[1,2,3] as const;
const slotsLabels=['窗邊軟墊','球場旁座位','角落小窩'];
const dog='shiba';
const entrance = {
  'orange-cat':'scarf',
  'frost-penguin':'ice',
  'aegis-turtle':'shield',
  'azure-dragon':'scales',
} as const;
function AwakenEntrance({pet}:{pet:Pet}) {
  const theme=entrance[pet.id as keyof typeof entrance]??'spark';
  return <svg className="pet-awaken-entrance" data-theme={theme} viewBox="0 0 176 110" aria-hidden="true">
    {theme==='scarf' ? <path fill="currentColor" d="M11 72 Q43 29 87 51 T161 34 l-7 17 Q118 77 81 66 T19 84Z"/>
      : theme==='shield' ? <path fill="currentColor" d="M88 10 128 29l-5 39-35 26-35-26-5-39Z M88 19 58 34l6 29 24 20 24-20 6-29Z" fillRule="evenodd"/>
      : theme==='ice' ? <><path fill="currentColor" d="m18 78 8-26 16 16-9 24Z m113 3 10-28 15 10-5 29Z"/><path fill="#d7fbff" d="m21 78 8-18 4 15-5 10Z m115 2 7-22 3 17-3 10Z"/></>
      : theme==='scales' ? <><path fill="currentColor" d="m14 62 16-24 15 21-16 17Z m31-28 14-18 14 17-18 16Z m69 28 14-22 17 11-17 21Z m15 18 13-12 12 11-16 13Z"/><path fill="#d0f7ff" d="m26 51 5-9 4 9-6 8Z m94 1 8-9 5 8-7 9Z"/></>
      : <path fill="currentColor" d="m22 42 5-10 5 10-5 10Z m120 19 6-12 6 12-6 12Z m-25-34 4-7 4 7-4 8Z"/>}
  </svg>;
}
type Style = {action:PetAction; key:number};

export function CatchShuttle({busy,completed,earnsBond,onFinish}:{
  busy:boolean;completed:boolean;earnsBond:boolean;onFinish:(caught:boolean)=>void;
}) {
  const [playing,setPlaying]=useState(false);
  const [lowMotion,setLowMotion]=useState(false);
  const [result,setResult]=useState('');
  const start=useRef(0);
  const last=useRef<HTMLSpanElement>(null);
  const done=useRef(false);
  const finish=(caught:boolean)=>{
    if(done.current)return;
    done.current=true;setPlaying(false);
    setResult(caught?'接到了！':earnsBond?'差一點！陪牠玩也算。':'差一點，下次再試。');
    onFinish(caught);
  };
  useEffect(()=>{
    if(!playing||lowMotion)return;
    let frame=0;
    const tick=(ts:number)=>{
      const cursor=Math.min(1,(ts-start.current)/1700);
      last.current?.style.setProperty('--catch-x',`${cursor*100}%`);
      if(cursor===1){finish(false);return;}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
    // Freeze the round's onFinish callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[playing,lowMotion]);
  const begin=()=>{
    if(busy||playing)return;
    done.current=false;start.current=performance.now();
    setLowMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    setPlaying(true);setResult('');
  };
  return <div className="pet-bond-catch">
    {playing ? <>
      {!lowMotion && <div className="pet-catch-track" aria-hidden="true"><i/><span ref={last}>◆</span></div>}
      <button type="button" className="pet-primary" autoFocus onClick={()=>{
        const t=(performance.now()-start.current)/1700;
        finish(lowMotion||(t>=.57&&t<=.80));
      }}>接球！</button>
      <small>{lowMotion?'按一下和寵物玩。':'光點進入綠色區域時按接球。'}</small>
    </> : <button type="button" className="pet-primary" disabled={busy} onClick={begin}>
      {!earnsBond?'玩接羽球（不加分）':completed?'再玩一次接羽球':'玩接羽球 · +8'}
    </button>}
    {result&&<small role="status">{result}</small>}
  </div>;
}

export function PetBondPanel({roomMode}:{roomMode:boolean}) {
  const {ready,busy,refresh,change,message,today,pets,room,wins,decor}=usePetBond();
  const {inventory,preferences,savePreferences,busy:petBusy,message:petMessage}=usePetStore();
  const [requested,setRequested]=useState<PetId|null>(null);
  const [displaySlot,setDisplaySlot]=useState<BondSlot>(1);
  const [style,setStyle]=useState<Style>({action:'idle',key:0});
  const [reaction,setReaction]=useState('');
  const [intro,setIntro]=useState(0);
  const owned=PET_CATALOG.filter(p=>inventory.some(i=>i.pet_id===p.id));
  const selected=owned.find(p=>p.id===requested)??owned.find(p=>p.id===preferences.equipped_pet_id)??owned[0];
  const isCompanion=Boolean(selected&&selected.id===preferences.equipped_pet_id);
  const progress=selected?pets[selected.id]??initialProgress:initialProgress;

  useEffect(()=>{void refresh();},[refresh]);
  useEffect(()=>{setStyle({action:'idle',key:0});setReaction('');setIntro(0);},[selected?.id]);
  useEffect(()=>{
    if(!intro)return;
    const timer=window.setTimeout(()=>setIntro(0),1250);
    return ()=>window.clearTimeout(timer);
  },[intro]);
  const play=(action:PetAction,phrase:string)=>{
    setStyle(prev=>({action,key:prev.key+1}));
    setReaction(phrase);
  };
  useEffect(()=>{
    if(style.action==='idle')return;
    const timer=window.setTimeout(()=>setStyle(previous=>({...previous,action:'idle'})),1350);
    return ()=>window.clearTimeout(timer);
  },[style]);
  if(!ready)return <p className="pet-status" role="status">{message||'正在載入寵物養成。'} <button type="button" onClick={()=>void refresh()}>重試</button></p>;
  if(!selected)return <p className="pet-status">先到扭蛋取得一隻寵物，就能開始培養默契。</p>;

  const pick=<label className="pet-bond-label">選擇寵物
    <select value={selected.id} onChange={e=>setRequested(e.currentTarget.value as PetId)} disabled={busy}>
      {owned.map(o=><option key={o.id} value={o.id}>{o.name}{o.id===preferences.equipped_pet_id?'（陪伴中）':''}</option>)}
    </select>
  </label>;
  const displayed = (pet:Pet) => pets[pet.id]?.showAwakened ?? false;
  if(roomMode)return <div className="pet-bond-panel">
    {message&&<p className="pet-status" role="status">{message}</p>}
    <div className="pet-room-banner">
      <div><small>GOODMINTON CLUBHOUSE</small><h3>寵物房間</h3></div>
      {decor!=='none'&&<div className="pet-room-trophy">{decor==='trophy'?<Trophy aria-hidden="true"/>:<span aria-hidden="true">{decor==='banner'?'⚑':'◆'}</span>}{decor==='trophy'?`${wins} 勝紀念獎盃`:decor==='banner'?'隊徽布旗':'羽球展示座'}</div>}
    </div>
    <div className="pet-room-grid">
      {slots.map((slot,i)=>{
        const pet=findPet(room[slot]??null);
        return <button type="button" className="pet-room-slot" key={slot} aria-pressed={displaySlot===slot} onClick={()=>setDisplaySlot(slot)}>
          {pet?<PetSprite pet={pet} action={displaySlot===slot?'idle':'sleep'} awakened={displayed(pet)}/>:<span className="pet-room-empty">＋</span>}
          <strong>{slotsLabels[i]}</strong><small>{pet?.name??'空位'}</small>
        </button>;
      })}
    </div>
    {pick}
    <div className="pet-bond-actions">
      <button type="button" className="pet-primary" disabled={busy} onClick={()=>void change(selected.id,'room_put',displaySlot)}>安排到{slotsLabels[displaySlot-1]}</button>
      <button type="button" className="pet-primary" disabled={busy||!room[displaySlot]} onClick={()=>void change(null,'room_remove',displaySlot)}>清空位置</button>
    </div>
    <label className="pet-bond-label">展示裝飾
      <select value={decor} disabled={busy} onChange={e=>void change(e.currentTarget.value as 'none'|'banner'|'shuttle'|'trophy','room_decor')}>
        <option value="none">不擺放</option><option value="banner">隊徽布旗</option><option value="shuttle">羽球展示座</option>
        <option value="trophy" disabled={wins===0}>紀念獎盃{wins===0?'（贏一場解鎖）':''}</option>
      </select>
    </label>
    <p>房間展示不影響全站陪伴，也沒有另外的養成數值。</p>
  </div>;

  const onCatch=(caught:boolean)=>{
    play(progress.points>=50 ? 'jump':'idle', progress.points>=50
      ? caught?`${selected.name} 跳起來和你擊掌！`:`${selected.name} 撿回羽球，再來一次！`
      : caught?'接到了！':'下次一定接得到。');
    if(isCompanion&&!today.catch)void change(selected.id,'catch');
  };
  return <div className="pet-bond-panel">
    {message&&<p className="pet-status" role="status">{message}</p>}
    {pick}
    {!isCompanion&&<div className="pet-status">
      <span>未設為陪伴。可以互動，但不會增加親密度。</span>
      <button type="button" disabled={busy||petBusy}
        onClick={()=>void savePreferences({...preferences,equipped_pet_id:selected.id})}>設為陪伴</button>
      {petMessage&&<span role="status">{petMessage}</span>}
    </div>}
    <section className="pet-bond-stage" data-rarity={selected.rarity} data-awakened={progress.showAwakened||undefined}>
      <button type="button" className="pet-bond-touch" aria-label={`摸摸${selected.name}`}
        onClick={()=>play(progress.points<20?'idle':selected.id===dog?'run':selected.id==='orange-cat'?'walk':'jump',
          progress.points<20?`${selected.name} 看了看你。`:`${selected.name}${petReactions[selected.id]}。`)}>
        {intro>0&&<AwakenEntrance key={intro} pet={selected}/>}
        <PetSprite key={style.key} pet={selected} action={style.action} awakened={progress.showAwakened} scale={2} once={style.action!=='idle'}/>
      </button>
      <div><strong>{selected.name}{progress.showAwakened?' · 覺醒':''}{isCompanion?' · 陪伴中':''}</strong>
        <small><Heart size={13} aria-hidden="true"/> {petBondLevel(progress.points).name} · {progress.points} / 180</small>
        <progress max={180} value={progress.points} aria-label="親密度"/>
      </div>
    </section>
    {reaction&&<p className="pet-bond-reaction" role="status">{reaction}</p>}
    <div className="pet-bond-daily">
      <span>{today.match?'✓':'○'} 今日首場完賽 +12</span>
      <span>{today.feed?'✓':'○'} 免費點心 +10</span>
      <span>{today.catch?'✓':'○'} 接羽球 +8</span>
    </div>
    <div className="pet-bond-actions">
      <button type="button" className="pet-primary" onClick={()=>play(progress.points<20?'idle':'jump',progress.points<20?'牠正在熟悉你。':`${selected.name}${petReactions[selected.id]}。`)}>摸摸</button>
      <button type="button" className="pet-primary" disabled={busy||petBusy||!isCompanion||Boolean(today.feed)}
        onClick={async()=>{if(await change(selected.id,'feed'))play('jump',`${selected.name} 把點心吃光了！`);}}>{!isCompanion?'設為陪伴後可餵食':today.feed?'今日點心已餵':'餵免費點心 · +10'}</button>
    </div>
    <CatchShuttle key={selected.id} busy={busy||petBusy} completed={Boolean(today.catch)} earnsBond={isCompanion} onFinish={onCatch}/>
    <p>只有陪伴中的寵物能加分。每日台北時間 00:00 重置，全帳號最多 +30；換寵物不會重置次數。</p>
    <ol className="pet-bond-levels">{BOND_LEVELS.map((level)=><li key={level.name} data-reached={progress.points>=level.points||undefined}>{level.points} · {level.name}</li>)}</ol>
    <button type="button" className="pet-primary pet-bond-awaken" disabled={busy||progress.points<180}
      onClick={async()=>{
        const result=await change(selected.id,progress.awakened?(progress.showAwakened?'original':'awakened'):'awaken');
        if(result?.state.pets[selected.id]?.showAwakened) { setIntro(Date.now()); play('jump',`${selected.name} 換上了覺醒造型！`); }
      }}><Sparkles size={16} aria-hidden="true"/>
      {progress.points<180?`累積 180 點解鎖覺醒`:!progress.awakened?'解鎖覺醒造型':progress.showAwakened?'切回原造型':'換上覺醒造型'}
    </button>
  </div>;
}
