import { useEffect, useState } from 'react';
import { Check, Circle, ClipboardCheck } from 'lucide-react';
import { usePetBondStore } from '../../store/usePetBondStore';
import { BOND_TASK_POINTS, DAILY_BOND_MAX, taipeiBondDate, untilTaipeiMidnight, type BondActivity } from './petBondDaily';

const TASKS: ReadonlyArray<{key:BondActivity; label:string}> = [
  {key:'walk',label:'點地板讓寵物走動'},
  {key:'pet',label:'摸摸陪伴寵物'},
  {key:'grab',label:'抓起陪伴寵物'},
  {key:'match',label:'完成一場羽球'},
];

export function PetBondTasks(){
  const [today,setToday]=useState(taipeiBondDate);
  const snapshot=usePetBondStore(s=>s.snapshot);
  const status=usePetBondStore(s=>s.status);
  const refresh=usePetBondStore(s=>s.refresh);
  useEffect(()=>{
    let timer:number;
    const sync=()=>{
      window.clearTimeout(timer);
      setToday(taipeiBondDate());
      void refresh();
      timer=window.setTimeout(sync,untilTaipeiMidnight()+80);
    };
    sync();
    window.addEventListener('focus',sync);
    return ()=>{window.removeEventListener('focus',sync);window.clearTimeout(timer);};
  },[refresh]);
  const fresh=snapshot?.date===today?snapshot:null;
  const done=new Set(fresh?.claimed ?? []);
  return <section className="pet-room-tasks" aria-labelledby="pet-room-tasks-title">
    <div className="pet-room-task-head">
      <h2 id="pet-room-tasks-title"><ClipboardCheck size={19} aria-hidden="true" />今日親密度任務</h2>
      <span className="pet-room-task-count" aria-live="polite">{fresh?<><strong>{fresh.earned} / {DAILY_BOND_MAX}</strong> 點</>:status==='unavailable'?'暫時無法讀取':'讀取中…'}</span>
    </div>
    <ul aria-label="四項每日任務" className="pet-room-task-list">
      {TASKS.map(({key,label})=>{
        const completed=done.has(key);
        return <li key={key} data-task={key} data-completed={completed||undefined}>
          {completed?<Check size={16} aria-hidden="true"/>:<Circle size={15} aria-hidden="true"/>}
          <div><strong>{label}</strong><small>{fresh?(completed?'已完成':'未完成'):'尚未載入'}</small></div>
          <b>+{BOND_TASK_POINTS[key]}</b>
        </li>;
      })}
    </ul>
    <p className="pet-room-note">每項每天計分一次，房內外共用額度。</p>
  </section>;
}
