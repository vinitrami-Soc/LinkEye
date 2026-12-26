// The names scam addresses borrow, and the addresses those companies really use. Plain text only (CLAUDE.md:
// no logos). Chosen and checked against two months of real phishing addresses (docs/ACCURACY.md).

export interface Brand {
  name: string;
  /** Words that name the brand in an address. */
  keys: string[];
  /** Registrable domains (or public suffixes) the brand really uses. Never a warning on these. */
  real: string[];
  /** Genuine, but never called the brand's own website: anyone can publish there, or another company shares the name. */
  also?: string[];
  /** An everyday word, a place or two letters: it counts only next to a word scams add (login, refund…). */
  common?: true;
  /** A name many honest addresses mention (adobe.example.com): it counts next to such a word, or as a website's whole name. */
  cited?: true;
  /** How to say an address is genuine, when "X’s own website" would be wrong. */
  own?: string;
}

const on = (label: string, endings: string) => endings.split(' ').map((e) => `${label}.${e}`);

// Every ending Google's plain name is used under in Chrome's top million.
const GOOGLE = on('google', `com com.hk co.jp co.id es it fr com.br de co.uk co.in ca se com.mx ro com.vn com.tw co.th ch com.co pl com.pe cl co.kr ru be at com.tr com.ar nl
  com.eg com.au com.my no dz com.ph gr com.ua bg pt fi cz com.sg co.nz gg lk dk co.za hu com.pk co.il cn co.ve com.ng com.et lv com.sa dev ee hr sk ge az si iq co.tz co.ke com.bd
  com.ai ie co.ma cat ba co.uz ae com.ec by rs com.nf com.mm ng lt com.kh mn com.bn gp com.gh com.np com.tn com.gt tn com.om com.cu com.bo com.lb ci co.cr org jo co.ao com.jm
  com.uy cm com.sv com.pr cd com.do co.zm co.ug com.py kz md mw com.ly hk`.replace(/\s+/g, ' '));

