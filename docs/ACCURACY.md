# How accurate is LinkEye?

Measured on 2026-12-25 on real addresses, not on examples we made up.

## Result

Scored on lists the rules were never tuned on. The whole engine ran on a
pretend network where every page answers and nothing is known about age or malware, because old links are dead by now. A live check has those too, so it sees more than this.

| List (unseen half) | Sites | Any warning, before | Any warning, now | "Likely scam", before | "Likely scam", now |
|---|---|---|---|---|---|
| Phishing sites, 5 to 25 December 2026 | 8,289 | 85.87% | **88.30%** | 0.88% | **6.07%** |
| Real `.uk` sites in Chrome's top million | 6,508 | 1.14% (false) | **0.23%** (false) | 0.00% | 0.02% (1 site) |
| Real sites in Chrome's top 100,000 | 50,095 | 2.33% (false) | **1.26%** (false) | 0.00% | 0.01% |

"Before" is `main` at `52d8133`, measured the same way. About half of the warnings left on `.uk` sites are true
facts about pages served over plain http.

And one thing the lists can't show: the same scam link, wrapped in a redirect page of Google (two kinds),
Facebook, YouTube, Outlook or LinkedIn, was "Looks safe" on the live site in 6 cases out of 6. All six are now
"Likely scam" (`tests/unit/corpus.test.ts`). The first fix missed Facebook, which sends a server without a login to
its own login page; the live re-check found it and the second fix covers it.

## With the live lists

Cloudflare 1.1.1.2 and Quad9 were asked about these names on 2026-12-25, and the whole engine ran with and without
their answers. Only names that still had an address count.

| List | Sites | Any warning, address only | Any warning, with lists | "Likely scam", address only | "Likely scam", with lists |
|---|---|---|---|---|---|
| Phishing first seen 0 to 2 days ago | 187 | 82.9% | **96.8%** | 4.3% | **73.3%** |
| Phishing first seen 3 to 9 days ago | 178 | 86.0% | **93.8%** | 3.9% | **77.0%** |
| Real sites in Chrome's top 10,000 | 495 | 0.0% | 0.2% (1 site) | 0.0% | 0.0% |
| Real `.uk` sites in the top million | 599 | 0.0% | 0.2% (1 site) | 0.0% | 0.0% |

Read the phishing rows with care: these sites were already on a public feed, which such services may read too, and
half of them are hosted by Cloudflare itself. A scam that nobody has reported yet is on no list, so expect less on
the day a text goes out. One list alone means "Be careful", because of the 2 honest sites in 1,094.

## Method

- **Phishing:** every address in the [OpenPhish community feed](https://github.com/openphish/public_feed) from
  27 October to 25 December 2026, one per host: 26,029. Hosts first seen before 5 December (17,738) were used to
  write the rules; later ones (8,291, of which 8,289 are readable links) only to score them. The feed is for non-commercial use; it is not in this
  repository.
- **Honest:** Chrome's most visited sites ([CrUX top lists](https://github.com/zakird/crux-top-lists)), split in
  half by a hash of the address. One half was read to find false alarms, the other only to score. A few of these
  "honest" sites are not: copies of Roblox on other countries' endings are popular enough to be in the list.
- Addresses are read as text. None was opened or requested.
- Run it again with `npm run accuracy -- <phishing.txt> <crux.csv.gz>`.

## What the data changed

| Rule | Phishing hosts | Honest, top million | Decision |
|---|---|---|---|
| Any `xn--` address "looks like English" | 2 | 1,751 | Only when the letters really pass for English |
| Endings `.zip`, `.mov` | 0, 0 | 27, 33 | Dropped |
| Endings `.xyz`, `.icu`, `.rest` | 130, 9, 4 | 4,201, 246, 190 | Dropped: at most twice as common in phishing |
| Endings `.help`, `.host`, `.homes` | 88, 40, 20 | 126, 86, 118 | Added: 10 to 39 times as common |
| An IP address written into a name | 47 | 18 | Added |
| Public Suffix List "private" = free hosting | | `service.gov.uk`, `uk.com`, CDNs | Own list of hosts where anyone can publish |

An ending now counts only on a website less than a year old, or of unknown age.

## Two holes found by attacking our own rules

Neither shows in the lists, so each has its own tests (`tests/unit/api.test.ts`, `tests/unit/verdict.test.ts`):

- A scam could have added `?url=https://www.royalmail.com` to its address and been called "Royal Mail’s own
  website". Only well-known redirect pages are seen through; any other page is judged as the page people land on.
- A scam page can send a checker on to the real website. The address a link starts at, and how new it is, now count
  even when it ends somewhere genuine.

## What it still misses

About one phishing site in eight gets no warning from its address alone: ordinary-looking names, and honest websites
that were broken into. Most scam sites are days old, so the age check catches many of those live, but this
measurement can't show how many. The verdict "Looks safe" is worded "No red flags found" for this reason.
