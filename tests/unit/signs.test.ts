import { describe, expect, it } from 'vitest';
import { messageSigns } from '../../server/signs.js';

describe('signs in the message itself', () => {
  it('the parcel-fee text shows its rush, its small fee and its threat', () => {
    const signs = messageSigns('Royal Mail: Your parcel is on hold due to an unpaid shipping fee of £1.45. Pay within 24 hours or it will be returned to sender: https://rml-track.example/p/48213');
    expect(signs).toEqual([
      'It rushes you: “within 24 hours”. Scams push you to act before you think.',
      'It asks for a small payment (£1.45). A tiny fee is a common way to get your card details.',
      'It threatens you: “will be returned to sender”. Threats are a common way to make you panic.',
    ]);
  });

  it('asks for details, and offers money you didn’t expect', () => {
    expect(messageSigns('Your Clubcard points expire soon. Claim your reward now at tesco-points.example')).toEqual([
      'It rushes you: “expire soon”. Scams push you to act before you think.',
      'It offers money or a reward you didn’t expect: “Claim your reward”.',
    ]);
    expect(messageSigns('HMRC: please verify your identity to receive your tax rebate at hmrc-refund.example')).toEqual([
      'It asks you to “verify your identity”. Be wary of giving details through a link in a text.',
      'It offers money or a reward you didn’t expect: “tax rebate”.',
    ]);
  });

  // iPhones switch off links in texts from strangers; replying, or copying the link out, switches them back on.
  it('asks you to switch the link back on', () => {
    const say = (m: string) => `It tells you how to make the link work: “${m}”. iPhones switch off links from strangers to protect you, and this turns that off.`;
    expect(messageSigns('Your parcel is held. https://a.example (Please reply Y, then exit the text message and open it again to activate the link)')).toContain(say('reply Y, then exit the text message and open it again to activate the link'));
    expect(messageSigns('Pay your toll: https://a.example or copy the link to your Safari browser')).toContain(say('copy the link to your Safari browser'));
    expect(messageSigns('Reply YES to confirm your dentist appointment on Tuesday, or call us.')).toEqual([]);
    expect(messageSigns('Reply 1 for more information.')).toEqual([]);
  });

  it('family on a new number, money to move, and a code to share', () => {
    expect(messageSigns('Hi mum, I dropped my phone down the toilet, this is my new number. Can you text me on WhatsApp?')).toEqual([
      'It says it’s family on a new number: “Hi mum, I dropped my phone”. Call them on the number you already have before you answer.',
    ]);
    expect(messageSigns('This is the fraud team at your bank. Your money is at risk, please transfer your savings to a safe account.')).toEqual([
      'It asks you to move money: “transfer your savings”. When someone says your money isn’t safe and must be moved, it is always a scam.',
    ]);
    expect(messageSigns('Sent you a code by mistake, can you send me the 6-digit code please')).toEqual([
      'It asks for a code: “send me the 6-digit code”. A one-time code opens your account, so never share it, even with your bank.',
    ]);
  });

  it('reads across short sentences, and knows an ask from a warning', () => {
    expect(messageSigns('Hey Mum. I dropped my phone in the sink. This is my new number')).toHaveLength(1);
    expect(messageSigns('We will never ask you to send us your code.')).toEqual([]);
    expect(messageSigns('WhatsApp: forward me your verification code')).toHaveLength(1);
  });

  it('honest messages that use the same words have no signs', () => {
    for (const m of [
      'Hi Mum, I got a new phone case, see you Sunday', 'Hi Mum I lost my phone charger again', 'Your code is 482913. Never share your code with anyone.',
      'Don’t share the code with anyone, not even us.', 'You can transfer money between accounts in the app', 'Mum here is the recipe',
      'Hi Dad, new number plate looks great', 'Move your money to an account paying 4.5% interest', 'Can you send me your postcode',
    ]) expect(messageSigns(m), m).toEqual([]);
  });

  it('an ordinary message has no signs', () => {
    expect(messageSigns('Hi Mum, the parcel arrived today. Tracking: https://www.royalmail.com/track-your-item')).toEqual([]);
    expect(messageSigns('Your Tesco order will arrive today between 2pm and 4pm.')).toEqual([]);
    expect(messageSigns('Your bill of £245.30 is ready to view in the app.')).toEqual([]);
    expect(messageSigns('https://bit.ly/x')).toEqual([]);
  });

  it('words inside a link are not read as the message', () => {
    expect(messageSigns('https://pay-fee.example/final-notice/urgent?within=24-hours')).toEqual([]);
  });

  it('each kind of sign is listed once', () => {
    expect(messageSigns('URGENT! Final notice. Act immediately.')).toEqual(['It rushes you: “URGENT”. Scams push you to act before you think.']);
  });
});
