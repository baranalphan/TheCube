import type { Vec2, Vec3 } from "./util";

/** Where everything stands on the first page. Pieces and frames count 10 cm squares: x runs up to the right, y up to the left. */
export interface Plan {
  /** Corner of each piece. */
  pieces: Record<string, Vec2>;
  /** Lines of the name and of the sentence: letter size and start, metres. */
  title: Vec3[];
  sentence: Vec3[];
  /** Area of the name, then of the sentence [x0, x1, y0, y1], metres. */
  end: number[];
  /** Empty frames for pieces still to come: corner, width, depth, height. */
  frames: number[][];
}

export const PLANS: Record<"wide" | "tall", Plan> = {
  wide: {
    pieces: {
      "wardrobe-fixed": [-29, 36],
      wardrobe: [-11, 45],
      workstation: [41, 4],
      "armchair-1": [12, 28],
      "armchair-2": [17, 7],
      "ping-pong-table": [-1, -50],
      "mini-console": [34, -26],
      "dining-table": [-58, -1],
      "nightstand-1": [-45, -13],
      "coffee-table": [-58, -39],
      "nightstand-2": [-32, -37],
    },
    title: [
      [1.06, -2.688, 1.3585],
      [1.06, -2.688, 0.2455],
    ],
    sentence: [
      [0.165, -2.5042, -0.4613],
      [0.165, -2.7442, -0.4613],
    ],
    end: [-2.688, 1.181, -0.0301, 2.1747, -3.0342, -2.364, -0.4113, -1.8273],
    frames: [
      [-21, 71, 8, 14, 10],
      [-57, 44, 18, 7, 8],
      [-79, 13, 8, 8, 18],
      [-102, -19, 18, 11, 5],
      [-90, -48, 8, 8, 13],
      [-61, -74, 16, 7, 9],
      [-36, -84, 24, 6, 5],
      [3, -91, 11, 9, 14],
      [29, -57, 7, 7, 9],
      [61, -44, 9, 18, 7],
      [87, -8, 7, 7, 22],
      [77, 24, 20, 9, 6],
      [60, 37, 7, 12, 9],
      [43, 62, 13, 12, 6],
      [23, 97, 22, 7, 5],
    ],
  },
  tall: {
    pieces: {
      "wardrobe-fixed": [36, 49],
      wardrobe: [56, 57],
      workstation: [15, 35],
      "dining-table": [29, 15],
      "ping-pong-table": [-41, -47],
      "armchair-1": [-66, -48],
      "coffee-table": [-61, -61],
      "armchair-2": [-48, -65],
      "nightstand-1": [-83, -63],
      "mini-console": [-79, -75],
      "nightstand-2": [-63, -83],
    },
    title: [
      [0.62, -0.6564, 0.9953],
      [0.62, -0.6564, 0.3443],
    ],
    sentence: [
      [0.115, -0.6564, 0.0715],
      [0.115, -0.8264, 0.0715],
    ],
    end: [-0.6564, 1.6066, 0.1831, 1.4727, -1.0464, -0.5587, 0.1215, -0.8745],
    frames: [
      [81, 104, 6, 5, 9],
      [102, 93, 12, 5, 6],
      [-115, -94, 12, 5, 6],
      [-91, -112, 6, 5, 9],
      [-6, 32, 6, 5, 12],
      [21, -19, 6, 5, 6],
      [-24, -64, 6, 5, 9],
      [-62, -18, 10, 5, 6],
    ],
  },
};