export const BRANDS: Brand[] = [
  { name: 'Royal Mail', keys: ['royalmail', 'royal-mail'], real: ['royalmail.com', 'royalmail.co.uk', 'royalmailgroup.com', 'parcelforce.com'] },
  { name: 'Evri', keys: ['evri', 'myhermes'], real: ['evri.com', 'myhermes.co.uk'], also: ['myhermes.de', 'myhermes.at'] },
  { name: 'DPD', keys: ['dpd'], real: [...on('dpd', 'co.uk com de fr ie ro pt cz lt ee lv be ch nl hr hu si sk com.pl'), 'dpdlocal.co.uk', 'dpdgroup.com', 'dpdgroup.co.uk'] },
  { name: 'DHL', keys: ['dhl'], real: [...on('dhl', 'com co.uk de es fr it nl pl com.pl'), 'dhlparcel.co.uk'] },
  { name: 'Parcelforce', keys: ['parcelforce'], real: ['parcelforce.com', 'royalmail.com'] },
  { name: 'Yodel', keys: ['yodel'], real: ['yodel.co.uk'] },
  { name: 'FedEx', keys: ['fedex'], real: ['fedex.com'] },
  { name: 'USPS', keys: ['usps'], real: ['usps.com', 'usps.gov'] },
  // GOV.UK comes first among the gov.uk names: a copy of plain gov.uk should say GOV.UK, not HMRC.
  { name: 'GOV.UK', keys: ['govuk', 'gov-uk'], real: ['gov.uk'], own: 'an official UK government address' },
  { name: 'HMRC', keys: ['hmrc'], real: ['gov.uk'] },
  { name: 'DVLA', keys: ['dvla'], real: ['gov.uk'], also: ['dvla.gov.gh'] },
  { name: 'NHS', keys: ['nhs'], real: ['nhs.uk', 'nhs.net', 'nhs.scot', 'nhs24.scot', 'nhs.wales'], also: ['nhsportal.net'], own: 'an official NHS address' },
  { name: 'TfL', keys: ['tfl', 'ulez'], real: ['tfl.gov.uk'] },
  { name: 'Dartford Crossing', keys: ['dartcharge', 'dart-charge', 'dartfordcrossing', 'dartford-crossing'], real: ['gov.uk'] },
  { name: 'TV Licensing', keys: ['tvlicensing', 'tv-licensing', 'tvlicence'], real: ['tvlicensing.co.uk'] },
  { name: 'Post Office', keys: ['postoffice', 'post-office'], real: ['postoffice.co.uk'], also: ['postoffice.co.za'] },
  { name: 'Barclays', keys: ['barclays', 'barclaycard'], real: ['barclays.co.uk', 'barclays.com', 'barclays.net', 'barclays', 'barclaysus.com', 'barclaycard.co.uk', 'barclaycardus.com'] },
  { name: 'HSBC', keys: ['hsbc'], real: [...on('hsbc', 'co.uk com uk com.hk com.sg com.my com.au ae com.eg com.mx co.in bank.in com.tw com.vn com.ph co.id co.jp com.mt bm'), 'hsbc', 'hsbcnet.com'], also: ['hbsc.org'] },
  { name: 'Lloyds', keys: ['lloyds', 'lloydsbank'], real: ['lloydsbank.com', 'lloydsbank.co.uk', 'lloydsbankinggroup.com'], also: ['lloyds.com', 'lloydspharmacy.com'] },
  { name: 'NatWest', keys: ['natwest'], real: ['natwest.com', 'natwestgroup.com', 'natwest.co.uk', 'natwestinternational.com', 'natwestmentor.co.uk'] },
  { name: 'Santander', keys: ['santander'], real: [...on('santander', 'co.uk com com.br es pt pl com.mx com.ar cl com.uy com.pe com.co de be'), 'santanderconsumer.co.uk', 'santanderconsumer.com', 'santanderconsumerusa.com', 'santanderforintermediaries.co.uk', 'santanderopenacademy.com', 'santanderx.com'] },
  { name: 'Halifax', keys: ['halifax'], real: ['halifax.co.uk', 'halifax-online.co.uk', 'halifax-intermediaries.co.uk', 'halifax-intermediariesonline.co.uk'], common: true },
  { name: 'Nationwide', keys: ['nationwide'], real: ['nationwide.co.uk', 'nationwide-intermediary.co.uk'], also: ['nationwide.com'], common: true },
  { name: 'Monzo', keys: ['monzo'], real: ['monzo.com'], also: ['monzo.me'] },
  { name: 'Starling', keys: ['starlingbank'], real: ['starlingbank.com'] },
  { name: 'Revolut', keys: ['revolut'], real: ['revolut.com'], also: ['revolut.me'] },
  { name: 'Chase', keys: ['chase'], real: ['chase.com', 'chase.co.uk', 'jpmorganchase.com'], common: true },
  { name: 'Wells Fargo', keys: ['wellsfargo'], real: ['wellsfargo.com', 'wellsfargorewards.com', 'wellsfargoadvisors.com'] },
  { name: 'Bank of America', keys: ['bankofamerica'], real: ['bankofamerica.com', 'bofa.com'] },
  { name: 'American Express', keys: ['americanexpress', 'amex'], real: ['americanexpress.com', ...on('americanexpress', 'co.uk com.au ca co.in bank.in co.jp com.mx com.sa co.il lk'), 'amex.com', 'aexp.com'] },
  { name: 'Scotiabank', keys: ['scotiabank'], real: [...on('scotiabank', 'com cl com.pe com.uy com.mx fi.cr'), 'scotiabankcolpatria.com'] },
  { name: 'PayPal', keys: ['paypal'], real: ['paypal.com', 'paypal.co.uk', 'paypalobjects.com', 'paypal-community.com', 'paypal.cn', 'paypalcorp.com', 'paypalinc.com'], also: ['paypal.me'] },
  { name: 'Coinbase', keys: ['coinbase'], real: ['coinbase.com'] },
  { name: 'Binance', keys: ['binance'], real: ['binance.com', 'binance.us', 'binance.org', 'binance.vision', 'binancefuture.com'], also: ['binance.tr', 'binance.th', 'binance.bh', 'binance.info'] },
  { name: 'KuCoin', keys: ['kucoin'], real: ['kucoin.com'] },
  { name: 'Bybit', keys: ['bybit'], real: ['bybit.com', 'bybit.eu', 'bybit-global.com'] },
  { name: 'OpenSea', keys: ['opensea'], real: ['opensea.io'] },
  { name: 'Uniswap', keys: ['uniswap'], real: ['uniswap.org'] },
  { name: 'MetaMask', keys: ['metamask'], real: ['metamask.io'] },
  { name: 'Trezor', keys: ['trezor'], real: ['trezor.io'] },
  { name: 'Trust Wallet', keys: ['trustwallet'], real: ['trustwallet.com'] },
  { name: 'Ledger', keys: ['ledger', 'ledgerlive'], real: ['ledger.com'], common: true },
  {
    name: 'Amazon',
    keys: ['amazon'],
    real: [...on('amazon', 'co.uk com de fr it es nl pl se ie com.be ca com.mx com.br com.au co.jp in sg ae sa eg com.tr co.za cn jobs science'), 'amazon-adsystem.com', 'media-amazon.com', 'ssl-images-amazon.com', 'primevideo.com'],
    also: ['amazonaws.com', 'amazon.dev', 'amazon.work', 'amazon.me'],
  },
  { name: 'eBay', keys: ['ebay'], real: [...on('ebay', 'co.uk com ie de fr it es nl be at ch pl ca com.au com.hk com.sg com.my in us'), 'ebayimg.com', 'ebaystatic.com'] },
  { name: 'Tesco', keys: ['tesco', 'clubcard'], real: ['tesco.com', 'tes.co', 'tescobank.com', 'tescomobile.com', 'tescoplc.com', 'tesco.ie', 'tesco.hu', 'tesco.sk', 'tesco-europe.com'] },
  { name: 'Booking.com', keys: ['bookingcom', 'booking-com'], real: ['booking.com'] },
  { name: 'Apple', keys: ['apple', 'icloud'], real: ['apple.com', 'icloud.com', 'apple-cloudkit.com', 'mzstatic.com', 'icloud-content.com', 'apple.news', 'apple.com.cn', 'icloud.com.cn'], also: ['appie.nl', 'lcloud.in.ua'] },
  {
    name: 'Microsoft',
    keys: ['microsoft', 'office365', 'outlook'],
    real: ['microsoft.com', 'microsoft', 'microsoft.ai', 'microsoftonline.com', 'microsoftonline.us', 'outlook.com', 'office365.com', 'office365.us', 'microsoftrewards.com', 'microsoft365.com', 'msn.com', 'bing.com', 'xbox.com', 'skype.com', 'office.net', 'microsoftedge.com', 'microsoft.design'],
    also: ['live.com', 'office.com', 'azure.com', 'sharepoint.com', 'onmicrosoft.com', 'microsoft.github.io', 'mcas.ms', 'microsoftpersonalcontent.com', 'microsoftcrmportals.com', 'powerappsportals.com', 'azurewebsites.net', 'windows.net'],
  },
  { name: 'Netflix', keys: ['netflix'], real: ['netflix.com', 'netflix.net'] },
  { name: 'Spotify', keys: ['spotify'], real: ['spotify.com', 'spotify.net', 'spotifycdn.com'], also: ['spotify.link', 'spoti.fi'] },
  { name: 'Vodafone', keys: ['vodafone'], real: on('vodafone', 'co.uk com de it es pt ie gr ro cz hu al com.tr com.eg ua nl qa com.au com.fj com.pg pf'), also: ['vodafoneidea.com', 'vodafoneziggo.nl'] },
  { name: 'EE', keys: ['ee'], real: ['ee.co.uk'], common: true },
  { name: 'O2', keys: ['o2'], real: ['o2.co.uk', 'virginmediao2.co.uk'], also: ['o2online.de', 'o2online.es', 'o2mail.de', 'o2.cz', 'o2.sk', 'o2.pl', 'o2.fr'], common: true },
  { name: 'BT', keys: ['bt'], real: ['bt.com', 'btinternet.com'], common: true },
  { name: 'TalkTalk', keys: ['talktalk'], real: ['talktalk.co.uk'], also: ['talktalk.ch'] },
  { name: 'Telstra', keys: ['telstra'], real: ['telstra.com', 'telstra.com.au'] },
  { name: 'AT&T', keys: ['att'], real: ['att.com', 'att.net', 'att.com.mx', 'att.jobs'], also: ['yahoo.com'], common: true },
  { name: 'Xfinity', keys: ['xfinity'], real: ['xfinity.com', 'xfinityprepaid.com'] },
  { name: 'Comcast', keys: ['comcast'], real: ['comcast.com', 'comcast.net'] },
  { name: 'GoDaddy', keys: ['godaddy'], real: ['godaddy.com'], also: ['godaddysites.com'] },
  { name: 'Aramex', keys: ['aramex'], real: [...on('aramex', 'com com.au co.nz co.za net'), 'aramexconnect.co.nz'] },
  { name: 'Airbnb', keys: ['airbnb'], real: on('airbnb', 'com co.uk com.br fr ca es mx co.in it com.ar de cl com.au com.tr com.co nl gr co.za jp pt co.kr fi dk pl com.ec com.sg co.ve ae ch com.mt com.ro be cz com.tw ie co.nz hu com.gt com.ua com.pe ru com.vn com.sv se at co.id co.cr no com.hk cn com.my com.bo si com.pa com.py rs com.hn gy cat'), cited: true },
  { name: 'Adobe', keys: ['adobe'], real: ['adobe.com', 'adobe.io', 'adobeconnect.com'], cited: true },
  { name: 'DocuSign', keys: ['docusign'], real: ['docusign.com', 'docusign.net', 'docusign.mil'], also: ['docusignhq.com'] },
  { name: 'Yahoo', keys: ['yahoo'], real: ['yahoo.com', 'yahoo.co.jp', 'yahoo.com.tw'], also: ['yahoo-mbga.jp', 'yahoo-net.jp', 'att.net'], cited: true },
  { name: 'AOL', keys: ['aol'], real: on('aol', 'com co.uk de ca'), common: true },
  { name: 'Walmart', keys: ['walmart'], real: [...on('walmart', 'com com.mx ca com.sv com.gt co.cr com.hn com.ni co.za'), 'wal-mart.com', 'walmartgift.com'], cited: true },
  // Anyone can post on these, so a genuine address says nothing about who wrote the page.
  {
    name: 'Google',
    keys: ['google', 'gmail', 'googlemail'],
    real: [],
    also: [...GOOGLE, 'google', 'google.play', 'google.github.io', 'gmail.com', 'googlemail.com', 'googleapis.com', 'googleusercontent.com', 'translate.goog', 'youtube.com'],
    cited: true,
  },
  { name: 'YouTube', keys: ['youtube'], real: [], also: ['youtube.com', 'youtu.be', 'youtube', 'youtube-nocookie.com', 'youtubekids.com', 'google.com'], cited: true },
  { name: 'LinkedIn', keys: ['linkedin'], real: [], also: ['linkedin.com', 'linkedin.cn'] },
  { name: 'TikTok', keys: ['tiktok'], real: [], also: ['tiktok.com', 'tiktokv.com', 'tiktok-row.net'], cited: true },
  { name: 'Telegram', keys: ['telegram'], real: [], also: ['telegram.org', 'telegram.me', 'telegram.dog', 'telegra.ph'], cited: true },
  { name: 'Discord', keys: ['discord'], real: [], also: ['discord.com', 'discord.gg'], cited: true },
  { name: 'Twitter', keys: ['twitter'], real: [], also: ['twitter.com', 'x.com'], cited: true },
  { name: 'GitHub', keys: ['github'], real: [], also: ['github.com', 'github.io', 'github.blog', 'github.co.jp', 'github.careers', 'githubusercontent.com'], cited: true },
  { name: 'Facebook', keys: ['facebook'], real: [], also: ['facebook.com', 'fb.com', 'fb.me', 'messenger.com', 'meta.com', 'facebook.net', 'fbcdn.net', 'fbsbx.com'] },
  { name: 'Instagram', keys: ['instagram'], real: [], also: ['instagram.com', 'instagr.am', 'cdninstagram.com', 'ig.me'] },
  { name: 'WhatsApp', keys: ['whatsapp'], real: [], also: ['whatsapp.com', 'whatsapp.net', 'wa.me'] },
  { name: 'Roblox', keys: ['roblox'], real: [], also: ['roblox.com', 'rbxcdn.com'] },
  { name: 'Steam', keys: ['steamcommunity', 'steampowered'], real: [], also: ['steamcommunity.com', 'steampowered.com', 'steamstatic.com'] },
];

