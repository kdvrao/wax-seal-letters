import h1 from './art/h1.webp';
import h2 from './art/h2.webp';
import h3 from './art/h3.webp';
import h4 from './art/h4.webp';
import h5 from './art/h5.webp';
import sky from './art/sky.webp';
import type { Art } from './scene/world';

/**
 * The street, left to right. Each house is its own picture: swap one file and trace its windows, and nothing
 * else has to be repainted. The rooms behind the windows are painted in scene/rooms.ts, in this order.
 */
export const art: Art = {
  houses: [
    {
      id: 'thanks',
      src: h1,
      height: 3.75,
      size: [297, 574],
      gap: 0,
      z: 0,
      story: [51, 260, 133, 374],
      door: [204, 422, 260, 556],
      chimney: [288, 12],
      windows: [[79, 131, 123, 180], [201, 131, 245, 180], [194, 268, 246, 370], [65, 418, 121, 518]],
    },
    {
      id: 'sorry',
      src: h2,
      height: 3.75,
      size: [354, 574],
      gap: 0,
      z: 0,
      story: [25, 262, 107, 376],
      door: [149, 425, 202, 558],
      chimney: [344, 20],
      windows: [[160, 133, 202, 185], [267, 133, 308, 185], [151, 276, 202, 372], [265, 276, 316, 372], [40, 421, 94, 517], [263, 421, 318, 517]],
    },
    {
      id: 'birthday',
      src: h3,
      height: 3.75,
      size: [243, 574],
      gap: 0,
      z: 0,
      story: [32, 262, 114, 376],
      door: [167, 430, 219, 560],
      chimney: [230, 20],
      windows: [[159, 276, 210, 373], [46, 423, 103, 520]],
    },
    {
      id: 'love',
      src: h4,
      height: 3.75,
      size: [216, 574],
      gap: 0,
      z: 0,
      story: [15, 262, 97, 376],
      door: [145, 428, 197, 559],
      chimney: [206, 12],
      windows: [[134, 273, 186, 370], [31, 421, 85, 516]],
    },
    {
      id: 'wedding',
      src: h5,
      height: 3.75,
      size: [266, 574],
      gap: 0,
      z: 0,
      story: [29, 260, 111, 374],
      door: [162, 426, 216, 558],
      chimney: [250, 20],
      windows: [[51, 134, 93, 180], [161, 134, 201, 180], [164, 271, 218, 372], [45, 423, 97, 516]],
    },
  ],
  sky,
};
