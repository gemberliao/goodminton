import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { usePetBondStore, type BondActivity } from '../../store/usePetBondStore';
import { usePetStore } from '../../store/usePetStore';
import { getPetSprite, usePetArtVersion } from './petAssets';
import { companionFacingScale, directionToward, petActionDuration } from './petMotion';
import type { Pet, PetAction } from './petCatalog';
import { PetSprite } from './PetSprite';

type Position = { x: number; y: number };
type Press = { id: number; x: number; y: number; onPet: boolean; offset: Position; moved: boolean };
type Motion = Position & { action: PetAction; duration: number; facing: number; grabbed: boolean; serial: number; };
const START:Motion={x:50,y:76,action:'idle',duration:0,facing:-1,grabbed:false,serial:0};
const MIN_MOVE=7;
const ROOM_DROP_MS=280;
const ROOM_FLOOR_ADJUST_MS=180;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const limitFloor=(x:number)=>clamp(x,68,84);

export function PetRoomPlayStage({pet, children}: {pet?:Pet; children:ReactNode}) {
  usePetArtVersion(pet?.id ?? null);
  const [motion,setMotion]=useState(START);
  const latest=useRef(START);
  const stage=useRef<HTMLDivElement>(null);
  const actor=useRef<HTMLDivElement>(null);
  const press=useRef<Press|null>(null);
  const timer=useRef<number|undefined>(undefined);
  function clear(){window.clearTimeout(timer.current);timer.current=undefined;}
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);

  function update(next:Partial<Motion>){
    latest.current={...latest.current,...next};
    setMotion(latest.current);
  }
  function record(kind:Exclude<BondActivity,'match'>){
    if(!pet)return;
    const {preferences}=usePetStore.getState();
    if(preferences.visible&&preferences.equipped_pet_id===pet.id)void usePetBondStore.getState().record(kind,pet.id);
  }
  function whenSettled(ms:number, kind?:Exclude<BondActivity,'match'>){
    clear();
    if(reduceMotion()||ms===0){update({action:'idle',duration:0});if(kind)record(kind);return;}
    timer.current=window.setTimeout(()=>{
      timer.current=undefined;update({action:'idle',duration:0});
      if(kind)record(kind);
    },ms);
  }
  function interact(){
    if(!pet)return;
    clear();
    record('pet');
    if(reduceMotion()){update({action:'idle'});return;}
    update({action:'jump',duration:0,serial:latest.current.serial+1});
    whenSettled(petActionDuration(pet,'jump',0));
  }
  function currentPosition(bounds: DOMRect): Position {
    const box=actor.current?.getBoundingClientRect();
    if(!box)return latest.current;
    return {x:100*(box.left+box.width/2-bounds.left)/bounds.width,y:100*(box.top+box.height*.68-bounds.top)/bounds.height};
  }
  function playLimits(bounds: DOMRect) {
    // Most rooms use the original movement zone. A larger presentation can
    // declare its scale so the same interaction keeps its art inside the room.
    const size=actor.current?.offsetHeight ?? 0;
    const style=stage.current ? getComputedStyle(stage.current) : null;
    const scale=Number.parseFloat(style?.getPropertyValue('--room-form-scale') ?? '') || 1;
    const originY=Number.parseFloat(style?.getPropertyValue('--room-form-origin-y') ?? '') || .85;
    if (scale<=1 || !size) return { side:10, top:30 };
    return {
      side:clamp((size*scale/2+2)/bounds.width*100,10,49),
      top:clamp((size*(.68+(scale-1)*originY)+2)/bounds.height*100,30,68),
    };
  }
  function fromPointer(e:PointerEvent<HTMLDivElement>,bounds:DOMRect):Position{
    return {x:(e.clientX-bounds.left)/bounds.width*100,y:(e.clientY-bounds.top)/bounds.height*100};
  }
  function down(e: PointerEvent<HTMLDivElement>){
    if(!pet||!e.isPrimary||e.button!==0||press.current)return;
    const bounds=e.currentTarget.getBoundingClientRect();
    const hit=e.target instanceof Element&&Boolean(e.target.closest('[data-room-pet-hit]'));
    const p=fromPointer(e,bounds);
    const a=currentPosition(bounds);
    press.current={id:e.pointerId,x:e.clientX,y:e.clientY,onPet:hit,offset:{x:p.x-a.x,y:p.y-a.y},moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
    if(hit){
      clear();
      update({x:a.x,y:a.y,duration:0,action:'idle'});
    }
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const p=press.current;
    if(!p||p.id!==e.pointerId)return;
    if(!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<MIN_MOVE)return;
    p.moved=true;
    if(!p.onPet)return;
    const bounds=e.currentTarget.getBoundingClientRect();
    const q=fromPointer(e,bounds);
    const {side,top}=playLimits(bounds);
    const x=clamp(q.x-p.offset.x,side,100-side),y=clamp(q.y-p.offset.y,top,86);
    update({x,y,action:'idle',duration:0,grabbed:true,facing:directionToward(latest.current.facing,x-latest.current.x,.35)});
  }
  function release(e:PointerEvent<HTMLDivElement>,cancelled=false){
    const p=press.current;
    if(!p||p.id!==e.pointerId)return;
    if(!cancelled)move(e);
    press.current=null;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(p.onPet&&p.moved){
      const releasedY=latest.current.y;
      const y=limitFloor(releasedY);
      const ms=reduceMotion()||y===releasedY ? 0 : y>releasedY ? ROOM_DROP_MS : ROOM_FLOOR_ADJUST_MS;
      update({y,grabbed:false,duration:ms,action:'idle'});
      if(!cancelled)record('grab');
      whenSettled(ms);
    }else if(p.onPet){
      if(!cancelled)interact();
      else update({y:limitFloor(latest.current.y),duration:0,action:'idle'});
    }else if(!cancelled&&!p.moved){
      const bounds=e.currentTarget.getBoundingClientRect();
      const q=fromPointer(e,bounds);
      const a=currentPosition(bounds);
      const {side}=playLimits(bounds);
      const x=clamp(q.x,side,100-side),y=limitFloor(q.y);
      const distance=Math.hypot((x-a.x)*bounds.width/100,(y-a.y)*bounds.height/100);
      if(distance<MIN_MOVE)return;
      const duration=reduceMotion()?0:clamp(distance*4,200,1000);
      clear();
      update({x,y,duration,action:duration?'walk':'idle',facing:directionToward(latest.current.facing,x-a.x,.55)});
      whenSettled(duration,'walk');
    }
  }
  const facing=pet?companionFacingScale(getPetSprite(pet.id,'idle').nativeFacing,motion.facing):1;
  return <div ref={stage} className="pet-room-stage" role="region" aria-label={pet ? pet.name+'在房間內' : '寵物房間場景'}
    data-room-play={Boolean(pet)}
    onPointerDown={down} onPointerMove={move} onPointerUp={e=>release(e)} onPointerCancel={e=>release(e,true)} onLostPointerCapture={e=>release(e,true)}>
    {children}
    {pet&&<div ref={actor} className="pet-room-actor" data-grabbed={motion.grabbed||undefined} data-action={motion.action}
      style={{'--room-x':motion.x+'%','--room-y':motion.y+'%','--room-ms':motion.duration+'ms','--room-facing':facing} as CSSProperties}>
      <div className="pet-room-sprite" key={motion.serial}><PetSprite pet={pet} action={motion.action} once={motion.action==='jump'} scale={2}/></div>
      <button className="pet-room-hit" type="button" data-room-pet-hit aria-label={'摸摸'+pet.name}
        onClick={e=>{if(e.detail===0)interact();}} />
    </div>}
  </div>;
}
