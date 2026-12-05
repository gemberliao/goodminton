import React, { useRef, useState, useEffect, useSyncExternalStore } from 'react';
import { useNavigate, useLocation, useMatch, NavLink } from 'react-router-dom';
import { useAppStore } from '../../store/useAppStore';
import { usePetBondStore } from '../../store/usePetBondStore';
import type { PetId } from '../pets/petCatalog';
import { usePetStore } from '../../store/usePetStore';
import { isAnnouncementUnread, useAnnouncementStore } from '../../store/useAnnouncementStore';
import { ShuttleSmashGameModal } from '../common/ShuttleSmashGameModal';
import { PushNotificationControl } from '../common/PushNotificationControl';
import { supabase } from '../../lib/supabase';
import { disablePushNotifications } from '../../lib/pushNotifications';
import { 
  Shield, 
  User as UserIcon, 
  Menu, 
  ChevronDown,
  LogIn,
  LayoutDashboard,
  CalendarDays,
  Receipt,
  User,
  Crown,
  Gamepad2,
  PawPrint
} from 'lucide-react';

interface Props {
  onToggleSidebar?: () => void;
  showSidebarToggle?: boolean;
}

// Bump each shortcut version independently only when there is new content to announce.
const shortcutPrefix = 'goodminton-shortcut-seen:';
const shortcutVersions = { game: 'reaction-challenge-v1', pets: 'pet-evolution-v1' } as const;
type Shortcut = keyof typeof shortcutVersions;
const sessionSeen = new Set<string>();
const shortcutListeners = new Set<() => void>();
const shortcutKey = (owner: string, shortcut: Shortcut) =>
  shortcutPrefix + owner + ':' + shortcut + ':' + shortcutVersions[shortcut];

function shortcutSeen(key: string) {
  if (sessionSeen.has(key)) return true;
  try { return localStorage.getItem(key) === '1'; } catch { return false; }
}
function subscribeToShortcuts(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(shortcutPrefix)) listener();
  };
  shortcutListeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    shortcutListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
function useShortcutSeen(owner: string, shortcut: Shortcut, opened: boolean) {
  const key = shortcutKey(owner, shortcut);
  const seen = useSyncExternalStore(subscribeToShortcuts, () => shortcutSeen(key), () => false);
  useEffect(() => {
    if (!owner || !opened || shortcutSeen(key)) return;
    try { localStorage.setItem(key, '1'); } catch { sessionSeen.add(key); }
    shortcutListeners.forEach(listener => listener());
  }, [key, opened, owner]);
  return opened || seen;
}

