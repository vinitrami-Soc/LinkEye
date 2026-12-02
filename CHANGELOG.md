# Changelog

## Unreleased

- **Install and share:** LinkEye can be added to the home screen, and on Android a text message can be
  shared straight to it; the message stays on the phone until it is checked.
- **Steadier page:** nothing jumps while the headline animates; Lighthouse mobile 100 in all four categories.
- **Known malware links:** each stop is checked against URLhaus (abuse.ch). Only website names are sent.
- **What we checked:** every result lists each check, what it found and where the fact came from,
  including the day the website was registered and the time of the check.
- **Signs in the message:** pressure tricks in a pasted text (a deadline, a small fee, a threat) are
  pointed out, apart from the verdict.
- **34 brands:** TfL and ULEZ, the Dartford Crossing, the Post Office, Tesco, Vodafone, EE, O2 and BT added.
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
