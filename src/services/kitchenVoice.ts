import { auth } from '../firebase';
import type { AdminVoiceName, KitchenOrder, VoiceEngine } from '../types/cafe';

export type AnnouncementMode = 'new_order' | 'reminder' | 'briefing';

export interface VoiceSpeakResult {
  ok: boolean;
  script: string;
  usedEngine: VoiceEngine;
  fellBackToDevice?: boolean;
  error?: string;
}

let sharedAudioCtx: AudioContext | null = null;
let currentBufferSource: AudioBufferSourceNode | null = null;
let currentAudioElement: HTMLAudioElement | null = null;
let currentObjectUrl: string | null = null;
let keepAliveAudio: HTMLAudioElement | null = null;
let keepAliveBlobUrl: string | null = null;
let speechHeartbeatTimer: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/** Generate a tiny 1-second valid silent PCM WAV Blob URL to keep background audio session alive */
function getSilentWavBlobUrl(): string {
  if (keepAliveBlobUrl) return keepAliveBlobUrl;
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second of silence
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  // All PCM samples default to 0 (pure silence)

  const blob = new Blob([buffer], { type: 'audio/wav' });
  keepAliveBlobUrl = URL.createObjectURL(blob);
  return keepAliveBlobUrl;
}

export function isKitchenAudioUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  if (!sharedAudioCtx) return false;
  return sharedAudioCtx.state === 'running';
}

/**
 * Starts a silent looping audio session + MediaSession metadata so Chrome/Edge/Android/Safari
 * treat this tab as an active audio monitor and do NOT suspend/mute it in the background.
 */
export async function startBackgroundAudioKeepAlive(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (!keepAliveAudio) {
      const audio = new Audio(getSilentWavBlobUrl());
      audio.loop = true;
      audio.volume = 0.001;
      audio.setAttribute('playsinline', 'true');
      keepAliveAudio = audio;
    }

    if (keepAliveAudio.paused) {
      await keepAliveAudio.play();
    }

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Kitchen Voice Monitor',
          artist: 'Peaceful Cafe & Stay',
          album: 'Live Order Alerts Active',
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore MediaSession errors on unsupported browsers
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function stopBackgroundAudioKeepAlive(): void {
  if (keepAliveAudio) {
    keepAliveAudio.pause();
    keepAliveAudio.currentTime = 0;
  }
  if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = 'none';
    } catch {
      // Ignore
    }
  }
}

/** Call inside a user click/tap handler to unlock Web Audio, silent background session, and Web Speech */
export async function unlockKitchenAudio(enableKeepAlive = true): Promise<boolean> {
  let unlocked = false;
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      // Play a 1-sample silent buffer to firmly unlock iOS/Safari/Chrome AudioContext
      const silentBuffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = silentBuffer;
      source.connect(ctx.destination);
      source.start(0);
      unlocked = ctx.state === 'running';
    } catch {
      // Ignore resume rejection if browser blocks audio
    }
  }

  // Warm up browser speech synthesis voices list
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.resume();
    } catch {
      // Ignore
    }
  }

  if (enableKeepAlive) {
    const keepAliveStarted = await startBackgroundAudioKeepAlive();
    unlocked = unlocked || keepAliveStarted;
  }

  return unlocked;
}

/** Gentle two-note Himalayan bell chime before speaking an order (plays even in background tabs) */
export function playCafeChime(): Promise<void> {
  return new Promise((resolve) => {
    const ctx = getAudioContext();
    if (!ctx) {
      resolve();
      return;
    }

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const notes = [659.25, 880, 1046.5]; // E5 -> A5 -> C6 crisp kitchen bell
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const startAt = now + idx * 0.13;
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.22, startAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.36);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.38);
      });
      window.setTimeout(resolve, 480);
    } catch {
      resolve();
    }
  });
}