// Words scam addresses join to a brand's name: "facebooklogin", "mydpd", "royalmail-redelivery".
export const LURES =
  'my login signin logon secure security verify verified verification confirm confirmation account accounts support help helpdesk helpline refund refunds claim update alert alerts notice notification service services customer care billing bill payment payments pay invoice delivery deliver redelivery parcel parcels package track tracking reschedule unlock recovery recover restore wallet connect gift reward rewards bonus prize points voucher auth sso webmail mail portal online official live team centre center app web www com http https id info uk gb tax fine fees fee charge penalty renew renewal licence license customs depot password access user page start bank banking kyc fraud dispute validate validation authorize authentication cancel cancellation suspended blocked reactivate protection settings manage device shipping shipment airdrop giveaway cashback desktop suite dapp'
    .split(' ');

// Short made-up names no other word contains, so they count anywhere in an address (paypaldashboard.app). Longer names always do.
export const COINED = new Set(['paypal', 'binance', 'kucoin', 'trezor', 'natwest', 'xfinity']);

// Wikis and app catalogues name a subject in front of their own address (roblox.fandom.com): not a disguise.
export const SUBJECT_SITES = new Set(['fandom.com', 'uptodown.com', 'softonic.com', 'malavida.com', 'aptoide.com', 'atlassian.net', 'qualtrics.com']);

