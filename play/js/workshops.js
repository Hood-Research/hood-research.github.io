// Service-wing rooms use the same 16 px tiles as the original laboratory.
// A circuit joins named pins. A contact conducts only while its two shoes meet.
// Floor ranges are inclusive. Stencils fail immediately if a row extends past the room.
function plan(width, height, draw) {
  const grid = Array.from({length: height}, (_, y) => Array.from({length: width}, (_, x) =>
    x === 0 || x === width - 1 || y === 0 || y === height - 1 ? '#' : '.'));
  const row = (x, y, symbols) => {
    if (y < 0 || y >= height || x < 0 || x + symbols.length > width) throw Error('Room stencil outside paper');
    for (let i = 0; i < symbols.length; i++) {
      const old = grid[y][x + i];
      if (old !== '#' && old !== '.' && old !== symbols[i]) throw Error('Overlapping fixtures at ' + [x+i,y]);
      grid[y][x + i] = symbols[i];
    }
  };
  const floor = (left, right, top) => {
    for (let y = top; y < height; y++) row(left, y, '#'.repeat(right - left + 1));
  };
  const pit = (left, right) => row(left, height - 1, '^'.repeat(right - left + 1));
  const exit = top => { for (let y = top - 2; y <= top; y++) row(width - 1, y, '%'); };
  draw(row, floor, pit, exit);
  return grid.map(line => line.join(''));
}

