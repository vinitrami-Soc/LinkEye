// "What to do now": the few steps that matter for each answer, most urgent first. UK advice, checked on 2026-12-25:
// 7726 (NCSC) and 159 (Stop Scams UK). Sources are in docs/DECISIONS.md, D-015.
import type { Level } from '../src/model.js';
import { BRANDS } from './brands.js';

const REPORT = 'Forward a scam text to 7726. It’s free in the UK, and helps phone networks block the sender. Then delete it.';
const BANK = 'Call your bank now: dial 159, or the number on your card.';

/** How to reach the real company without the link. */
function realWay(name: string | null): string {
  const brand = BRANDS.find((b) => b.name === name);
  const site = brand?.real[0] ?? brand?.also?.[0];
  return `Expecting something from ${brand?.name ?? 'this company'}? Use its app if you have it, or type ${site ?? 'its address'} yourself.`;
}

/** `brand`: the name the address borrows, if any. `incomplete`: the check stopped early, so trying again may help. */
export function nextSteps(level: Level, brand: string | null, incomplete: boolean): string[] {
  if (level === 'scam') return ['Don’t open it, and don’t reply.', realWay(brand), REPORT, `Already typed in card or bank details? ${BANK}`];
  if (level === 'careful') {
    return [
      'Don’t type a password, a card number or a code on this website.',
      realWay(brand),
      incomplete ? 'Try the check again in a few minutes: the website may only have been busy.' : 'Came as a text you didn’t expect? Forward it to 7726, free in the UK.',
    ];
  }
  return ['Ask yourself if you were expecting this message.', 'Stop if the page asks for a password, a card number or a code you didn’t expect.'];
}

/** For a message with no link in it but with signs of a scam. */
export const MESSAGE_STEPS = [
  'Don’t reply, and don’t call a number from the message.',
  'Call the person or company on a number you already have.',
  REPORT,
  `Already sent money or a code? ${BANK}`,
];
