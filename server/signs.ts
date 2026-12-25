// Signs in the pasted message itself, apart from its links: the pressure tricks UK scam texts use (they rush
// you, ask for a small payment, threaten, ask for details, or offer money you didn't expect). They are shown
// as their own list and never change a link's verdict. The text is read here and dropped, like the rest.
import { extractLinks } from './links.js';

type Sign = (words: string) => string | null;

const quote = (pattern: RegExp, say: (m: string) => string): Sign => (words) => {
  const m = pattern.exec(words);
  return m ? say(m[0]) : null;
};

const PAYING = /\b(?:fee|charge|pay|payment|postage|redelivery|customs|toll|fine|penalty|unpaid|outstanding)\b/i;
// Under 100 in a currency, and not the start of a bigger number (£245.30, £1,000).
const SMALL_SUM = /[£$€]\s?\d{1,2}(?:\.\d{2})?(?![\d,.]*\d)/;

const SIGNS: Sign[] = [
  quote(
    /\b(?:within|in the next) \d{1,2} ?(?:hours?|hrs?|days?)\b|\b(?:today|tonight) only\b|\bimmediately\b|\burgent(?:ly)?\b|\bfinal (?:notice|warning|reminder|attempt)\b|\blast (?:chance|attempt|reminder)\b|\b(?:expires?|expiring) (?:today|tonight|soon)\b/i,
    (m) => `It rushes you: “${m}”. Scams push you to act before you think.`,
  ),
  (words) => {
    const sum = PAYING.test(words) ? SMALL_SUM.exec(words) : null;
    return sum ? `It asks for a small payment (${sum[0]}). A tiny fee is a common way to get your card details.` : null;
  },
  quote(
    /\b(?:suspended|suspension|locked|frozen|deactivated|disconnected|legal action|court action|bailiffs?|(?:will be )?returned to sender|will be (?:returned|destroyed|disposed of)|penalty charge)\b/i,
    (m) => `It threatens you: “${m}”. Threats are a common way to make you panic.`,
  ),
  quote(
    /\b(?:confirm|verify|update|re-?enter|validate) (?:your )?(?:details|information|identity|account|payment (?:details|information|method)|card(?: details)?|bank details|password)\b/i,
    (m) => `It asks you to “${m}”. Be wary of giving details through a link in a text.`,
  ),
  quote(
    /\breply (?:with )?["'“]?(?:y|yes|ok|1)\b[^.!?]{0,60}\b(?:exit|close|re-?open|open|activate)\b[^.!?)]{0,60}|\bcopy (?:the |this )?link (?:in)?to (?:your |the )?(?:safari|chrome|browser)(?: browser)?/i,
    (m) => `It tells you how to make the link work: “${m.trim()}”. iPhones switch off links from strangers to protect you, and this turns that off.`,
  ),
  quote(
    /\b(?:you(?:'|’)ve won|you have won|claim your (?:reward|prize|refund|gift)|refund (?:is )?(?:due|pending|available|ready)|tax rebate|free gift)\b/i,
    (m) => `It offers money or a reward you didn’t expect: “${m}”.`,
  ),
];

/** Plain sentences, at most one per kind of sign, in a fixed order. */
export function messageSigns(text: string): string[] {
  let words = text;
  for (const link of extractLinks(text)) words = words.split(link).join(' ');
  return SIGNS.map((sign) => sign(words)).filter((s): s is string => s !== null);
}
