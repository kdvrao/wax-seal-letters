/** What one letter is made of, and the rules for a good one. The page and the server both use this file. */

export type WaxId = 'red' | 'green' | 'navy' | 'gold';

export interface Wax {
  readonly id: WaxId;
  readonly label: string;
  /** Paint for the wax on the page: body, shadow, light and shine, then the raised initials. */
  readonly base: string;
  readonly shade: string;
  readonly lit: string;
  readonly shine: string;
  readonly mark: string;
}

export const waxes: readonly Wax[] = [
  { id: 'red', label: 'Deep red', base: '#a3131f', shade: '#4b1a24', lit: '#ffd9cf', shine: '#ffd2c2', mark: '#db5c57' },
  { id: 'green', label: 'Forest green', base: '#1f5a3c', shade: '#3a3140', lit: '#fbf3d2', shine: '#dcebcf', mark: '#6fa57c' },
  { id: 'navy', label: 'Navy', base: '#22376e', shade: '#3c2b40', lit: '#fdeede', shine: '#d5def0', mark: '#7489c4' },
  { id: 'gold', label: 'Gold', base: '#c98f2e', shade: '#6b3a30', lit: '#fff3cf', shine: '#fff6d8', mark: '#f3d183' },
];

export const waxOf = (id: string): Wax => waxes.find((w) => w.id === id) ?? waxes[0];

export const NOTE_MAX = 1200;
export const PRICE_CENTS = 2800;
export const POST_WITHIN_DAYS = 7;
export const money = (cents: number): string => `$${cents % 100 ? (cents / 100).toFixed(2) : cents / 100}`;

export interface Address {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  zip: string;
}

export interface LetterOrder {
  wax: WaxId;
  initials: string;
  kind: 'note' | 'link';
  note: string;
  link: string;
  to: Address;
}

export type Field = 'wax' | 'initials' | 'kind' | 'note' | 'link' | keyof Address;
export type Problems = Partial<Record<Field, string>>;

export const emptyOrder = (): LetterOrder => ({
  wax: 'red',
  initials: '',
  kind: 'note',
  note: '',
  link: '',
  to: { name: '', line1: '', line2: '', city: '', state: '', zip: '' },
});

/** The first two letters or digits, in capitals. */
export function tidyInitials(text: string): string {
  return [...text.toUpperCase()].filter((c) => /[\p{L}\p{N}]/u.test(c)).slice(0, 2).join('');
}

/** A full https address, or an empty string if it is not one we can put on a chip. */
export function tidyLink(text: string): string {
  const raw = text.trim();
  if (!raw || /\s/.test(raw)) return '';
  const full = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(full.replace(/^http:/i, 'https:'));
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    if (!/^[^.]+(\.[^.]+)+$/.test(url.hostname) || /^[\d.]+$/.test(url.hostname)) return '';
    return url.href.length <= 500 ? url.href : '';
  } catch {
    return '';
  }
}

export const states: ReadonlyArray<readonly [string, string]> = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'],
  ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'],
  ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'],
  ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'],
  ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['PR', 'Puerto Rico'],
  ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
  ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
];

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Text with line breaks kept and invisible control characters dropped. */
const plainText = (v: unknown): string =>
  [...str(v).replace(/\r\n?/g, '\n')].filter((c) => c === '\n' || c >= ' ').join('').trim();
const oneLine = (v: unknown, max: number): string => plainText(v).replace(/\s+/g, ' ').slice(0, max);

/** Cleans up whatever arrived and says, field by field, what is still missing. */
export function checkOrder(raw: unknown): { order: LetterOrder; problems: Problems } {
  const r = (raw ?? {}) as Record<string, unknown>;
  const a = (r.to ?? {}) as Record<string, unknown>;
  const problems: Problems = {};
  const wax = waxes.find((w) => w.id === r.wax);
  if (!wax) problems.wax = 'Choose a wax.';
  const initials = tidyInitials(str(r.initials));
  if (!initials) problems.initials = 'Add one or two initials for the seal.';
  const kind = r.kind === 'link' ? 'link' : 'note';
  const note = kind === 'note' ? plainText(r.note) : '';
  const link = kind === 'link' ? tidyLink(str(r.link)) : '';
  if (kind === 'note' && !note) problems.note = 'Write a few words first.';
  if (note.length > NOTE_MAX) problems.note = `That is ${note.length - NOTE_MAX} characters too long.`;
  if (kind === 'link' && !link) problems.link = 'Add the full web address, like ourwedding.com.';
  const to: Address = {
    name: oneLine(a.name, 60),
    line1: oneLine(a.line1, 80),
    line2: oneLine(a.line2, 80),
    city: oneLine(a.city, 60),
    state: oneLine(a.state, 2).toUpperCase(),
    zip: oneLine(a.zip, 10),
  };
  if (!to.name) problems.name = 'Add the name for the envelope.';
  if (!to.line1) problems.line1 = 'Add the street and number.';
  if (!to.city) problems.city = 'Add the city.';
  if (!states.some(([code]) => code === to.state)) problems.state = 'Choose the state.';
  if (!/^\d{5}(-\d{4})?$/.test(to.zip)) problems.zip = 'Use a 5 digit ZIP code.';
  return { order: { wax: wax?.id ?? 'red', initials, kind, note, link, to }, problems };
}

export type Status = 'awaiting' | 'paid' | 'making' | 'posted' | 'refunded';

/** What the sender sees on their private progress page. */
export interface Progress {
  status: Status;
  wax: WaxId;
  initials: string;
  kind: 'note' | 'link';
  toName: string;
  password: string;
  paidAt: number | null;
  postedAt: number | null;
  practice: boolean;
}

/** Everything the owner needs to make and post one letter. */
export interface OwnerOrder {
  id: string;
  code: string;
  status: Status;
  wax: WaxId;
  initials: string;
  kind: 'note' | 'link';
  note: string;
  link: string;
  password: string;
  to: Address;
  buyerName: string;
  buyerEmail: string;
  priceCents: number;
  paidAt: number | null;
  postedAt: number | null;
  /** The words have been removed at the sender's request. */
  erased: boolean;
}
