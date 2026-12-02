import {
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  useKitchenVoice,
  type ReminderIntervalMinutes,
} from '../context/KitchenVoiceContext';
import type { AdminVoiceName, KitchenOrder, KitchenOrderStatus } from '../types/cafe';

type KitchenFilter = 'active' | 'new' | 'settled' | 'all';

const STATUS_META: Record<
  KitchenOrderStatus,
  {
    label: string;
    badgeClass: string;
    nextStatus?: KitchenOrderStatus;
    nextLabel?: string;
  }
> = {
  new: {
    label: 'New Order',
    badgeClass: 'bg-amber-100 text-amber-900 border border-amber-200',
    nextStatus: 'preparing',
    nextLabel: 'Start Preparing',
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'bg-[#0D7C66]/12 text-[#0D7C66] border border-[#0D7C66]/20',
    nextStatus: 'served',
    nextLabel: 'Mark Served',
  },
  served: {
    label: 'Served',
    badgeClass: 'bg-sky-100 text-sky-900 border border-sky-200',
    nextStatus: 'settled',
    nextLabel: 'Mark Settled',
  },
  settled: {
    label: 'Settled',
    badgeClass: 'bg-black/[0.06] text-[#6E6E73] border border-transparent',
  },
};

function formatElapsed(createdAtMs: number, nowMs: number): string {
  const diffMin = Math.max(0, Math.floor((nowMs - createdAtMs) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs < 24) return mins > 0 ? `${hrs}h ${mins}m ago` : `${hrs}h ago`;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(createdAtMs));
}

