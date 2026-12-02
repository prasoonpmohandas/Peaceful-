import { PROPERTY } from '../data/propertyData';
import type {
  CafeOrderSubmission,
  StayInquirySubmission,
  TelegramSendResult,
} from '../types/cafe';

/**
 * Sends a formatted notification to up to two configured Telegram chat IDs.
 * Reads VITE_TELEGRAM_BOT_TOKEN, VITE_TELEGRAM_CHAT_ID_1, and VITE_TELEGRAM_CHAT_ID_2.
 * When env vars are not configured (e.g., preview environments), simulates a clean
 * successful submission so guests and owners can verify the complete flow end-to-end.
 */
export async function sendToTelegram(message: string): Promise<TelegramSendResult> {
  const botToken = import.meta.env.VITE_TELEGRAM_BOT_TOKEN?.trim();
  const chatIds = [
    import.meta.env.VITE_TELEGRAM_CHAT_ID_1?.trim(),
    import.meta.env.VITE_TELEGRAM_CHAT_ID_2?.trim(),
  ].filter((id): id is string => Boolean(id));

  if (!botToken || chatIds.length === 0) {
    // Graceful preview simulation when Telegram credentials are not set
    await new Promise((resolve) => setTimeout(resolve, 450));
    return {
      ok: true,
      mode: 'preview',
      formattedMessage: message,
      sentCount: 0,
    };
  }

  const endpoint = `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;

  const responses = await Promise.allSettled(
    chatIds.map(async (chatId) => {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
        }),
      });
      if (!response.ok) {
        throw new Error(`Telegram responded with status ${response.status}`);
      }
      return response.json();
    }),
  );

  const succeeded = responses.filter((r) => r.status === 'fulfilled').length;

  if (succeeded === 0) {
    return {
      ok: false,
      mode: 'live',
      formattedMessage: message,
      sentCount: 0,
      error:
        'Could not reach the kitchen notification service right now. You can send your order directly via WhatsApp below.',
    };
  }

  return {
    ok: true,
    mode: 'live',
    formattedMessage: message,
    sentCount: succeeded,
  };
}

export function formatCafeOrderMessage(order: CafeOrderSubmission): string {
  const timestamp = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const itemLines = order.items.map((item) => {
    const details: string[] = [];
    if (item.portion) {
      details.push(item.portion === 'half' ? 'Half' : 'Full');
    }
    if (item.requiredChoiceLabel) {
      details.push(item.requiredChoiceLabel);
    }
    if (item.addOns.length > 0) {
      details.push(item.addOns.map((a) => `+ ${a.label}`).join(', '));
    }
    const suffix = details.length > 0 ? ` (${details.join(' · ')})` : '';
    const lineTotal = item.unitPrice * item.quantity;
    return `• ${item.quantity} × ${item.name}${suffix} — ₹${lineTotal}`;
  });

  const hasPahadi = order.items.some((item) => item.isPahadiSpecial);

  const lines = [
    `NEW CAFE ORDER — ${PROPERTY.name}`,
    `Time: ${timestamp}`,
    `Guest: ${order.customerName.trim()}`,
    ...(order.tableOrRoom.trim() ? [`Table / Room: ${order.tableOrRoom.trim()}`] : []),
    '',
    'Order Items:',
    ...itemLines,
    '',
    `Estimated Total: ₹${order.totalAmount}`,
    ...(hasPahadi
      ? ['Note: Includes Pahadi specialty (may require 3–4 hrs preparation).']
      : []),
    ...(order.notes.trim() ? [`Kitchen Notes: ${order.notes.trim()}`] : []),
  ];

  return lines.join('\n');
}

export function formatStayInquiryMessage(inquiry: StayInquirySubmission): string {
  const lines = [
    `NEW STAY INQUIRY — ${PROPERTY.name}`,
    `Guest: ${inquiry.name.trim()}`,
    `Phone / WhatsApp: ${inquiry.phone.trim()}`,
    `Room Preference: ${inquiry.roomPreference}`,
    `Check-in: ${inquiry.checkIn || 'Flexible'}`,
    `Check-out: ${inquiry.checkOut || 'Flexible'}`,
    `Guests: ${inquiry.guests}`,
    ...(inquiry.message.trim() ? [`Message: ${inquiry.message.trim()}`] : []),
  ];

  return lines.join('\n');
}

export function buildWhatsAppUrl(text: string): string {
  return `${PROPERTY.whatsappBaseUrl}?text=${encodeURIComponent(text)}`;
}