export const Navbar: React.FC<Props> = ({ onToggleSidebar, showSidebarToggle = true }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { 
    currentUser,
    profiles,
    events,
    feeRecords,
    viewedEventIdsByUser,
    viewedFeeRecordIdsByUser,
    viewedAnnouncementUpdatedAtByUser,
    recordGameResult
  } = useAppStore();
  const announcement = useAnnouncementStore(state => state.announcement);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isGameOpen, setIsGameOpen] = useState(false);
  const gameCompanion = useRef<{ owner: string; pet: PetId } | null>(null);
  const inPetRoom = useMatch('/member/pets') !== null;
  const seenGame = useShortcutSeen(currentUser.id, 'game', isGameOpen);
  const seenPets = useShortcutSeen(currentUser.id, 'pets', inPetRoom);
  useEffect(() => { if (inPetRoom) setIsGameOpen(false); }, [inPetRoom]);

  const isMemberRoute = location.pathname.startsWith('/member');
  const pendingMembersCount = profiles.filter((profile) => profile.status === 'pending').length;
  const pendingPaymentsCount = feeRecords.filter(
    (record) => !record.is_paid && record.payment_status === 'pending'
  ).length;
  const adminPendingCount = currentUser.role === 'admin'
    ? pendingMembersCount + pendingPaymentsCount
    : 0;

  // Unviewed Events & Finances for Member
  const userViewedEventIds = viewedEventIdsByUser?.[currentUser.id] || [];
  const hasUnviewedEvents = events.some((e) => !userViewedEventIds.includes(e.id));

  const userViewedFeeIds = viewedFeeRecordIdsByUser?.[currentUser.id] || [];
  const hasUnviewedFinances = feeRecords.some(
    (r) => r.user_id === currentUser.id && !userViewedFeeIds.includes(r.id)
  );
  const hasUnviewedAnnouncement = isAnnouncementUnread(
    announcement,
    currentUser.id,
    viewedAnnouncementUpdatedAtByUser
  );

  const memberNavItems = [
    {
      to: '/member/dashboard',
      label: '個人儀表板',
      icon: LayoutDashboard,
      hasDot: hasUnviewedAnnouncement
    },
    {
      to: '/member/calendar',
      label: '球隊月曆',
      icon: CalendarDays,
      hasDot: hasUnviewedEvents
    },
    {
      to: '/member/finances',
      label: '個人帳單',
      icon: Receipt,
      hasDot: hasUnviewedFinances
    },
    {
      to: '/member/profile',
      label: '個人資料',
      icon: User,
      hasDot: false
    },
  ];
  
  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    await disablePushNotifications(currentUser.id).catch(() => undefined);
    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  };

  return (
    <>
      <header data-goodminton-header className="sticky top-0 z-40 bg-white border-b border-slate-200 text-slate-800 shadow-xs">
        <div className="max-w-7xl mx-auto px-1 min-[360px]:px-2 min-[480px]:px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-1 gap-y-1 py-2 md:py-0 lg:gap-x-3">
            
            {/* Brand Logo & Mobile Toggle */}
            <div className="flex shrink-0 items-center gap-1 min-[440px]:gap-2 sm:gap-3">
              {showSidebarToggle && onToggleSidebar && (
                <button
                  onClick={onToggleSidebar}
                  aria-label="開啟網站選單"
                  className="flex h-10 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 min-[360px]:w-9 sm:w-10 lg:hidden"
                >
                  <Menu className="w-6 h-6" />
                </button>
              )}

              <div className="flex items-center gap-1 min-[440px]:gap-2">
                <div aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 font-bold text-white shadow-xs min-[360px]:size-7 min-[440px]:size-8 sm:size-9">
                  <span className="text-sm sm:text-base font-black">G</span>
                </div>
                <span className="text-[0.6875rem] min-[360px]:text-xs min-[400px]:text-sm sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                  GOODMINTON
                </span>
              </div>
            </div>

            {/* Desktop Member Navigation Bar */}
            {isMemberRoute && (
              <nav className="hidden md:flex items-center space-x-1 lg:space-x-2 mx-1 lg:mx-4">
                {memberNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={item.label}
                      className={({ isActive }) =>
                        `flex items-center space-x-1.5 px-2 lg:px-3.5 py-2 rounded-xl text-sm sm:text-base font-bold transition-all whitespace-nowrap ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/90 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <div className="relative flex items-center">
                            <Icon className={`w-4 h-4 sm:w-5 sm:h-5 shrink-0 ${isActive ? 'text-emerald-600' : 'text-slate-400'}`} />
                            {item.hasDot && (
                              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                              </span>
                            )}
                          </div>
                          <span className="sr-only min-[1080px]:not-sr-only">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            )}

            {/* Right Controls */}
            <div data-goodminton-controls className="ml-auto flex shrink-0 items-center gap-0.5 min-[400px]:gap-1 min-[480px]:gap-2 sm:gap-3 max-[359px]:[&>div:first-child>button]:w-9">
              <PushNotificationControl userId={currentUser.id} />
              <button
                type="button"
                onClick={() => setIsGameOpen(true)}
                className="group relative flex h-10 w-9 min-[360px]:w-10 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 transition-all hover:border-emerald-300 hover:bg-emerald-100 active:scale-95"
                title="玩新版羽球反應挑戰"
                aria-label="開啟新版羽球反應挑戰"
              >
                <Gamepad2 aria-hidden="true" className="h-5 w-5 transition-transform group-hover:-rotate-6 group-hover:scale-110" />
                {!seenGame && <span aria-hidden="true" data-shortcut-dot="game" className="pointer-events-none absolute right-0.5 top-0.5 size-2 rounded-full bg-red-500 ring-2 ring-white" />}
              </button>
              <NavLink to="/member/pets" title="寵物房間" aria-label="寵物房間"
                onClick={() => setIsUserMenuOpen(false)}
                className={({isActive}) => 'relative flex h-10 w-9 min-[360px]:w-10 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600 ' +
                  (isActive ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100')}>
                <PawPrint className="h-5 w-5" aria-hidden="true" />
                {!seenPets && <span aria-hidden="true" data-shortcut-dot="pets" className="pointer-events-none absolute right-0.5 top-0.5 size-2 rounded-full bg-red-500 ring-2 ring-white" />}
              </NavLink>
              {/* User Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="relative flex h-10 w-9 shrink-0 items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-colors min-[360px]:w-10 min-[480px]:h-auto min-[480px]:w-auto min-[480px]:p-2"
                  aria-label="帳號選單" aria-expanded={isUserMenuOpen}
                  title={adminPendingCount > 0 ? `有 ${adminPendingCount} 筆待處理通知` : undefined}
                >
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center">
                    {currentUser.name.substring(0, 1)}
                  </div>
                  <div className="text-left hidden min-[900px]:block">
                    <div className="text-sm font-bold text-slate-800 leading-tight">{currentUser.name}</div>
                    <div className="text-xs text-slate-500">{currentUser.level} ‧ {currentUser.role === 'admin' ? '管理者' : '隊員'}</div>
                  </div>
                  <ChevronDown className="hidden w-4 h-4 text-slate-400 min-[480px]:block" aria-hidden="true" />
                  {adminPendingCount > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 flex min-w-5 h-5 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[10px] font-black leading-none text-white shadow-sm">
                      {adminPendingCount > 9 ? '9+' : adminPendingCount}
                    </span>
                  )}
                </button>

                {/* User Info & Account Menu */}
                {isUserMenuOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl p-3.5 z-50 animate-in fade-in slide-in-from-top-2 text-slate-800 space-y-3">
                    <div className="flex items-center space-x-3 pb-2.5 border-b border-slate-100">
                      <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 font-bold text-base flex items-center justify-center shrink-0">
                        {currentUser.name.substring(0, 1)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-900 truncate">{currentUser.name}</div>
                        <div className="text-xs text-slate-500 truncate">@{currentUser.username}</div>
                        <div className="flex items-center flex-wrap gap-1.5 mt-1">
                          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200 whitespace-nowrap shrink-0">
                            {currentUser.level}
                          </span>
                          {currentUser.role === 'admin' ? (
                            <span title="管理員" aria-label="管理員" className="inline-flex shrink-0 items-center">
                              <Crown className="h-4 w-4 fill-amber-100 text-amber-500" />
                            </span>
                          ) : (
                            <span className="shrink-0 whitespace-nowrap rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                              隊員
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {currentUser.role === 'admin' && (
                        <button
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            navigate(isMemberRoute ? '/admin/dashboard' : '/member/dashboard');
                          }}
                          className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 hover:bg-slate-50 flex items-center space-x-2 transition-colors"
                        >
                          {isMemberRoute ? (
                            <>
                              <Shield className="w-4 h-4 text-amber-600" />
                              <span>切換至管理後台</span>
                            </>
                          ) : (
                            <>
                              <UserIcon className="w-4 h-4 text-emerald-600" />
                              <span>切換至隊員前台</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        onClick={() => void handleLogout()}
                        className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 flex items-center space-x-2 font-medium transition-colors"
                      >
                        <LogIn className="w-4 h-4 text-slate-500" />
                        <span>安全登出</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

            </div>

          </div>
        </div>
      </header>
      {isGameOpen && (
        <ShuttleSmashGameModal
          onClose={() => setIsGameOpen(false)}
          onGameStart={() => {
            const { owner, preferences } = usePetStore.getState();
            gameCompanion.current = owner && preferences.visible && preferences.equipped_pet_id
              ? { owner, pet: preferences.equipped_pet_id } : null;
          }}
          onGameComplete={async ({ winner, playerScore, cpuScore, difficulty, bossOpponent }) => {
            const companion = gameCompanion.current;
            const result = await recordGameResult(winner === 'player' ? 'win' : 'loss', playerScore, cpuScore, difficulty, bossOpponent);
            const bond = usePetBondStore.getState();
            if (result.success && result.gameResultId && companion?.owner === bond.owner && companion) {
              void bond.record('match', companion.pet, result.gameResultId);
            }
            return result;
          }}
        />
      )}
    </>
  );
};
