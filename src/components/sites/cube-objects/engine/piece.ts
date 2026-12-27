import type { ObjectRecord } from "../objects";
import type { Vec3 } from "./util";

/** Side of a floor square, metres. */
export const SQUARE = 0.1;

/** One piece with the box of whole squares it stands in. */
export interface Piece {
  record: ObjectRecord;
  at: number;
  /** Width, depth and height, metres. */
  size: Vec3;
  /** Its footprint in whole squares. */
  nx: number;
  ny: number;
  /** Half that footprint, and the height, metres. */
  X: number;
  Y: number;
  Z: number;
}

export function makePiece(record: ObjectRecord, at: number): Piece {
  const squares = (k: number) => Math.ceil((record.hi[k] - (k < 2 ? record.lo[k] : 0)) / SQUARE - 0.03);
  const [nx, ny, nz] = [0, 1, 2].map(squares);
  return {
    record,
    at,
    size: record.dim.split(" × ").map((v) => Number(v) / 1000) as Vec3,
    nx,
    ny,
    X: (nx * SQUARE) / 2,
    Y: (ny * SQUARE) / 2,
    Z: nz * SQUARE,
  };
}
