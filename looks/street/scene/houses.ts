/** Every building is its own painting. To change one, swap its picture and trace its windows again. */
export type Box = readonly [left: number, top: number, right: number, bottom: number];

export interface House {
  id: string;
  /** Height in the scene; a storey is a little over one unit. */
  height: number;
  /** The picture's size in pixels. All boxes below are in these pixels. */
  size: readonly [number, number];
  /** The window that opens. */
  story: Box;
  /** Every other pane that lights up in the evening. */
  windows: readonly Box[];
  /** The front door, which opens when a letter arrives. */
  door: Box;
  /** Where the smoke leaves the roof. */
  chimney: readonly [x: number, y: number];
  /** Nudges to line neighbours up. */
  gap: number;
  z: number;
}