export function stopActiveSpeech(): void {
  if (speechHeartbeatTimer !== null) {
    window.clearInterval(speechHeartbeatTimer);
    speechHeartbeatTimer = null;
  }
  if (currentBufferSource) {
    try {
      currentBufferSource.stop();
      currentBufferSource.disconnect();
    } catch {
      // Already stopped
    }
    currentBufferSource = null;
  }
  if (currentAudioElement) {
    currentAudioElement.pause();
    currentAudioElement.currentTime = 0;
    currentAudioElement = null;
  }
  if (currentObjectUrl) {
    URL.revokeObjectURL(currentObjectUrl);
    currentObjectUrl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export function buildLocalSpokenScript(orders: KitchenOrder[], mode: AnnouncementMode): string {
  if (orders.length === 0) return '';

  if (mode === 'new_order') {
    const order = orders[0];
    const loc = order.tableOrRoom?.trim() || 'Cafe Counter';
    const itemsText = order.items
      .map((item) => {
        const extras: string[] = [];
        if (item.portion) extras.push(item.portion);
        if (item.requiredChoiceLabel) extras.push(item.requiredChoiceLabel);
        if (item.addOns.length > 0) {
          extras.push(item.addOns.map((a) => `with ${a.label}`).join(' and '));
        }
        return `${item.quantity} ${item.name}${extras.length ? ` ${extras.join(' ')}` : ''}`;
      })
      .join(', ');
    const notePart = order.notes ? ` Note: ${order.notes}.` : '';
    const pahadiPart = order.hasPahadiSpecial ? ' Includes a slow cooked Pahadi special.' : '';
    return `New cafe order from ${loc} for ${order.customerName}. ${itemsText}.${notePart}${pahadiPart} Total ${order.totalAmount} rupees.`;
  }

  const count = orders.length;
  const header =
    mode === 'reminder'
      ? `Kitchen reminder. You have ${count} open ${count === 1 ? 'order' : 'orders'} waiting to be started.`
      : `Kitchen briefing. You have ${count} active ${count === 1 ? 'order' : 'orders'}.`;

  const summaries = orders.slice(0, 4).map((o) => {
    const loc = o.tableOrRoom?.trim() || o.customerName;
    const topItems = o.items
      .slice(0, 3)
      .map((i) => `${i.quantity} ${i.name}`)
      .join(', ');
    return `${loc}: ${topItems}`;
  });

  return `${header} ${summaries.join('. ')}.`;
}

/** Speak text via browser Web Speech API with Chrome anti-freeze heartbeat and safety timeout */
export function speakWithBrowserSpeech(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
      resolve(false);
      return;
    }

    let settled = false;
    let started = false;
    const maxWaitMs = Math.max(12_000, Math.min(35_000, text.length * 115));

    const finish = (didSpeak: boolean) => {
      if (settled) return;
      settled = true;
      if (speechHeartbeatTimer !== null) {
        window.clearInterval(speechHeartbeatTimer);
        speechHeartbeatTimer = null;
      }
      window.clearTimeout(safetyTimer);
      resolve(didSpeak);
    };

    const safetyTimer = window.setTimeout(() => {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
      finish(started);
    }, maxWaitMs);

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-IN';
      utterance.rate = 0.98;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => v.lang.toLowerCase().includes('en-in')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (preferred) {
        utterance.voice = preferred;
      }

      utterance.onstart = () => {
        started = true;
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);

      window.speechSynthesis.speak(utterance);
      window.speechSynthesis.resume();

      // Chrome bug workaround: keep speechSynthesis unpaused during longer announcements
      speechHeartbeatTimer = window.setInterval(() => {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      }, 3500);
    } catch {
      finish(false);
    }
  });
}

/**
 * Play Gemini WAV audio directly through the already-unlocked Web Audio AudioContext!
 * Unlike `new Audio().play()`, AudioContext BufferSource is NOT blocked by autoplay policy
 * when orders arrive asynchronously from another browser or while this tab is in the background.
 */
async function playBase64Wav(base64Audio: string, mimeType = 'audio/wav'): Promise<void> {
  stopActiveSpeech();

  const binary = window.atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Primary path: decode & play through unlocked shared AudioContext (works in background tabs!)
  const ctx = getAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (ctx.state === 'running') {
        const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
        await new Promise<void>((resolve) => {
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(ctx.destination);
          currentBufferSource = source;
          source.onended = () => {
            if (currentBufferSource === source) {
              currentBufferSource = null;
            }
            resolve();
          };
          source.start(0);
        });
        return;
      }
    } catch {
      // Fall through to HTMLAudioElement fallback
    }
  }

  // Secondary fallback: HTMLAudioElement
  await new Promise<void>((resolve, reject) => {
    try {
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      currentObjectUrl = url;

      const audio = new Audio(url);
      currentAudioElement = audio;
      audio.onended = () => {
        if (currentObjectUrl === url) {
          URL.revokeObjectURL(url);
          currentObjectUrl = null;
        }
        currentAudioElement = null;
        resolve();
      };
      audio.onerror = () => {
        if (currentObjectUrl === url) {
          URL.revokeObjectURL(url);
          currentObjectUrl = null;
        }
        currentAudioElement = null;
        reject(new Error('Browser could not play the synthesized audio clip.'));
      };

      void audio.play().catch((playErr) => {
        reject(playErr instanceof Error ? playErr : new Error('Audio playback was blocked.'));
      });
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to decode WAV audio.'));
    }
  });
}