// Words, places and honest companies one slip away from a watched name (Binance, Revolut, Google, PayPal…).
export const EVERYDAY = new Set(
  `veri everi samex annex case mono mozo gail yoel tresco finance bilance revolt revolute evolut telegraf twister youtuber telstar discard lloyd bankofafrica factbook clubcar efinity nfinity ledge leger leder lodger tresor
  monza manzo chasse chose chased chaser apples appel appli app13 itcloud ucloud ecloud ocloud acloud jcloud kcloud fithub hoogle adobo amazin goole payal papal tasco tosco tisco tessco ferex fedez bybet`.split(/\s+/),
);

// Hosting where anyone can put up a page in minutes. The Public Suffix List's private section is wider than
// this: it also holds service.gov.uk (real government services), sold endings such as uk.com, and CDNs.
export const OPEN_HOSTS = new Set(
  `pages.dev workers.dev r2.dev trycloudflare.com vercel.app netlify.app github.io gitlab.io gitbook.io blogspot.com web.app firebaseapp.com
  weebly.com weeblysite.com wixsite.com wixstudio.com square.site webflow.io framer.app framer.website framer.ai framer.media typedream.app
  replit.app repl.co replit.dev glitch.me onrender.com herokuapp.com fly.dev railway.app bolt.host lovable.app base44.app wasmer.app
  edgeone.dev edgeone.app deno.dev surge.sh teleporthq.app 4everland.app godaddysites.com jimdofree.com jimdosite.com webador.com craftum.io
  tilda.ws tiiny.site flazio.online mystrikingly.com carrd.co myshopify.com wordpress.com 000webhostapp.com infinityfree.me duckdns.org ngrok.io
  ngrok-free.app ngrok.app zrok.io dpdns.org eu.org backblazeb2.com linodeobjects.com digitaloceanspaces.com amazonaws.com azurewebsites.net
  cprapid.com plesk.page cpanel.site temporary.site mybluehost.me contaboserver.net hstgr.cloud tw1.ru pinme.dev zapier.app notion.site`.split(/\s+/),
);

