import type { Region } from './regions';

// Each planet contributes one voice and one stroke of the same drawing, in a 320 × 144 field.
// The last value points to an existing local sight. A letter never claims or tracks it.
export type Voice = [level: number, letter: string, stars: [number, number][], sight: Region];
export const constellations: [string, Voice, Voice][] = [
  [
    'The paper bird',
    [
      1,
      'I folded your last map into a bird. I hope you still know the way home.',
      [
        [154, 81],
        [116, 45],
        [57, 27],
        [93, 71],
        [131, 88],
        [101, 118],
      ],
      2,
    ],
    [
      14,
      'Keep folding them. I can see the wings from here.',
      [
        [101, 118],
        [166, 96],
        [203, 65],
        [239, 63],
        [209, 52],
        [185, 63],
        [246, 20],
        [154, 81],
      ],
      0,
    ],
  ],
  [
    'Two voices',
    [
      2,
      'The little one keeps singing to the ice. She waits a whole minute between calls.',
      [
        [41, 58],
        [68, 80],
        [105, 52],
        [144, 45],
        [165, 54],
        [176, 71],
        [144, 85],
        [112, 82],
      ],
      2,
    ],
    [
      13,
      'We heard her through the reef tonight. Tell her the pause is just the distance.',
      [
        [190, 79],
        [204, 94],
        [234, 74],
        [257, 73],
        [277, 88],
        [251, 99],
      ],
      2,
    ],
  ],
  [
    'The sun sail',
    [
      3,
      'We hammered the last gold thin enough to let the morning through.',
      [
        [60, 88],
        [139, 76],
        [155, 23],
        [175, 83],
        [139, 76],
      ],
      2,
    ],
    [
      9,
      'Your foil caught the sun. We sailed the whole way without waking the children.',
      [
        [155, 23],
        [227, 84],
        [175, 83],
        [258, 92],
        [211, 113],
        [103, 116],
        [60, 88],
      ],
      0,
    ],
  ],
  [
    'The borrowed minute',
    [
      4,
      'I stopped the station clock when you waved. Just for a minute.',
      [
        [82, 29],
        [149, 36],
        [218, 26],
        [163, 70],
        [82, 29],
      ],
      0,
    ],
    [
      12,
      'That minute reached us six days late. I was still on the platform. I waved back.',
      [
        [163, 70],
        [229, 109],
        [151, 119],
        [97, 103],
        [163, 70],
      ],
      0,
    ],
  ],
  [
    'The first leaf',
    [
      5,
      'The roots are through the floor of the nursery. Shall I cut them back?',
      [
        [162, 111],
        [147, 70],
        [108, 48],
        [58, 52],
        [95, 78],
        [147, 70],
      ],
      1,
    ],
    [
      11,
      'Lift the boards. We found a forest under ours.',
      [
        [147, 70],
        [175, 43],
        [243, 24],
        [217, 68],
        [184, 83],
        [147, 70],
      ],
      1,
    ],
  ],
  [
    'The kitchen window',
    [
      6,
      'I left a lamp in the kitchen. The sand has taken the road again.',
      [
        [88, 69],
        [150, 22],
        [217, 63],
        [246, 61],
        [204, 41],
        [200, 25],
      ],
      1,
    ],
    [
      8,
      'We found you. All twelve of us. Put the big kettle on.',
      [
        [88, 69],
        [107, 112],
        [165, 104],
        [159, 73],
        [184, 76],
        [189, 103],
        [223, 99],
        [217, 63],
      ],
      1,
    ],
  ],
  [
    'The last string',
    [
      7,
      'When the engines went quiet I could hear a single string humming in the hold.',
      [
        [65, 28],
        [98, 47],
        [151, 39],
        [208, 53],
        [242, 33],
      ],
      2,
    ],
    [
      10,
      'We strung the old bridge like a harp. You heard the tide turn.',
      [
        [98, 47],
        [113, 92],
        [161, 115],
        [195, 96],
        [208, 53],
        [161, 115],
        [151, 39],
      ],
      2,
    ],
  ],
];
