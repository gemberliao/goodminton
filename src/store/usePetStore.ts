import { create } from 'zustand';
import { getSupabaseConfig, supabase } from '../lib/supabase';
import { generateUUID, useAppStore } from './useAppStore';
import type { CoinWallet } from '../types';
import type { PetId, PetRarity } from '../components/pets/petCatalog';

export type PetPanel = 'gacha' | 'collection' | 'bond' | 'room';
export type DrawCount = 1 | 10;
type PetInventory = { pet_id: PetId; quantity: number; first_acquired_at: string };
type PetPreferences = { equipped_pet_id: PetId | null; visible: boolean };
type GachaConfig = { single: number; ten: number; rates: Record<PetRarity, number>; fragmentRewards?: Record<PetRarity, number>; redeemCosts?: Record<PetRarity, number> };
export type PetPrize = PetInventory & { is_new: boolean; fragments_earned?: number };
type DrawReceipt = { wallet: CoinWallet; results: PetPrize[]; cost: number; fragments?: number };
type RedeemReceipt = { pet: PetInventory; fragments: number };
type PendingDraw = { id: string; count: DrawCount };
type RemoteState = { fragments?: number; config: GachaConfig; inventory: PetInventory[]; preferences: PetPreferences };
const emptyPreferences: PetPreferences = { equipped_pet_id: null, visible: true };
const emptyState = { config: null, fragments: 0, inventory: [], preferences: emptyPreferences, pending: null, message: '', busy: false };

const pendingKey = (user: string) => `goodminton-pet-draw:${user}`;

function readPending(user: string): PendingDraw | null {
  try {
    const value = JSON.parse(localStorage.getItem(pendingKey(user)) || 'null');
    return value && typeof value.id === 'string' && [1, 10].includes(value.count) ? value : null;
  } catch {
    return null;
  }
}

function clearPending(user: string, request: PendingDraw) {
  if (readPending(user)?.id !== request.id) return;
  try { localStorage.removeItem(pendingKey(user)); } catch { /* The receipt can still be replayed safely. */ }
}

interface PetState {
  owner: string | null;
  panel: PetPanel | null;
  config: GachaConfig | null;
  fragments: number;
  inventory: PetInventory[];
  preferences: PetPreferences;
  pending: PendingDraw | null;
  message: string;
  busy: boolean;
  open: (panel: PetPanel | null) => void;
  setOwner: (owner: string | null) => void;
  refresh: () => Promise<void>;
  draw: (count: DrawCount) => Promise<DrawReceipt | null>;
  redeem: (pet: PetId) => Promise<boolean>;
  savePreferences: (preferences: PetPreferences) => Promise<boolean>;
}

let revision = 0;