/** Show a native OS / PWA Service Worker notification (essential when tab is in background) */
export async function showKitchenSystemNotification(
  order: KitchenOrder,
  mode: AnnouncementMode = 'new_order',
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const location = order.tableOrRoom?.trim() || 'Cafe Counter';
  const itemsSummary = order.items
    .slice(0, 4)
    .map((i) => `${i.quantity}× ${i.name}`)
    .join(', ');
  const extraCount = order.items.length > 4 ? ` +${order.items.length - 4} more` : '';

  const title =
    mode === 'reminder'
      ? `Waiting Order · ${location}`
      : `New Cafe Order · ${location} (₹${order.totalAmount})`;
  const body = `${order.customerName}: ${itemsSummary}${extraCount}${order.notes ? ` · Note: ${order.notes}` : ''}`;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `peaceful-kitchen-${order.orderId}`,
    renotify: true,
    requireInteraction: true,
    vibrate: [240, 120, 240],
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fall back to direct window Notification
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // Ignore unsupported notification environments
  }
}

export async function announceOrdersAloud({
  orders,
  mode,
  engine,
  voiceName,
  onScriptReady,
}: {
  orders: KitchenOrder[];
  mode: AnnouncementMode;
  engine: VoiceEngine;
  voiceName: AdminVoiceName;
  onScriptReady?: (script: string) => void;
}): Promise<VoiceSpeakResult> {
  if (orders.length === 0) {
    return { ok: true, script: '', usedEngine: engine };
  }

  await playCafeChime();

  const localScript = buildLocalSpokenScript(orders, mode);
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const isBackgroundTab = typeof document !== 'undefined' && document.hidden;

  // When tab is in background & online, prefer Gemini WAV over AudioContext even if 'device' was selected,
  // because Chromium pauses window.speechSynthesis in hidden tabs whereas AudioContext WAV plays cleanly!
  const shouldUseGemini =
    isOnline && (engine === 'gemini' || (isBackgroundTab && engine === 'device'));

  if (!shouldUseGemini) {
    onScriptReady?.(localScript);
    await speakWithBrowserSpeech(localScript);
    return { ok: true, script: localScript, usedEngine: 'device' };
  }

  // Gemini AI Voice via admin-authenticated server-side /api/ai/announce-order
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 14_000);

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    const now = Date.now();
    const response = await fetch('/api/ai/announce-order', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        mode,
        voiceName,
        orders: orders.slice(0, 8).map((o) => ({
          billNumber: o.billNumber,
          customerName: o.customerName,
          tableOrRoom: o.tableOrRoom,
          notes: o.notes,
          totalAmount: o.totalAmount,
          hasPahadiSpecial: o.hasPahadiSpecial,
          kitchenStatus: o.kitchenStatus,
          waitingMinutes: Math.max(0, Math.round((now - o.createdAtMs) / 60000)),
          items: o.items.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            portion: i.portion,
            requiredChoiceLabel: i.requiredChoiceLabel,
            addOns: i.addOns.map((a) => ({ label: a.label })),
          })),
        })),
      }),
    });

    window.clearTimeout(timeout);

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      script?: string;
      audioBase64?: string;
      mimeType?: string;
      error?: string;
    } | null;

    if (response.ok && data?.ok && data.audioBase64 && data.script) {
      onScriptReady?.(data.script);
      await playBase64Wav(data.audioBase64, data.mimeType || 'audio/wav');
      return { ok: true, script: data.script, usedEngine: 'gemini' };
    }

    // Automatic fallback: speak immediately via Device Voice so the kitchen NEVER stays silent!
    const fallbackScript = data?.script || localScript;
    onScriptReady?.(fallbackScript);
    await speakWithBrowserSpeech(fallbackScript);
    return {
      ok: true,
      script: fallbackScript,
      usedEngine: 'device',
      fellBackToDevice: engine === 'gemini',
      error: engine === 'gemini' ? data?.error : undefined,
    };
  } catch (error) {
    window.clearTimeout(timeout);
    // Automatic fallback to Device Voice on network/timeout/decode error
    onScriptReady?.(localScript);
    await speakWithBrowserSpeech(localScript);
    return {
      ok: true,
      script: localScript,
      usedEngine: 'device',
      fellBackToDevice: engine === 'gemini',
      error:
        engine === 'gemini'
          ? error instanceof Error
            ? `Spoke via Device Voice (${error.message})`
            : 'Spoke via Device Voice because AI voice server timed out.'
          : undefined,
    };
  }
}
