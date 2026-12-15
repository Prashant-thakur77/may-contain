// Line drawings for the motif kit, on a 200 x 200 grid.
// fill: the shape the tint screen is clipped to. line: the ink plate. solid: ink areas.
// accent / text: a third plate, cyan ink unless the page asks for another; red stays for holds only. deep: an extra ink screen inside the fill (0..1 coords).

export interface MotifDef {
  fill: string;
  line: string;
  solid?: string;
  accent?: string;
  text?: { x: number; y: number; size: number; s: string };
  deep?: (x: number, y: number) => boolean;
}

const circle = (cx: number, cy: number, r: number, ry = r) =>
  `M${cx + r} ${cy}a${r} ${ry} 0 1 0 ${-2 * r} 0a${r} ${ry} 0 1 0 ${2 * r} 0`;
const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

// matrix: a 4 x 4 grid with a header row and the cells that hold an allergen
const cell = (c: number, r: number) => rect(28 + c * 36, 28 + r * 36, 36, 36);

// a crimped seal across a bag, from x0 to x1 at height y
const crimp = (x0: number, x1: number, y: number, d: number) => {
  let p = `M${x0} ${y}`;
  for (let x = x0, up = true; x < x1; up = !up) { x = Math.min(x1, x + 6); p += `L${x} ${up ? y + d : y}`; }
  return p;
};

export const MOTIFS: Record<string, MotifDef> = {
  // the label tag: a label checked against the recipe
  tag: {
    fill: 'M62 66L100 28L138 66V176H62Z',
    line: `M62 66L100 28L138 66V176H62Z${circle(100, 60, 8)}M100 52C92 24 64 8 36 20M78 96H122M78 112H122M78 128H108`,
    accent: 'M80 152L94 164L124 136',
  },
  // a reading glass over an ingredient list, one word marked
  loupe: {
    fill: circle(84, 84, 52),
    line: `${circle(84, 84, 52)}M52 66H116M44 86H124M52 106H110`,
    solid: 'M115 129L129 115L179 165L165 179Z',
    accent: 'M64 78H102V94H64Z',
  },
  // two statements, the newer one on top with an added line
  sheets: {
    fill: `${rect(24, 34, 80, 120)}${rect(96, 50, 80, 120)}`,
    line: `M96 34H24V154H96M36 58H84M36 74H84M36 90H74M36 106H84M36 122H70${rect(96, 50, 80, 120)}M108 74H164M108 90H164M108 122H150M108 138H164`,
    accent: 'M108 106H164M150 152H170M160 142V162',
  },
  // a letter to the supplier
  envelope: {
    fill: rect(22, 52, 156, 100),
    line: `${rect(22, 52, 156, 100)}M22 52L100 112L178 52M22 152L80 100M178 152L120 100`,
    accent: `${circle(150, 40, 18)}`,
    text: { x: 150, y: 48, size: 24, s: '?' },
  },
  // the allergen matrix
  matrix: {
    fill: `${rect(28, 28, 144, 36)}${cell(1, 1)}${cell(3, 2)}${cell(2, 3)}${cell(0, 2)}`,
    line: `${rect(28, 28, 144, 144)}M64 28V172M100 28V172M136 28V172M28 64H172M28 100H172M28 136H172`,
    solid: rect(28, 28, 144, 6),
    accent: circle(154, 118, 9),
  },
  // markets
  globe: {
    fill: circle(100, 100, 68),
    line: `${circle(100, 100, 68)}${circle(100, 100, 28, 68)}M100 32V168M41 66H159M32 100H168M41 134H159`,
    accent: `${circle(70, 80, 6)}`,
  },
  // a balance: a trace amount against the reference dose
  scale: {
    fill: 'M14 118A24 22 0 0 0 62 118ZM138 102A24 22 0 0 0 186 102ZM62 166H138V176H62Z',
    line: 'M100 52V166M62 170H138M38 66L162 50M38 66L16 118M38 66L60 118M162 50L140 102M162 50L184 102M14 118H62M138 102H186',
    solid: `${circle(100, 58, 7)}`,
    accent: rect(30, 104, 16, 14),
  },
  // the rule table, open
  book: {
    fill: 'M100 58C80 46 52 44 26 52V158C52 150 80 152 100 164ZM100 58C120 46 148 44 174 52V158C148 150 120 152 100 164Z',
    line: 'M100 58C80 46 52 44 26 52V158C52 150 80 152 100 164ZM100 58C120 46 148 44 174 52V158C148 150 120 152 100 164ZM40 78C58 72 74 72 88 78M40 96C58 90 74 90 88 96M40 114C58 108 74 108 88 114M112 78C126 72 142 72 160 78M112 96C126 90 142 90 160 96M112 114C126 108 142 108 160 114',
    accent: 'M138 154V188L146 180L154 188V152Z',
  },
  // a packet in the camera guide
  packet: {
    fill: 'M50 40H150L158 172H42Z',
    line: `M50 40H150L158 172H42Z${crimp(50, 150, 40, -10)}${crimp(42, 158, 172, 10)}${rect(68, 76, 64, 56)}M76 92H124M76 106H124M76 120H110`,
    solid: rect(68, 144, 64, 8),
    accent: 'M56 80V66H70M130 66H144V80M144 146V160H130M70 160H56V146',
  },
  // the hold stamp and its print
  stamp: {
    fill: `${circle(100, 40, 26, 18)}${rect(48, 88, 104, 36)}`,
    line: `${circle(100, 40, 26, 18)}M88 56V88M112 56V88${rect(48, 88, 104, 36)}`,
    solid: rect(56, 124, 88, 10),
    accent: rect(34, 152, 132, 42),
    text: { x: 100, y: 184, size: 30, s: 'HELD' },
  },
};
