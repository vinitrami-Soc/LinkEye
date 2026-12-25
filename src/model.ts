// What the UI draws. The verdict engine (Phase 2) and POST /api/inspect will produce these shapes, so
// all wording in them is written for the reader, in plain English.

export type Level = 'safe' | 'careful' | 'scam';
export type Severity = 'warn' | 'danger';
/** `hides`: a page that did not redirect, but whose address carries the next link inside it. */
export type HopKind = 'start' | 'shortener' | 'hides' | 'redirect' | 'final';

export interface Flag {
  severity: Severity;
  text: string;
}

export interface Hop {
  n: number;
  /** Host as it should be shown. Punycode is shown as is, never decoded into lookalike letters. */
  host: string;
  /**
   * The registrable domain (eTLD+1) at the end of `host`, the part that says who really runs the site.
   * Shown highlighted, with everything before it muted, following Chromium's URL display rules.
   */
  domain: string;
  kind: HopKind;
  /** HTTP status, or null when the site did not answer. */
  status: number | null;
  /** One line: what this stop is. */
  note: string;
  /** Short phrases raised at this stop. */
  flags: Flag[];
}

/**
 * One check LinkEye ran, for the "What we checked" list. `state`: ok (nothing wrong), info (a fact, not a
 * judgement), warn, danger, or unknown (the check couldn't run).
 */
export type CheckState = 'ok' | 'info' | 'warn' | 'danger' | 'unknown';

export interface Check {
  label: string;
  result: string;
  /** Where the fact came from. */
  source: string;
  state: CheckState;
}

export interface LinkResult {
  level: Level;
  summary: string;
  /** Biggest reason first. */
  reasons: Flag[];
  hops: Hop[];
  /** Shown as text. Only becomes a link for a full "Looks safe" result. */
  finalUrl: string;
  /** Some checks could not run (offline, timeout). */
  partial?: boolean;
  /** The link as found in the text (https:// added when it had no scheme). Set by the server. */
  input?: string;
  /** Registrable domain of the last stop, or null for a bare IP address. Set by the server. */
  domain?: string | null;
  /** Days since the last stop's domain was registered, or null when unknown. Set by the server. */
  ageDays?: number | null;
  /** The day the registry says that domain was registered (YYYY-MM-DD), or null when unknown. */
  registered?: string | null;
  /** Every check that ran, what it found and where the fact came from. Set by the server. */
  checks?: Check[];
  /** Why following stopped early, if it did. */
  stopped?: StopReason | null;
  /** What to do now, most urgent first, in plain sentences. Set by the server. */
  next?: string[];
}

export type StopReason = 'timeout' | 'blocked' | 'port' | 'unreachable' | 'too-many-hops' | 'tls' | 'scheme';

/** The body of a successful POST /api/inspect. */
export interface InspectResponse {
  /** Empty when the text has no link but does have signs of a scam: then `signs` and `next` say it all. */
  results: LinkResult[];
  /** Links found beyond the ones checked. */
  more: number;
  /** When the server ran the check (ISO 8601). */
  checkedAt?: string;
  /** Signs in the message itself that scam texts often use, in plain sentences. They never change a verdict. */
  signs?: string[];
  /** What to do now about a message that has no link. A link's own steps are in its result. */
  next?: string[];
}

export type ApiError = 'invalid' | 'no-link' | 'method' | 'too-large' | 'type' | 'rate' | 'server';