function isSameCalendarDay(ms: number, nowMs: number): boolean {
  const a = new Date(ms);
  const b = new Date(nowMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function AdminDashboardView() {
  const {
    user,
    isAdmin,
    kitchenOrders,
    kitchenOrdersLoading,
    updateKitchenOrderStatus,
    createSampleKitchenOrder,
  } = useAuth();

  const {
    voiceEnabled,
    voiceEngine,
    voiceName,
    reminderMinutes,
    isSpeaking,
    currentTranscript,
    voiceError,
    wakeLockActive,
    backgroundAudioActive,
    needsAudioTap,
    notificationPermission,
    toggleVoiceAlerts,
    resumeAudioNow,
    requestBackgroundNotifications,
    setVoiceEngine,
    setVoiceName,
    setReminderMinutes,
    speakSingleOrder,
    briefPendingOrders,
    testVoiceAlert,
    stopSpeech,
    clearVoiceError,
  } = useKitchenVoice();

  const [filter, setFilter] = useState<KitchenFilter>('active');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [creatingSample, setCreatingSample] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Refresh elapsed wait timers every 30 seconds
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const stats = useMemo(() => {
    let newCount = 0;
    let preparingCount = 0;
    let servedCount = 0;
    let todayTotal = 0;

    for (const o of kitchenOrders) {
      if (o.kitchenStatus === 'new') newCount += 1;
      if (o.kitchenStatus === 'preparing') preparingCount += 1;
      if (o.kitchenStatus === 'served') servedCount += 1;
      if (isSameCalendarDay(o.createdAtMs, nowMs)) {
        todayTotal += o.totalAmount;
      }
    }

    return { newCount, preparingCount, servedCount, todayTotal };
  }, [kitchenOrders, nowMs]);

  const filteredOrders = useMemo(() => {
    if (filter === 'active') return kitchenOrders.filter((o) => o.kitchenStatus !== 'settled');
    if (filter === 'new') return kitchenOrders.filter((o) => o.kitchenStatus === 'new');
    if (filter === 'settled') return kitchenOrders.filter((o) => o.kitchenStatus === 'settled');
    return kitchenOrders;
  }, [filter, kitchenOrders]);

  const handleAdvanceStatus = async (order: KitchenOrder, nextStatus: KitchenOrderStatus) => {
    setUpdatingId(order.id);
    try {
      await updateKitchenOrderStatus(order, nextStatus);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCreateSampleOrder = async () => {
    setCreatingSample(true);
    try {
      await createSampleKitchenOrder();
      setFilter('active');
    } finally {
      setCreatingSample(false);
    }
  };

  if (!user || !isAdmin) {
    return (
      <section className="py-12">
        <div className="ios-glass rounded-[28px] p-8 text-center max-w-md mx-auto space-y-3">
          <ShieldCheck className="w-8 h-8 text-[#0D7C66] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#1D1D1F]">Admin Access Required</h1>
          <p className="text-sm text-[#6E6E73]">
            This kitchen dashboard is restricted to authorized Peaceful Cafe &amp; Stay hosts.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      {/* Header Row */}
      <div className="pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0D7C66] flex items-center gap-1.5 mb-1">
            <ChefHat className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Host Admin · Live Kitchen Queue</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#1D1D1F]">
            Kitchen Dashboard
          </h1>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          disabled={creatingSample}
          onClick={() => void handleCreateSampleOrder()}
          className="min-h-[40px] px-4 py-2 rounded-2xl ios-glass text-xs sm:text-sm font-semibold text-[#1D1D1F] hover:border-[#0D7C66]/40 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          {creatingSample ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#0D7C66]" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4 text-[#0D7C66]" aria-hidden="true" />
          )}
          <span>Send Test Order</span>
        </motion.button>
      </div>

      {/* AI Voice Announcer & Reminder Control Deck */}
      <div
        className={`rounded-[28px] p-5 sm:p-6 transition-all space-y-5 border ${
          voiceEnabled
            ? 'bg-gradient-to-br from-[#0D7C66] to-[#0B5D4D] text-white border-[#0D7C66]/40 shadow-[0_18px_42px_rgba(13,124,102,0.24)]'
            : 'ios-glass text-[#1D1D1F]'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                voiceEnabled ? 'bg-white/18 text-white' : 'bg-[#0D7C66]/12 text-[#0D7C66]'
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="w-6 h-6" aria-hidden="true" />
              ) : (
                <VolumeX className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-[-0.02em]">
                  AI Voice Order Announcer
                </h2>
                {voiceEnabled && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white/20 text-white">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                    <span>Listening Live</span>
                  </span>
                )}
              </div>
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  voiceEnabled ? 'text-white/85' : 'text-[#6E6E73]'
                }`}
              >
                {voiceEnabled
                  ? `Speaks every incoming order from any guest browser—even when this tab is in the background${backgroundAudioActive ? ' · Background audio active' : ''}${wakeLockActive ? ' · Screen awake' : ''}.`
                  : 'Tap once to unlock live & background voice—every new order from any browser will chime, notify, and be spoken aloud automatically.'}
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={() => void toggleVoiceAlerts()}
            className={`min-h-[46px] px-5 py-2.5 rounded-2xl text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
              voiceEnabled
                ? 'bg-white text-[#0D7C66] hover:bg-white/90 shadow-sm'
                : 'bg-[#0D7C66] text-white hover:bg-[#0A6352] shadow-sm shadow-[#0D7C66]/20'
            }`}
          >
            {voiceEnabled ? (
              <>
                <VolumeX className="w-4 h-4" aria-hidden="true" />
                <span>Mute Voice Alerts</span>
              </>
            ) : (
              <>
                <BellRing className="w-4 h-4" aria-hidden="true" />
                <span>Enable AI Voice Alerts</span>
              </>
            )}
          </motion.button>
        </div>

        {/* Settings Strip: Voice Engine, AI Persona, Reminder Cadence */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* Voice Engine */}
          <div className="space-y-1.5">
            <span
              className={`block text-[11px] font-semibold uppercase tracking-[0.05em] ${
                voiceEnabled ? 'text-white/75' : 'text-[#6E6E73]'
              }`}
            >
              Voice Engine
            </span>
            <div
              className={`grid grid-cols-2 p-1 rounded-xl ${
                voiceEnabled ? 'bg-black/20' : 'bg-black/[0.055]'
              }`}
            >
              {(
                [
                  { id: 'gemini', label: 'Gemini AI' },
                  { id: 'device', label: 'Device Fast' },
                ] as const
              ).map((opt) => {
                const active = voiceEngine === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVoiceEngine(opt.id)}
                    className={`min-h-[32px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#1D1D1F] shadow-xs'
                        : voiceEnabled
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Voice Persona (Gemini TTS) */}
          <div className="space-y-1.5">
            <span
              className={`block text-[11px] font-semibold uppercase tracking-[0.05em] ${
                voiceEnabled ? 'text-white/75' : 'text-[#6E6E73]'
              }`}
            >
              AI Speaker Voice
            </span>
            <div
              className={`grid grid-cols-3 p-1 rounded-xl ${
                voiceEnabled ? 'bg-black/20' : 'bg-black/[0.055]'
              } ${voiceEngine !== 'gemini' ? 'opacity-50 pointer-events-none' : ''}`}
            >
              {(['Kore', 'Puck', 'Zephyr'] as AdminVoiceName[]).map((name) => {
                const active = voiceName === name;
                return (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setVoiceName(name)}
                    className={`min-h-[32px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#1D1D1F] shadow-xs'
                        : voiceEnabled
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reminder Interval */}
          <div className="space-y-1.5">
            <span
              className={`block text-[11px] font-semibold uppercase tracking-[0.05em] ${
                voiceEnabled ? 'text-white/75' : 'text-[#6E6E73]'
              }`}
            >
              Auto-Remind Waiting
            </span>
            <div
              className={`grid grid-cols-3 p-1 rounded-xl ${
                voiceEnabled ? 'bg-black/20' : 'bg-black/[0.055]'
              }`}
            >
              {(
                [
                  { val: 0, label: 'Off' },
                  { val: 2, label: '2 min' },
                  { val: 5, label: '5 min' },
                ] as { val: ReminderIntervalMinutes; label: string }[]
              ).map((opt) => {
                const active = reminderMinutes === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setReminderMinutes(opt.val)}
                    className={`min-h-[32px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#1D1D1F] shadow-xs'
                        : voiceEnabled
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Immediate Spoken Controls */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isSpeaking}
            onClick={() => void briefPendingOrders()}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer ${
              voiceEnabled
                ? 'bg-white/18 text-white hover:bg-white/25'
                : 'bg-[#1D1D1F] text-white hover:bg-black/85'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Brief Pending Orders</span>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={isSpeaking}
            onClick={() => void testVoiceAlert()}
            className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer ${
              voiceEnabled
                ? 'bg-white/12 text-white hover:bg-white/20'
                : 'bg-white border border-black/[0.08] text-[#1D1D1F] hover:bg-black/[0.02]'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Test Voice</span>
          </motion.button>

          {notificationPermission !== 'unsupported' && notificationPermission !== 'granted' && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => void requestBackgroundNotifications()}
              className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                voiceEnabled
                  ? 'bg-amber-300/25 text-white hover:bg-amber-300/35 border border-white/25'
                  : 'bg-[#0D7C66]/10 text-[#0D7C66] hover:bg-[#0D7C66]/16'
              }`}
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {notificationPermission === 'denied'
                  ? 'Notifications Blocked in Browser'
                  : 'Enable Background Pop-up Alerts'}
              </span>
            </motion.button>
          )}

          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeech}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-red-600 transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {/* One-tap Audio Unlock Prompt after Browser Refresh */}
        {voiceEnabled && needsAudioTap && (
          <div className="rounded-2xl bg-amber-400/20 border border-amber-200/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-white">
            <span>
              Browser paused background audio after reload. Tap once to resume automatic spoken
              order alerts.
            </span>
            <button
              type="button"
              onClick={() => void resumeAudioNow()}
              className="min-h-[34px] px-4 py-1.5 rounded-full bg-white text-[#0D7C66] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Resume Audio Now
            </button>
          </div>
        )}

        {/* Live Spoken Transcript Banner */}
        <AnimatePresence>
          {(isSpeaking || currentTranscript) && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className={`rounded-2xl px-4 py-3 text-xs sm:text-[13px] leading-relaxed flex items-start gap-2.5 ${
                voiceEnabled
                  ? 'bg-black/20 text-white/95 border border-white/15'
                  : 'bg-[#0D7C66]/8 text-[#1D1D1F] border border-[#0D7C66]/18'
              }`}
            >
              {isSpeaking ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0 mt-0.5 opacity-80" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] opacity-75 mb-0.5">
                  {isSpeaking ? 'Speaking Now' : 'Last Spoken Announcement'}
                </p>
                <p>{currentTranscript || 'Preparing voice announcement...'}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Transparent Error Alert with 1-Tap Switch to Device Voice */}
        {voiceError && (
          <div className="rounded-2xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span>{voiceError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {voiceEngine === 'gemini' && (
                <button
                  type="button"
                  onClick={() => {
                    setVoiceEngine('device');
                    clearVoiceError();
                  }}
                  className="px-3 py-1 rounded-full bg-red-900 text-white font-semibold cursor-pointer"
                >
                  Use Device Voice
                </button>
              )}
              <button
                type="button"
                onClick={clearVoiceError}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="ios-glass rounded-[20px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
            New Waiting
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-amber-700 tabular-nums mt-1">
            {stats.newCount}
          </p>
        </div>
        <div className="ios-glass rounded-[20px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
            Preparing
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#0D7C66] tabular-nums mt-1">
            {stats.preparingCount}
          </p>
        </div>
        <div className="ios-glass rounded-[20px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
            Served (Unpaid)
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-sky-700 tabular-nums mt-1">
            {stats.servedCount}
          </p>
        </div>
        <div className="ios-glass rounded-[20px] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#6E6E73]">
            Today&apos;s Orders
          </p>
          <p className="font-display text-2xl sm:text-3xl font-bold text-[#1D1D1F] tabular-nums mt-1">
            ₹{stats.todayTotal}
          </p>
        </div>
      </div>

      {/* Live Queue Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-[#1D1D1F]">
          Incoming Cafe Orders
        </h2>

        <div
          role="group"
          aria-label="Filter kitchen queue"
          className="grid grid-cols-4 p-1 rounded-2xl bg-black/[0.055] w-full sm:w-80"
        >
          {(
            [
              { value: 'active', label: 'Active' },
              { value: 'new', label: `New (${stats.newCount})` },
              { value: 'settled', label: 'Settled' },
              { value: 'all', label: 'All' },
            ] as const
          ).map((tab) => {
            const selected = filter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setFilter(tab.value)}
                className={`relative min-h-[32px] rounded-[11px] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  selected ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {selected && (
                  <motion.span
                    layoutId="ios-kitchen-filter"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 rounded-[11px] bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Order Tickets */}
      {kitchenOrdersLoading ? (
        <div className="ios-glass rounded-[24px] p-12 flex flex-col items-center justify-center gap-2.5 text-[#6E6E73]">
          <Loader2 className="w-6 h-6 animate-spin text-[#0D7C66]" />
          <p className="text-sm">Connecting to live kitchen queue...</p>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="ios-glass rounded-[24px] p-10 text-center space-y-3">
          <UtensilsCrossed className="w-8 h-8 text-[#0D7C66] mx-auto" />
          <h3 className="font-display text-lg font-bold text-[#1D1D1F]">
            {filter === 'active' ? 'Kitchen queue is clear' : 'No orders in this view'}
          </h3>
          <p className="text-sm text-[#6E6E73] max-w-sm mx-auto">
            New table orders placed from any guest browser—signed in or walk-in—appear here
            instantly and are spoken aloud automatically when Voice Alerts are enabled.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredOrders.map((order) => {
            const meta = STATUS_META[order.kitchenStatus];
            const isUpdating = updatingId === order.id;

            return (
              <motion.article
                key={order.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`ios-glass rounded-[24px] p-5 flex flex-col justify-between gap-4 ${
                  order.kitchenStatus === 'new' ? 'ring-2 ring-amber-400/50' : ''
                }`}
              >
                <div className="space-y-3.5">
                  {/* Top Row: Location, Status & Wait Time */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="font-display text-base font-bold text-[#1D1D1F]">
                          {order.tableOrRoom || 'Cafe Counter'}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#6E6E73] mt-0.5 tabular-nums">
                        {order.customerName} · {order.billNumber} ·{' '}
                        {formatElapsed(order.createdAtMs, nowMs)}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-display text-lg font-bold text-[#1D1D1F] tabular-nums">
                        ₹{order.totalAmount}
                      </p>
                      <p className="text-[11px] text-[#6E6E73] tabular-nums">
                        {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                  </div>

                  {order.hasPahadiSpecial && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 flex items-center gap-2 text-xs font-medium text-amber-950">
                      <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                      <span>Slow-cooked Pahadi specialty (3–4 hrs prep)</span>
                    </div>
                  )}

                  {/* Itemized Dish List */}
                  <div className="rounded-2xl bg-white/85 border border-black/[0.06] divide-y divide-black/[0.05] overflow-hidden">
                    {order.items.map((item) => {
                      const extras: string[] = [];
                      if (item.portion) extras.push(item.portion === 'half' ? 'Half' : 'Full');
                      if (item.requiredChoiceLabel) extras.push(item.requiredChoiceLabel);
                      if (item.addOns.length > 0) {
                        extras.push(item.addOns.map((a) => `+ ${a.label}`).join(', '));
                      }

                      return (
                        <div
                          key={item.cartKey}
                          className="px-3.5 py-2.5 flex items-start justify-between gap-2.5 text-xs sm:text-[13px]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#1D1D1F]">
                              <span className="text-[#0D7C66] tabular-nums mr-1">
                                {item.quantity}×
                              </span>
                              {item.name}
                            </p>
                            {extras.length > 0 && (
                              <p className="text-[11px] text-[#6E6E73] mt-0.5">
                                {extras.join(' · ')}
                              </p>
                            )}
                          </div>
                          <span className="font-semibold text-[#1D1D1F] tabular-nums shrink-0">
                            ₹{item.unitPrice * item.quantity}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {order.notes && (
                    <div className="rounded-xl bg-black/[0.04] px-3.5 py-2.5 text-xs text-[#1D1D1F]">
                      <span className="font-semibold text-[#6E6E73] mr-1.5">Note:</span>
                      <span>{order.notes}</span>
                    </div>
                  )}
                </div>

                {/* Action Footer */}
                <div className="flex items-center gap-2 pt-2 border-t border-black/[0.06]">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => void speakSingleOrder(order)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-black/[0.08] text-[#1D1D1F] text-xs font-semibold hover:bg-black/[0.02] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0D7C66]" aria-hidden="true" />
                    <span>Speak</span>
                  </motion.button>

                  {meta.nextStatus && meta.nextLabel ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={isUpdating}
                      onClick={() => void handleAdvanceStatus(order, meta.nextStatus!)}
                      className="flex-1 min-h-[40px] px-4 py-2 rounded-xl bg-[#0D7C66] text-white text-xs sm:text-sm font-semibold hover:bg-[#0A6352] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {isUpdating ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : order.kitchenStatus === 'new' ? (
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{meta.nextLabel}</span>
                    </motion.button>
                  ) : (
                    <span className="flex-1 text-right text-xs font-semibold text-[#6E6E73]">
                      Bill settled at counter
                    </span>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
