# Changelog

## Unreleased

- **Misspelled addresses:** `paypak.com`, `amazom.com` and `gogle.com` no longer look safe. The result names the real
  address they imitate, and "Open anyway" goes away. Next to a word like "login" it is "Likely scam".
- **Links in look-alike letters:** a pasted `аmazon.com` with a Cyrillic first letter was checked as `mazon.com` and
  looked safe. It is now read whole, and so are links with invisible characters, fancy fonts or `[.]` in them.
- **80 brands,** 30 more, among them Google, YouTube, LinkedIn, Chase, Wells Fargo, Bank of America, Adobe and DocuSign.
- **Privacy fix:** tapping "Check link" before the page had fully loaded put the pasted text in the page's address.
  Now nothing is sent and the text stays in the box.
- **What we checked, about this link:** each line now names the website and what is known about it: the registrar,
  how many malware links were ever recorded there, its ending, what it answered, and who issued its certificate.
  Before, honest websites got six of eight lines word for word the same.
- **What to do now:** every result gives the next steps under the verdict: the real company's own address to type,
  7726 for the text, and 159 for the bank if it's too late.
- **Live lists of dangerous websites:** each stop is checked against Cloudflare 1.1.1.2 and Quad9 during the check.
  On phishing sites up to 2 days old, "Likely scam" rose from 4% to 73%. Only website names are sent.
- **Facebook and Instagram links:** they send a checker to their login page, which hid the link inside. It is now
  followed.
- **Messages without a link:** "Hi mum, this is my new number", "move your savings" and "send me the code" now get
  their signs and what to do, instead of an error.
- **Links hidden inside links:** a scam address wrapped in a Google, Facebook, YouTube, Outlook, LinkedIn or Bing
  link is now found and followed. Before, it could end as "Looks safe".
- **Rules tested on real data:** on phishing sites it had never seen, 7 times as many are called "Likely scam";
  false warnings on popular UK websites fell from 1.14% to 0.23% (`docs/ACCURACY.md`).
- **Where the link starts:** a scam page that sends our check on to the real website no longer looks safe.
- **Fixed false alarms:** government services on `service.gov.uk` called free hosting, Estonian websites read as
  EE, and names in other languages called look-alikes.
- **"Royal Mail’s own website":** the result says so when an address really is the brand's.
- **50 brands** (now 80), and a new sign in the message: being told to reply or copy the link to make it work.
- **Found by search engines:** every page names its own address (canonical), About and Privacy get a link
  preview, a sitemap lists the three pages, the home page carries WebSite data, and a wrong address shows a
  LinkEye "not found" page that search engines skip.
- **Install and share:** LinkEye can be added to the home screen, and on Android a text message can be
  shared straight to it; the message stays on the phone until it is checked.
- **Steadier page:** nothing jumps while the headline animates; Lighthouse mobile 100 in all four categories.
- **Known malware links:** each stop is checked against URLhaus (abuse.ch). Only website names are sent.
- **What we checked:** every result lists each check, what it found and where the fact came from,
  including the day the website was registered and the time of the check.
- **Signs in the message:** pressure tricks in a pasted text (a deadline, a small fee, a threat) are
  pointed out, apart from the verdict.
- **More brands:** TfL and ULEZ, the Dartford Crossing, the Post Office, Tesco, Vodafone, EE, O2 and BT added.
- **Fewer false alarms:** a website a few months old with nothing else wrong, and an http site that
  refuses the check, no longer get "Be careful".

## 1.0.0 (2026-11-30)

The first release.

- **Checker:** paste a link, a whole message or a QR code. Up to 3 links per check, followed hop by hop
  (up to 10) without opening the page.
- **Verdicts:** Likely scam, Be careful or Looks safe ("No red flags found"), with the reasons in plain
  words, every stop on the way and the real website highlighted.
- **Checks:** registrable domain (Public Suffix List), domain age (RDAP), borrowed brand names and real
  addresses for 26 UK brands, look-alike letters, link shorteners, free hosting, cheap endings.
- **Safety:** SSRF guard with connect-time DNS checks, headers-only requests, strict CSP, a 17-case SSRF
  test suite and an accuracy corpus of real UK websites and scam patterns.
- **Design:** the Kinetic Type design, accessible to WCAG 2.2 AA, with About and Privacy pages.
- **Privacy:** nothing pasted is stored or logged; QR codes are read on the phone.
