export type LookId = 'ink' | 'desk' | 'house' | 'hybrid';
export interface LookInfo { id: LookId; label: string; blurb: string }

export const looks: readonly LookInfo[] = [
  { id: 'ink', label: 'Ink', blurb: 'Pen lines and paper. Everything looks drawn by hand.' },
  { id: 'desk', label: 'Desk', blurb: 'A candlelit writing desk, warm and dark.' },
  { id: 'house', label: 'House', blurb: 'Bright, calm and typographic, with plenty of space.' },
  { id: 'hybrid', label: 'Hybrid', blurb: 'A drawn world with one real wax seal in it.' },
];

export function defaultBase(): string {
  return typeof import.meta.env !== 'undefined' && import.meta.env.BASE_URL
    ? import.meta.env.BASE_URL
    : '/wax-seal-letters/';
}

export function chooserUrl(base: string = defaultBase()): string {
  return `${base}looks/`;
}

export function lookUrl(id: LookId | 'home', base: string = defaultBase()): string {
  return id === 'home' ? base : `${base}looks/${id}/`;
}