export const SHORTENERS = new Set(
  `bit.ly bitly.com bit.do tinyurl.com t.co ow.ly is.gd v.gd cutt.ly cutt.us rb.gy shorturl.at shorturl.com shorturl.fm short.gy tiny.cc tiny.one tiny.pl
  rebrand.ly buff.ly t.ly s.id lnkd.in qrco.de urlz.fr goo.su x.gd n9.cl u.to u.gy urlto.me surl.li clck.ru vk.cc lihi.cc kutt.it bl.ink ln.run
  t1p.de dub.sh shrtco.de me-qr.com qrs.ly l.ead.me zd.lc linkly.link adf.ly trib.al dlvr.it soo.gd goo.gl`.split(/\s+/),
);

// Redirect pages that exist only to pass people on, so a link hidden inside them is where the visitor ends up. Any
// other page that carries a link is still the page they land on.
export const REDIRECT_SITES = new Set(['facebook.com', 'instagram.com', 'youtube.com', 'linkedin.com', 'outlook.com', 'office.com', 'bing.com', ...GOOGLE, 't.co', 'x.com', 'reddit.com']);

// Endings at least four times more common among two months of phishing sites than among Chrome's top million.
export const RISKY_TLDS = ['top', 'click', 'cfd', 'sbs', 'buzz', 'help', 'host', 'homes'];
