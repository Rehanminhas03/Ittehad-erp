import type { Lead } from '../../../salesApi';

/** The number as WhatsApp wants it: digits with the country code (0300… becomes 92300…, 051… becomes 9251…). */
export function whatsappNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (phone.trim().startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  if (digits.startsWith('3') && digits.length === 10) return `92${digits}`;
  return digits;
}

/**
 * The link that opens the chat. On an Android phone it opens WhatsApp Business itself (the business app's package), and falls back
 * to the normal wa.me link if that app is not installed. A computer, or an iPhone, uses wa.me: it opens whichever WhatsApp account is
 * signed in there (sign in to the business account on WhatsApp Web / Desktop).
 */
export function whatsappChatLink(number: string): string {
  const web = `https://wa.me/${number}`;
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return `intent://send?phone=${number}#Intent;scheme=whatsapp;package=com.whatsapp.w4b;S.browser_fallback_url=${encodeURIComponent(web)};end`;
  }
  return web;
}

const Logo = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden>
    <path fill="#25D366" d="M16 2.9A13 13 0 0 0 4.7 22.4L3 29l6.8-1.8A13 13 0 1 0 16 2.9z" />
    <path
      fill="#fff"
      d="M22.8 19.4c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1a8.6 8.6 0 0 1-4.3-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1.1 1.1-1.1 2.600s1.100 3 1.300 3.200c.2.200 2.200 3.400 5.400 4.700 2 .800 2.800.900 3.800.700.600-.100 1.900-.800 2.200-1.500.300-.800.300-1.400.200-1.500-.100-.200-.300-.200-.600-.400z"
    />
  </svg>
);

/**
 * A WhatsApp icon for a lead: one click opens the chat with the customer's number (no message is written). On a phone it opens
 * WhatsApp Business on an Android phone; on a computer, WhatsApp Web or the desktop app (whichever account is signed in there).
 */
export function WhatsAppButton({ lead, label = false }: { lead: Pick<Lead, 'prospectName' | 'prospectMobile'>; label?: boolean }) {
  const number = whatsappNumber(lead.prospectMobile);
  if (!number) return null;
  return (
    <a
      href={whatsappChatLink(number)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={`WhatsApp ${lead.prospectName}`}
      aria-label={`WhatsApp ${lead.prospectName}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2 py-1 ring-1 ring-emerald-200 hover:bg-emerald-50"
    >
      <Logo />
      {label && <span className="pr-1 text-sm font-medium text-emerald-800">WhatsApp</span>}
    </a>
  );
}
