import { create } from 'zustand';
import { getSupabaseConfig, supabase } from '../lib/supabase';
import type { PetId } from '../components/pets/petCatalog';

import { DAILY_BOND_MAX, taipeiBondDate, type BondActivity } from '../components/pets/petBondDaily';
export type { BondActivity } from '../components/pets/petBondDaily';
interface BondSnapshot { date: string; earned: number; claimed: BondActivity[]; points: Partial<Record<PetId, number>> }
interface Receipt { awarded: number; state: BondSnapshot }
interface State {
  owner: string | null;
  snapshot: BondSnapshot | null;
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  setOwner: (owner: string | null) => void;
  refresh: () => Promise<void>;
  record: (activity: BondActivity, pet: PetId, gameId?: string) => Promise<number>;
}
let generation = 0;
let revision = 0;
let queue: Promise<unknown> = Promise.resolve();
const inFlight = new Set<string>();
function missingRpc(code?: string) { return code === 'PGRST202' || code === '42883'; }

export const usePetBondStore = create<State>((set, get) => ({
  owner: null, snapshot: null, status: 'idle',
  setOwner(owner) {
    if (get().owner === owner) return;
    generation++; revision++; queue = Promise.resolve(); inFlight.clear();
    set({ owner, snapshot: null, status: 'idle' });
  },
  async refresh() {
    if (!get().owner || !getSupabaseConfig().isConfigured) return;
    const epoch = generation, rev = revision;
    if (get().snapshot?.date !== taipeiBondDate()) set({ status: 'loading' });
    try {
      const { data, error } = await supabase.rpc('goodminton_get_pet_bonds');
      if (epoch !== generation || rev !== revision) return;
      if (!error && data) set({ snapshot: data as BondSnapshot, status: 'ready' });
      else if (get().snapshot?.date !== taipeiBondDate()) set({ status: 'unavailable' });
    } catch {
      if (epoch === generation && rev === revision && get().snapshot?.date !== taipeiBondDate()) set({ status: 'unavailable' });
    }
  },
  record(activity, pet, gameId) {
    const epoch = generation;
    if (!get().owner || !getSupabaseConfig().isConfigured) return Promise.resolve(0);
    const dedupe = epoch + ':' + activity;
    if (inFlight.has(dedupe)) return Promise.resolve(0);
    inFlight.add(dedupe);
    const job = queue.then(async () => {
      if (epoch !== generation) return 0;
      const current = get().snapshot;
      if (current?.date === taipeiBondDate() && (current.claimed.includes(activity) || current.earned >= DAILY_BOND_MAX)) return 0;
      if ((current?.points[pet] ?? 0) >= 180) return 0;
      try {
        const { data, error } = await supabase.rpc('goodminton_claim_pet_bond', {
          activity_kind: activity, target_pet_id: pet, completed_game_id: gameId ?? null,
        });
        if (epoch !== generation) return 0;
        if (error || !data) {
          if (missingRpc(error?.code)) set({ status: 'unavailable' });
          return 0;
        }
        const receipt = data as Receipt;
        revision++;
        set({ snapshot: receipt.state, status: 'ready' });
        return receipt.awarded;
      } catch { return 0; }
    });
    queue = job.catch(() => 0);
    return job.finally(() => inFlight.delete(dedupe));
  },
}));