export const WORKSHOPS = [
  {
    id: 'carbon', name: 'Blotting Paper', theme: 'press', music: 'press', ink: 2, wet: 90, enter: 'r_carbon',
    annexDoor: 'stacks',
    map: plan(43, 14, (put, floor, pit, exit) => {
      floor(0, 17, 11); floor(23, 27, 10); floor(35, 42, 9);
      pit(18, 22); pit(28, 34);
      put(2, 10, '@'); put(6, 10, 'A'); put(13, 9, 'B'); // safe dry run over concrete
      put(16, 10, 'C'); put(23, 9, 'E'); put(25, 9, 'k'); put(27, 9, 'F'); put(35, 8, 'G');
      put(24, 8, '=='); put(21, 7, '==='); put(17, 5, '===='); put(18, 4, 'h');
      exit(8);
    })
  },
  {
    id: 'expiry', name: 'Due at the Bell', theme: 'press', music: 'press', ink: 1, wet: 75, enter: 'r_expiry',
    map: plan(53, 14, (put, floor, pit, exit) => {
      floor(0, 7, 11); floor(23, 27, 9); floor(44, 52, 8);
      pit(8, 22); pit(28, 43);
      put(3, 10, '@'); put(7, 10, 'A'); put(15, 10, 'B'); put(17, 9, 'C'); put(23, 8, 'E');
      put(25, 8, 'k'); put(27, 8, 'F'); put(35, 7, 'G'); put(37, 7, 'H'); put(44, 7, 'I');
      put(36, 4, '$'); exit(7);
    })
  },
  {
    id: 'viva', name: 'Oral Exam', theme: 'press', music: 'action', ink: 2, enter: 'r_viva',
    map: plan(43, 14, (put, floor, pit, exit) => {
      floor(0, 20, 11); floor(29, 42, 11); pit(21, 28);
      put(3, 10, '@'); put(6, 7, 'A...a...B'); put(16, 10, 'k'); put(20, 10, 'C'); put(29, 10, 'E');
      put(25, 7, 'F...a...G'); put(38, 10, '|'); exit(10);
    })
  },
  {
    id: 'prism', name: 'Duplicate Copy', theme: 'glass', music: 'glass', ink: 1, enter: 'r_prism',
    map: plan(39, 14, (put, floor, pit, exit) => {
      floor(0, 38, 11); put(0, 5, 'L'); put(9, 5, '*'); put(9, 0, 'R'); put(20, 0, 'R');
      put(18, 7, 'A'); put(22, 3, 'B'); put(24, 8, 'C');
      put(2, 10, '@'); put(25, 10, 'k'); put(24, 9, '==='); put(28, 7, '==='); put(29, 6, '$');
      put(35, 10, '|'); exit(10);
    })
  },
  {
    id: 'parallax', name: 'Window Seat', theme: 'glass', music: 'glass', ink: 2, enter: 'r_parallax',
    pts: { A: { to: [22, 7], period: 220 }, B: { to: [26, 3], period: 220 } },
    map: plan(48, 14, (put, floor, pit, exit) => {
      floor(0, 28, 11); floor(35, 47, 10); pit(29, 34);
      put(0, 5, 'L'); put(7, 5, '*'); put(6, 2, 'C'); put(9, 5, 'E'); put(0, 3, 'R');
      put(15, 7, 'A'); put(19, 3, 'B'); put(18, 0, 'R'); put(23, 0, 'R');
      put(2, 10, '@'); put(26, 10, 'k'); put(28, 10, 'F'); put(35, 9, 'G'); put(44, 9, '|'); exit(9);
    })
  },
  {
    id: 'supply', name: 'Continuity', theme: 'relay', music: 'relay', ink: 2, enter: 'r_supply',
    circuit: { sources: ['A', 'C'], sinks: ['B', 'F'] }, locks: { 16: 'B' },
    map: plan(43, 14, (put, floor, pit, exit) => {
      floor(0, 42, 11); put(2, 10, '@'); put(5, 8, 'A'); put(12, 8, 'B');
      for (let y = 1; y <= 10; y++) put(16, y, '|');
      put(18, 10, 'k'); put(20, 9, 'C'); put(28, 6, 'E'); put(36, 8, 'F');
      put(25, 9, '==='); put(29, 7, '==='); put(32, 5, '==='); put(33, 4, '$');
      put(39, 10, '|'); exit(10);
    })
  },
  {
    id: 'switchyard', name: 'The Slip Ring', theme: 'relay', music: 'relay', ink: 2, enter: 'r_switchyard',
    circuit: { sources: ['A', 'F'], sinks: ['C', 'J'], seams: [13, 33], contacts: [['B','C'], ['G','H']] }, locks: { 19: 'C' },
    pts: { B: { to: [15, 7], period: 180 }, G: { to: [35, 7], period: 220 } },
    map: plan(51, 14, (put, floor, pit, exit) => {
      floor(0, 24, 11); floor(30, 50, 11); pit(25, 29);
      put(2, 10, '@'); put(6, 7, 'A'); put(11, 7, 'B'); put(15, 7, 'C');
      for (let y = 1; y <= 10; y++) put(19, y, '|');
      put(21, 10, 'k'); put(24, 10, 'E'); put(30, 10, 'I');
      put(24, 7, 'F'); put(31, 7, 'G'); put(35, 7, 'H'); put(43, 6, 'J');
      put(47, 10, '|'); exit(10);
    })
  },
  {
    id: 'appeal', name: 'Right of Appeal', theme: 'press', music: 'action', ink: 2, wet: 92, enter: 'r_appeal',
    annexDoor: 'honours',
    map: plan(52, 14, (put, floor, pit, exit) => {
      floor(0, 12, 11); floor(21, 28, 10); floor(37, 51, 9); pit(13, 20); pit(29, 36);
      put(2, 10, '@'); put(5, 8, 'A...a...B'); put(12, 10, 'C'); put(21, 9, 'E');
      put(24, 9, 'k'); put(28, 9, 'F'); put(37, 8, 'G'); put(32, 6, 'H...a...I');
      put(24, 8, '=='); put(22, 7, '==='); put(25, 5, '==='); put(26, 4, 'h'); put(48, 8, '|'); exit(8);
    })
  },
  {
    id: 'practical', name: 'Lab Practical', theme: 'relay', music: 'relay', ink: 2, wet: 84, enter: 'r_practical',
    circuit: { sources: ['A'], sinks: ['C'] }, locks: { 23: 'C' },
    map: plan(59, 14, (put, floor, pit, exit) => {
      floor(0, 29, 11); floor(36, 39, 10); floor(46, 58, 10); pit(30, 35); pit(40, 45);
      put(2, 10, '@'); put(4, 9, 'A'); put(12, 6, 'B'); put(20, 8, 'C');
      for (let y = 1; y <= 10; y++) put(23, y, '|');
      put(26, 10, 'k'); put(29, 10, 'E'); put(36, 9, 'F'); put(39, 9, 'G'); put(46, 9, 'H'); put(48, 9, 'k');
      put(58, 4, 'L'); put(50, 4, '*'); put(50, 0, 'R'); put(44, 0, 'R'); put(42, 2, 'I'); put(46, 6, 'J');
      put(55, 9, '|'); exit(9);
    })
  },
  {
    id: 'imprint', name: 'Please Initial Here', theme: 'press', music: 'glass', ink: 1, enter: 'r_imprint',
    plates: [
      { key: 'margin', start: 'A', edges: ['AB','BC','CA'] },
      { key: 'house', start: 'E', edges: ['EF','FG','GH','HE','HI','IG','EG'] }
    ], locks: { 15: 'margin' },
    map: plan(37, 14, (put, floor, pit, exit) => {
      floor(0,36,11); put(2,10,'@'); put(5,8,'A'); put(9,4,'B'); put(12,8,'C');
      for (let y=1;y<=10;y++) put(15,y,'|');
      put(17,10,'k'); put(22,8,'E'); put(28,8,'F'); put(28,5,'G'); put(22,5,'H'); put(25,2,'I');
      put(33,10,'|'); exit(10);
    })
  },
  {
    id: 'bridges', name: 'The Last Bridge', theme: 'glass', music: 'glass', ink: 2, enter: 'r_bridges',
    plates: [{ key: 'banks', start: 'A', edges: ['AB','BC','CE','EA','AF','FG','GH','HI','IF'] }],
    locks: { 24: 'banks' },
    map: plan(47, 14, (put, floor, pit, exit) => {
      floor(0,29,12); floor(37,46,12); pit(30,36);
      put(2,11,'@'); put(9,7,'A'); put(6,4,'B'); put(3,7,'C'); put(6,10,'E');
      put(15,7,'F'); put(18,4,'G'); put(21,7,'H'); put(18,10,'I');
      for (let y=1;y<=11;y++) put(24,y,'|');
      put(26,11,'k'); put(29,11,'J'); put(37,11,'K'); put(46,5,'L'); put(38,5,'*');
      put(38,0,'R'); put(32,0,'R'); put(30,3,'M'); put(34,7,'N');
      put(41,10,'==='); put(43,8,'==='); put(44,7,'$'); put(44,11,'|'); exit(8); exit(11);
    })
  },
  {
    id: 'bluebook', name: 'The Written Portion', theme: 'relay', music: 'press', ink: 2, wet: 80, enter: 'r_bluebook',
    circuit: { sources: ['A'], sinks: ['C'] }, locks: { 22: 'C', 42: 'knot' },
    plates: [{ key: 'knot', start: 'F', edges: ['EF','FG','GE','EH','HI','IJ','JH','EJ','JF'] }],
    map: plan(60,14,(put,floor,pit,exit) => {
      floor(0,44,11); floor(52,59,9); pit(45,51); put(2,10,'@');
      put(4,9,'A'); put(12,6,'B'); put(19,9,'C');
      for (let y=1;y<=10;y++) { put(22,y,'|'); put(42,y,'|'); }
      put(24,10,'k'); put(29,7,'E'); put(33,3,'F'); put(26,4,'G');
      put(33,9,'H'); put(38,8,'I'); put(35,6,'J');
      put(44,10,'K'); put(52,8,'M'); put(54,7,'==='); put(55,6,'$'); exit(8);
    })
  },
  {
    id: 'freight', name: 'Signed Delivery', theme: 'relay', music: 'relay', ink: 1, enter: 'r_freight',
    circuit: { sources: ['A','C'], sinks: [] },
    freight: [{ key: 'parcel', stops: [[9,12],[20,8],[31,6]], motors: ['B','E'], flags: [null,[20,8],[33,6]] }],
    map: plan(44,16,(put,floor,pit,exit) => {
      floor(0,17,13); put(18,9,'====='); floor(32,43,7); pit(23,31);
      put(2,12,'@'); put(5,10,'A'); put(12,9,'B');
      put(20,8,'k'); put(20,6,'C'); put(27,6,'E'); put(33,6,'k'); put(40,6,'|'); exit(6);
    })
  },
  {
    id: 'dispatch', name: 'Return to Sender', theme: 'relay', music: 'action', ink: 2, enter: 'r_dispatch',
    circuit: { sources: ['A','C','H','J'], sinks: [] },
    freight: [
      { key:'outgoing', stops:[[9,13],[18,9],[28,8]], motors:['B','E'], flags:[null,[18,9],[28,8]] },
      { key:'incoming', stops:[[34,9],[44,7],[55,5]], motors:['I','M'], flags:[null,[44,7],[57,5]] }
    ],
    map: plan(66,17,(put,floor,pit,exit) => {
      floor(0,10,14); put(17,10,'==='); put(27,9,'======'); put(43,8,'===='); floor(56,65,6);
      pit(11,16); pit(20,26); pit(33,42); pit(47,55);
      put(2,13,'@'); put(3,11,'A'); put(10,11,'B'); put(18,6,'C'); put(26,7,'E');
      put(18,9,'k'); put(28,8,'k'); put(27,5,'F...a...G');
      put(33,5,'H'); put(40,4,'I'); put(42,5,'J'); put(48,3,'K'); put(55,3,'M');
      put(44,7,'k'); put(57,5,'k'); put(60,4,'==='); put(61,3,'$'); put(63,5,'|');
      put(65,2,'%'); exit(5);
    })
  },
  {
    id: 'stacks', name: 'Closed Stacks', num: 'A.1', annex: 'carbon', theme: 'press', music: 'glass', ink: 1, wet: 92, enter: 'r_stacks',
    map: plan(39, 14, (put, floor, pit, exit) => {
      floor(0, 8, 11); floor(16, 19, 9); floor(27, 30, 7); floor(35, 38, 5);
      pit(9, 15); pit(20, 26); pit(31, 34);
      put(2, 10, '@'); put(8, 10, 'A'); put(16, 8, 'B'); put(18, 8, 'k'); put(19, 8, 'C'); put(27, 6, 'E');
      put(30, 6, 'F'); put(35, 4, 'G'); put(36, 4, '$'); exit(4);
    })
  },
  {
    id: 'honours', name: 'The Honours Section', num: 'A.2', annex: 'appeal', theme: 'relay', music: 'chase', ink: 2, wet: 65, enter: 'r_honours',
    circuit: { sources: ['A'], sinks: ['E'], seams: [12], contacts: [['B','C']] }, locks: { 24: 'E' },
    pts: { B: { to: [13, 6], period: 170 } },
    map: plan(55, 14, (put, floor, pit, exit) => {
      floor(0, 27, 11); floor(44, 54, 9); pit(28, 43);
      put(2, 10, '@'); put(5, 8, 'A'); put(10, 6, 'B'); put(13, 6, 'C'); put(21, 8, 'E');
      for (let y = 1; y <= 10; y++) put(24, y, '|');
      put(26, 10, 'k'); put(27, 10, 'F'); put(35, 9, 'G'); put(37, 9, 'H'); put(44, 8, 'I');
      put(31, 6, 'J...a...K'); put(47, 7, 'M...a.N');
      put(48, 8, '==='); put(51, 6, '==='); put(52, 5, '$'); exit(5); exit(8);
    })
  }
];