export const usePetStore = create<PetState>((set, get) => ({
  ...emptyState,
  owner: null,
  panel: null,
  open: (panel) => set({ panel }),
  setOwner: (owner) => {
    if (get().owner === owner) return;
    revision += 1;
    set({ ...emptyState, owner, panel: null, pending: owner ? readPending(owner) : null });
  },
  refresh: async () => {
    const { owner, busy } = get();
    if (!owner || busy) return;
    if (!getSupabaseConfig().isConfigured) {
      set({ message: '寵物系統尚未連線。' });
      return;
    }
    const version = ++revision;
    try {
      const { data: response, error } = await supabase.rpc('goodminton_get_pet_state');
      const data = response as RemoteState | null;
      if (version !== revision || get().owner !== owner) return;
      if (error || !data) {
        if (!get().config) set({ message: error?.code === 'PGRST202' ? '寵物系統尚未完成資料庫升級。' : '無法載入寵物資料。' });
        return;
      }
      set({ ...data, fragments: data.fragments ?? 0, pending: readPending(owner), message: '' });
    } catch {
      if (version === revision && !get().config) set({ message: '無法載入寵物資料。' });
    }
  },
  draw: async (count) => {
    const { owner, busy, config, pending } = get();
    if (!owner || busy || !config) return null;
    const request = pending ?? readPending(owner) ?? { id: generateUUID(), count };
    try {
      localStorage.setItem(pendingKey(owner), JSON.stringify(request));
    } catch {
      set({ message: '瀏覽器無法保存抽取編號，請允許網站儲存後再抽取。' });
      return null;
    }
    revision += 1;
    set({ busy: true, pending: request, message: '' });
    try {
      const { data: response, error } = await supabase.rpc('goodminton_draw_pets', {
        draw_request_id: request.id, requested_count: request.count,
      });
      const data = response as DrawReceipt | null;
      if (error || !data) {
        const insufficient = error?.message.includes('INSUFFICIENT_COINS');
        const rejected = insufficient || error?.code === '22023' || error?.code === '42501' || error?.code === 'PGRST202';
        if (rejected) clearPending(owner, request);
        if (get().owner === owner) set({
          pending: rejected ? null : request,
          message: insufficient ? '金幣不足。' : rejected ? '目前無法抽取，請重新開啟商店。' : '連線中斷。請用原編號繼續確認這筆抽取。',
        });
        return null;
      }
      clearPending(owner, request);
      if (get().owner !== owner) return null;
      set((state) => {
        const inventory = new Map(state.inventory.map((pet) => [pet.pet_id, pet]));
        for (const { pet_id, quantity, first_acquired_at } of data.results) {
          if (!inventory.has(pet_id)) inventory.set(pet_id, {
            pet_id, quantity: typeof data.fragments === 'number' ? 1 : quantity, first_acquired_at,
          });
          else if (typeof data.fragments !== 'number' && inventory.get(pet_id)!.quantity < quantity) {
            inventory.set(pet_id, { pet_id, quantity, first_acquired_at });
          }
        }
        return { pending: null, inventory: [...inventory.values()], fragments: data.fragments ?? state.fragments };
      });
      useAppStore.setState((state) => {
        if (state.currentUser.id !== owner || data.wallet.user_id !== owner) return state;
        const previous = state.coinWallets.find((wallet) => wallet.user_id === owner);
        if (previous && Date.parse(previous.updated_at) > Date.parse(data.wallet.updated_at)) return state;
        return { coinWallets: [...state.coinWallets.filter((wallet) => wallet.user_id !== owner), data.wallet] };
      });
      return data;
    } catch {
      if (get().owner === owner) set({ message: '連線中斷。請用原編號繼續確認這筆抽取。' });
      return null;
    } finally {
      if (get().owner === owner) set({ busy: false });
    }
  },
  redeem: async (petId) => {
    const { owner, busy, config, pending } = get();
    if (!owner || busy || pending || !config?.redeemCosts) return false;
    revision += 1;
    set({ busy: true, message: '' });
    try {
      const { data: response, error } = await supabase.rpc('goodminton_redeem_pet', { target_pet_id: petId });
      if (get().owner !== owner) return false;
      const receipt = response as RedeemReceipt | null;
      if (error || !receipt) {
        if (error?.message.includes('INSUFFICIENT_FRAGMENTS')) {
          set({ message: '碎片不足，請重新開啟圖鑑更新餘額。' });
          return false;
        }
        throw error;
      }
      set((state) => ({
        fragments: receipt.fragments,
        inventory: [...state.inventory.filter((pet) => pet.pet_id !== petId), receipt.pet],
        message: '兌換完成！寵物已加入圖鑑。',
      }));
      return true;
    } catch {
      if (get().owner === owner) set({ message: '無法確認兌換結果。重試同一隻不會重複扣碎片。' });
      return false;
    } finally {
      if (get().owner === owner) set({ busy: false });
    }
  },
  savePreferences: async (preferences) => {
    const { owner, busy, config } = get();
    if (!owner || busy || !config) return false;
    revision += 1;
    set({ busy: true, message: '' });
    try {
      const { data: response, error } = await supabase.rpc('goodminton_set_pet_preferences', {
        target_pet_id: preferences.equipped_pet_id, show_pet: preferences.visible,
      });
      const data = response as PetPreferences | null;
      if (error || !data) throw error;
      if (get().owner !== owner) return false;
      set({ preferences: data });
      return true;
    } catch {
      if (get().owner === owner) set({ message: '陪伴設定儲存失敗，請再試一次。' });
      return false;
    } finally {
      if (get().owner === owner) set({ busy: false });
    }
  },
}));
