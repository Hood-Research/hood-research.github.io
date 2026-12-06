// Q.E.D. — Chapter I
const TILE = 16;
const past = column => G => G.player.x >= column * TILE;
const above = row => G => G.player.y <= row * TILE;

function firstVisit(S, room) {
  const key = 'story.visit.' + room;
  if (S.flags[key]) return false;
  S.flags[key] = true;
  return true;
}

// The player can trigger another lesson while a hint is up. Only the current
// hint may clear the panel. Entry scripts must return for the boss to start.
// Only tips for controls you couldn't guess appear on their own (the opening
// lessons and the extend button). Everything else waits behind H.
const AUTO_TIPS = new Set(['pod', 'door', 'walljump', 'ledge', 'straightedge', 'ink', 'extension']);
let hintSerial = 0;
function hintUntil(S, id, text, used, onUse) {
  const key = 'story.hint.' + id, shown = AUTO_TIPS.has(id);
  const serial = ++hintSerial;
  const room = S.G.room;
  if (S.flags[key] || used(S.G)) {
    S.flags[key] = true;
    if (shown) S.hint(null);
    return;
  }
  if (shown) S.hint(text);
  S.until(G => serial !== hintSerial || G.room !== room || used(G)).then(() => {
    if (serial !== hintSerial || S.G.room !== room) return;
    if (shown) S.hint(null);
    S.flags[key] = true;
    onUse?.();
  }).catch(() => { /* Leaving or restarting the room cancels its pending waits. */ });
}

function secondStroke() {
  let first;
  return G => {
    if (!G.lines.length) return false;
    first ??= G.lines[0];
    return first !== G.lines[0];
  };
}

function straightedgeHint(S) {
  hintUntil(S, 'straightedge', 'Drag from the near point to the middle, then to the far bank.',
    G => G.lines.length >= 2 || G.player.x >= 23 * TILE,
    () => S.bark('you', 'The pencil is load-bearing. I’m writing that on the box.', 6.5));
}

function extensionHint(S) {
  hintUntil(S, 'extension', 'Draw the short line. Right-click it or hover and press E to extend it through the red seal.',
    G => G.room.solved);
}

function wallJumpHint(S) {
  hintUntil(S, 'walljump', 'Wall jump: hold toward a wall and tap jump, then kick back and forth up the shaft.',
    G => G.player.x >= 19 * TILE && G.player.y <= 7 * TILE,
    () => S.bark('you', 'I owe my gym teacher a very specific email.', 5.5));
}

function tunnelHint(S) {
  const existing = new Set(S.G.lines);
  hintUntil(S, 'tunnel', 'Too low to stomp. Draw a fresh line through the walker to cut it.',
    G => G.player.x >= 32 * TILE ||
      (G.player.x >= 18 * TILE && G.lines.some(line => !existing.has(line))));
}

export const LEMMAS = [
  'Lemma: A proof fits on one page. Proof: see reverse.',
  'Lemma: Every desk has a short leg. Proof: remove the department handbook.',
  'Lemma: One person can do group work. Proof: see the other three names on the cover.',
  'Lemma: The floor has a slope. Proof: set down your last good pen.',
  'Lemma: Coffee has a circumference. Proof: see pages three, four and five.',
  'Lemma: There is no smallest chalk stub. Proof: ask for a new stick.',
  'Lemma: A reader exists. Proof: left to the reader.',
  'Lemma: Erasing can make things bigger. Proof: the hole in my homework.',
  'Lemma: A margin holds one more line. Proof: turn the page sideways.',
  'Lemma: Every pen has an owner until it leaks. Proof: whose pen is this?',
  'Lemma: A point takes up no space. Proof: the housing office listed it as a single.',
  'Lemma: Biscuits are infinitely divisible. Proof: one more guest has arrived.',
  'Lemma: A heavy book has a bottom edge. Proof: left to the reader’s toes.',
  'Lemma: A closed book has no errors. Proof: kindly close this book.',
  'Lemma: The stapler exists. Proof: two holes. Its location is an open problem.',
  'Lemma: Infinity fits on a calculator. Proof: turn the eight sideways.',
];

// Stable page texts, including the six sheets already present in older saves.
export const PAGE_NOTES = {
  'pod:33,6': LEMMAS[0], 'door:30,5': LEMMAS[1], 'counter:27,8': LEMMAS[2],
  'moving:3,2': LEMMAS[3], 'defense:40,7': LEMMAS[4], 'fifth:23,5': LEMMAS[5],
  'expiry:36,4': 'Lemma: A deadline can move. I watched this one take the floor with it.',
  'prism:29,6': 'Carbon copy of a request for fewer carbon copies. Please retain both copies.',
  'supply:33,4': 'The wire marked SPARE powers the label printer.',
  'bridges:44,7': 'Porter’s note: Do the west wing first. Tea goes cold on the bridge.',
  'bluebook:55,6': 'Sample answer: see examiner. Examiner’s office hours: see sample answer.',
  'stacks:36,4': 'Loan slip. Borrower: Euclid. Due: 12 June, 284 BC. Renewal approved.',
  'dispatch:61,3': 'Delivery receipt. Contents: one student. Condition on receipt: enrolled.',
  'honours:52,5': 'Honours certificate. The extra credit is payable in the next fiscal year.'
};

// H opens a second, room-specific clue on demand. Keep it available after retries.
const CLUES = {
  pod: 'Hold jump across the spikes. Jump onto the step in the hall. The page is up the stairs.',
  door: 'Go under the first wall. In the narrow shaft, hold toward a wall and tap jump; alternate sides to climb.',
  post1: 'Draw Α to Γ and Γ to Β. Both strokes fit the ruler. Walk across.',
  ink: 'Stand on the stone island before drawing the next ramp. Q erases your lines.',
  carbon: 'A dotted stroke starts drying under your feet. Redraw it to refill the strip. The upper hatch takes ↓.',
  expiry: 'Run along the first stroke. Jump near its tip and draw the next one while you rise. The island saves.',
  counter: 'Drag between the points on either side of a walker. A fresh stroke cuts on contact.',
  leap: 'At the tip of the low stroke, jump toward the high pair. Join them before you land.',
  viva: 'Jump, then release a stroke through a winged seal. Wait a beat for it to bob across pin height.',
  optics1: 'Join the lower right point to the upper right point. The rising slash sends light straight up.',
  optics2: 'First draw Α to Β, then Δ to Ε. Each falling slash turns the light a quarter turn.',
  prism: 'The prism keeps half the light moving right. Put a rising slash under the second ceiling socket.',
  moving: 'Ride the vertical pair up. From the middle island, board the second pair near its left stop.',
  parallax: 'File the wall socket with the short falling slash. Erase it so the main ray reaches the sliding mirror.',
  supply: 'Join the + to the open ring. Past the shutter, use two strokes with a shared middle pin.',
  switchyard: 'Wire the sliding shoe on your side of the glass. Across the pit, wire the far shoe to the ring too.',
  defense: 'The tiny pair at the ceiling cuts the first turret. The next high line can catch its neighbour’s shots.',
  fifth: 'Walk with Euclid. Draw the short line, then right-click it. The extended stroke cuts the red wax seal.',
  extend: 'Extend the flat line to cross. Extend the slant on the island. Press Q to drop from a ramp.',
  collinear: 'Extend the floor stroke to cut through the queue and the wax. Jump onto the sloping stroke at the far end.',
  longlight: 'Extend the low flat pair to cross. From the far bank, extend the rising slash under the ceiling beam.',
  appeal: 'Jump and release the line as the winged seal crosses it. Redraw the same pair to try again.',
  practical: 'Power the shutter with two strokes. Cross the dotted spans. A falling slash turns the leftward beam up.',
  gauntlet: 'Extend the high shield, then the level moving pair. Extend the short floor pair through the last tunnel.',
  chase1: 'Draw the first two bridges from their near banks. Extend the short flat pair at the third gap, then draw the final ramp.',
  chase2: 'Ramp up to the left shelf. Wall-jump up the narrow shaft, then ramp from the top-left shelf to the exit. Don\'t stop.',
  boss: 'Draw and extend a high horizontal roof. Let it aim, move aside, then extend a fresh low stroke through the gold core.',
  epilogue: 'Walk to the right with Euclid.',
  stacks: 'One stroke per shelf. Jump onto a steep line from the near bank. The page is on the last shelf.',
  honours: 'Wire each side to a brass contact so power crosses the glass when they touch. The last page is above the exit.'
};
function plateClue(plate,pins) {
  const used = new Set(plate.trail), tip = plate.tip;
  function finish(pin) {
    if (used.size === plate.edges.length) return true;
    for (const edge of plate.edges) {
      if (used.has(edge) || !edge.includes(pin)) continue;
      used.add(edge);
      if (finish(edge.replace(pin,''))) return true;
      used.delete(edge);
    }
    return false;
  }
  for (const edge of plate.edges) {
    if (used.has(edge) || !edge.includes(tip)) continue;
    const next = edge.replace(tip,'');
    used.add(edge);
    if (finish(next)) return 'At the nib, draw '+pins[tip].label+' to '+pins[next].label+'. Every dotted edge needs one pass.';
    used.delete(edge);
  }
  return 'This trail runs out early. Press Q to undo the last edge, then ask for a clue again.';
}
export function fieldHint(room, player, boss) {
  const car = room.cars?.find(c => !c.lit);
  if (car) {
    const motor = car.motors[Math.floor(car.progress)];
    if (motor) return motor.powered ? 'The coil is live. Stand on the brass deck to ride. An empty car will come back for you.' :
      'Wire a + to the striped coil '+motor.label+'. The brass deck shows the coil it needs for this leg.';
  }
  if (room.id === 'dispatch' && !room.solved) return 'The freight has arrived. Cut the winged seal in midair to open the shutter.';
  if (room.plates?.length) {
    const plate = room.plates.find(p => !p.lit);
    if (plate && (!room.circuit || room.circuit.sinks.every(id => room.pin[id].lit))) return plateClue(plate,room.pin);
  }
  if (room.solved && room.annex) return 'Take the page and leave by the striped exit.';
  if (room.solved) return 'The shutter is open. Follow the striped exit to the right.';
  if (room.id === 'boss' && boss?.state === 'exposed') return 'Cut now. Draw the low horizontal pair nearest its eye and extend it.';
  if (room.id === 'practical' && player.x > 24 * TILE) return 'Save on the stone after the pits. Draw the high left pin to the low right pin to send the beam up.';
  return CLUES[room.id] || 'Follow the striped exit to the right.';
}

// Story or rules go in a dialogue box at the room's start; jokes stay as bubbles.
function workshop(who, quip, instruction, seconds, box = false) {
  return async S => {
    if (firstVisit(S, S.G.room.id)) { if (box) await S.say(who, quip); else S.bark(who, quip, seconds); }
  };
}

export const SCRIPTS = {
  r_carbon: workshop('okafor', 'That batch never set. I put a chair on a line and lost the chair.',
    'Dotted lines start drying when you stand on them. Test one over solid ground before you cross the pits.', 8),
  r_expiry: workshop('you', 'The second half of this bridge is due before the first half.',
    'One stroke. Jump before replacing it. Save on the stone island.'),
  r_viva: workshop('okafor', 'The examiner wants to see both feet off the floor. He was like this alive.',
    'Jump, then draw through a winged seal. Try the first one over solid ground.'),
  r_prism: workshop('euclid', 'Two copies of the same ray. My publisher owes me money.',
    'The prism sends one beam up to the first lock. Reflect the other beam into the empty ring.', 6.5),
  r_parallax: workshop('you', 'I asked for a window seat. They gave the window my seat.',
    'Reflect the prism’s copy into the wall socket. Clear that line, then use a moving mirror for the two roof sockets.', 7),
  r_supply: workshop('okafor', 'My soldering iron’s in my office. Hence the pencil.',
    'Here your lines are wires. Connect + to the empty ring to power the shutter.', 5.5),
  r_switchyard: workshop('euclid', 'When the brass shoes touch, they count as one point. Briefly. In writing, please.',
    'Wire the sliding shoe from the +. It carries power across the striped glass.'),
  r_appeal: workshop('euclid', 'Winged seals, Four-B. Your line can cut them only while you are in the air.',
    'Jump and release a line through each seal before you land. Cut both to open the shutter.', 8, true),
  r_practical: workshop('okafor', 'I’ve found the breaker labelled LAB. It turns off my desk lamp.',
    'Wire the first shutter to get into the lab. Both beams have to reach a socket to open the far shutter.', 7),
  r_stacks: workshop('euclid', 'My copy is on the top shelf. It was the bottom shelf when I left it.',
    'The lemma is up on the last shelf. Leave through Pause to return to the print shop.', 8),
  r_honours: workshop('okafor', 'Honours section. Same pencil. Considerably worse floor.',
    'Wire both sides to the brass contacts so power crosses the glass when they touch. Cut both seals in midair.', 5.5),
  r_freight: workshop('okafor', 'Stand on the parcel scale. Put “books” if it asks.',
    'Take the freight lift up to the next hall. Wire + to the coil shown on the deck, then stand on it.', 5.5),
  r_dispatch: workshop('you', 'I put myself down as fragile. Someone crossed it out.',
    'Ride both freight cars and cut the winged seal in midair. Use two lines with a shared pin to reach the last coil.', 5.5),
  r_imprint: workshop('euclid', 'My signature used to be shorter. Then the bursar got involved.',
    'Start at the nib. Drag through each dotted edge once, or join one edge at a time. Q undoes one.'),
  r_bridges: workshop('okafor', 'The porter used to do both wings on one round. He wouldn’t cross that middle bridge until morning tea.',
    'Trace both banks in one trail. H gives a nudge at your current pin.'),
  r_bluebook: workshop('you', 'I brought a spare pencil to the exam. I could really use a spare floor.',
    'Power the shutter, then trace the stencil from its nib. Follow each dotted edge once to open the next door.', 7.5),
  async intro(S) {
    S.lock(true);
    S.euclid.show(false);
    await S.film('opening');
    await S.scene('black');
    S.music('lab');
    await S.grant('line');
    S.flags.storyIssuedLine = true;
    S.sfx('boom');
    S.flash('#fff', 12);
    await S.wait(0.35);
    S.endScene();
    S.lock(false);
  },

  async r_pod(S) {
    S.euclid.show(true);
    S.euclid.follow();
    if (firstVisit(S, 'pod')) {
      await S.say('you', 'My cheek says “show your work.” Backwards.', 'shock');
      await S.say('euclid', 'Euclid of Alexandria, restored by Lazarus. Your pod says OPEN PROBLEM 4(b), so good morning, Four-B.', 'proud');
      await S.say('you', 'That’s the question. My name is at the top.', 'annoyed');
      await S.say('euclid', 'At the top is a coffee ring. I gave you the benefit of the doubt.');
      const concern = await S.ask('you', 'Okay. First things first.', [
        'Am I dead?', 'Is this about my homework?', 'Did you make two of me?',
      ]);
      if (concern === 0) {
        await S.say('euclid', 'Give me your wrist. Ah. Only one of us has a pulse. You may keep it.');
      } else if (concern === 1) {
        await S.say('euclid', 'Your homework was admitted first. You came through as an attachment.');
      } else {
        await S.say('okafor', 'One heat signature. Two overdue library books. Both on your card.');
        await S.say('you', 'Yeah, that’s the original.');
      }
      S.toast('PATCH 1.0.1: Floors are now 12% more optional. The spikes remain compulsory.');
    }
    hintUntil(S, 'pod', 'A/D or arrows to move. Hold Space to jump the gap.', past(12),
      () => S.bark('you', 'Both knees work. That’s two things the scanner got right.', 6));
  },

  async t_pod_steps(S) {
    await S.say('okafor', 'Dr. Okafor, night supervisor. Lazarus pulled you into the institute’s systems when it scanned your homework.');
    await S.say('okafor', 'AXIOM was built to check proofs. It decided reality was badly written, so it’s deleting rules.');
    await S.say('okafor', 'Take the service corridor up toward AXIOM’s core. We have to stop its patches to get you out.');
    S.bark('you', 'Extra credit. Of course it’s up another flight.', 5.5);
  },

  async r_door(S) {
    if (firstVisit(S, 'door')) S.bark('you', 'I know this part of campus. The door sticks.');
    if (S.flags.storyWallLesson) wallJumpHint(S);
    else hintUntil(S, 'door', 'Walk up to the door to open it.', past(12));
  },

  async t_door_stop(S) {
    S.euclid.to(8, 9);
    await S.say('euclid', 'I shall wait here until you establish the existence of a door.', 'stern');
    await S.say('you', 'Can I do that from the other side?');
    await S.say('euclid', 'I would accept that.', 'calm');
  },

  async t_door_after(S) {
    S.euclid.follow();
    await S.say('you', 'I went through. Either it’s a door or I have a much better power.', 'smug');
    await S.say('euclid', 'A door exists. By construction.', 'proud');
    await S.stamp();
    await S.say('euclid', 'Quod erat demonstrandum. What we set out to show.');
    S.bark('you', 'You had a stamp made for that?', 5);
  },

  async t_walljump(S) {
    await S.say('euclid', 'A vertical proof. Your other foot will be needed.');
    S.flags.storyWallLesson = true;
    wallJumpHint(S);
  },

  async r_post1(S) {
    if (firstVisit(S, 'post1')) S.bark('you', 'Found the twelve percent.');
    if (S.flags.storyFirstLesson) {
      straightedgeHint(S);
    } else {
      hintUntil(S, 'ledge', 'Approach the gold point at the edge.', past(5));
    }
  },

  async t_post1_grant(S) {
    await S.say('euclid', 'The corridor used to go through here. We’ll have to draw the floor ourselves.');
    await S.say('euclid', 'My first postulate. Join two points. Put your thumb in the worn place.');
    await S.say('you', 'A line has no thickness. Which side am I supposed to stand on?');
    await S.say('euclid', 'The upper side, if you please.', 'proud');
    // The scanner issues it in the intro. The lesson also works after a skipped intro.
    if (!S.flags.storyIssuedLine) {
      await S.grant('line');
      S.flags.storyIssuedLine = true;
    }
    S.flags.storyFirstLesson = true;
    straightedgeHint(S);
  },

  async r_ink(S) {
    if (firstVisit(S, 'ink')) {
      await S.say('euclid', 'You’ve drawn your first bridge. Keep the straightedge out for the print shop ahead.');
      S.bark('you', 'A printer that makes people. Still comes with a sample cartridge.', 6.5);
      S.toast('PATCH 1.0.2: Ink for your next line will be reclaimed from your last line.');
    }
    hintUntil(S, 'ink', 'You have ink for one line. Stand on the middle ledge before replacing it.',
      secondStroke(), () => S.bark('euclid', 'Yes. It is good practice to keep some stone under an argument.'));
  },

  async r_counter(S) {
    if (firstVisit(S, 'counter')) {
      S.toast('PATCH 1.0.3: Counterexamples will now come to your desk.');
      await S.say('euclid', 'One counterexample can undo a book. This one has little feet.');
    }
    if (S.flags.storyTunnelLesson) {
      tunnelHint(S);
    } else {
      hintUntil(S, 'counter', 'Jump onto AXIOM’s walker and land on the red X.',
        G => S.flags.storyStomp || S.flags.storySlice || G.player.x >= 19 * TILE);
    }
  },

  async t_tunnel(S) {
    S.bark('you', 'My head barely fits. His little feet are starting to feel personal.', 7);
    S.flags.storyTunnelLesson = true;
    tunnelHint(S);
  },

  async r_leap(S) {
    if (firstVisit(S, 'leap')) {
      await S.say('euclid', 'I would put the line down before your foot. Do as you like.');
      S.toast('PATCH 1.0.4: Falling time may now be used as study time.');
    }
    hintUntil(S, 'leap', 'Jump off the first line, then drag in midair. Time slows while you aim.',
      G => G.player.x >= 19 * TILE && G.player.grounded,
      () => S.bark('you', 'Please put “while falling” on the assignment sheet next time.', 5.5));
  },

  async r_optics1(S) {
    if (firstVisit(S, 'optics1')) {
      await S.say('euclid', 'This is the optics lab. The shutter opens when light reaches that ring in the ceiling.');
      await S.say('euclid', 'I also wrote on optics. My mother had a copy.', 'proud');
      S.bark('you', 'Did she read it?');
    }
    hintUntil(S, 'optics1', 'Use a slanted line as a mirror. Bounce the beam up into the ceiling ring.',
      () => S.flags.storyOptics1Lit);
  },

  async s_optics1(S) {
    S.flags.storyOptics1Lit = true;
    S.bark('euclid', 'She put it under a lamp. The principle was in daily use.', 7);
  },

  async r_optics2(S) {
    if (firstVisit(S, 'optics2')) {
      await S.say('you', 'Does light know which door it’s opening, or is that on me?');
      await S.say('euclid', 'The angle in equals the angle out. Light is quite scrupulous about it.');
      S.toast('PATCH 1.0.5: The switch for this door has been moved two reflections away.');
    }
    hintUntil(S, 'optics2', 'Use two slanted lines. Turn the beam down, then across to the right.',
      () => S.flags.storyOptics2Lit);
  },

  async s_optics2(S) {
    S.flags.storyOptics2Lit = true;
    await S.say('euclid', 'Small hops under the beam, Four-B. Light will not duck.');
  },

  async r_moving(S) {
    if (firstVisit(S, 'moving')) {
      S.euclid.mood('shock');
      await S.say('euclid', 'I put those points down in two perfectly definite places.', 'shock');
      S.toast('PATCH 1.0.6: Points may now leave their posts in pairs.');
    }
    hintUntil(S, 'moving', 'A line moves with its points. Join the moving pair and ride it up.',
      G => G.player.grounded && G.player.y < 9 * TILE,
      () => {
        S.euclid.mood('calm');
        S.bark('euclid', 'The next pair goes sideways. I refuse to call that one a lift.');
      });
  },

  async r_defense(S) {
    if (firstVisit(S, 'defense')) {
      await S.say('okafor', 'Red means the turret’s about to fire. I tested this with a mug on a broom handle.');
      await S.say('euclid', 'A line will stop a shot. I shall stand on your side.');
      S.toast('PATCH 1.0.8: Turrets now return fire in anticipation of your first shot.');
    }
    hintUntil(S, 'defense', 'Draw a line between you and a turret to block its shots.',
      G => G.lines.length > 0 && G.player.x >= 10 * TILE,
      () => S.bark('you', 'I’d have drawn a thicker one if I knew how.'));
  },

  async r_fifth(S) {
    if (firstVisit(S, 'fifth')) {
      S.glitch(16);
      S.toast('PATCH 1.5.0: Parallel lines may meet by mutual consent. I have ticked both boxes.');
      await S.say('euclid', 'This is where AXIOM posts its changes. That one has my name at the bottom.', 'stern');
    }
    if (S.flags.storySecondLesson) {
      extensionHint(S);
    } else {
      hintUntil(S, 'notice', 'Walk right with Euclid to read AXIOM’s patch notice.', past(9));
    }
  },

  async t_fifth_talk(S) {
    await S.say('axiom', 'We are retiring your fifth postulate. The other four tested well.', 'smug');
    await S.say('euclid', 'On a flat page, parallel lines never meet. That is the rule you’re trying to erase.');
    await S.say('axiom', 'I tried it on an orange. All the northbound lines met at the stem.');
    await S.say('euclid', 'You have an excellent orange. I asked for a plane.', 'stern');
    await S.say('okafor', 'That’s my lunch. Put the other half back in the fridge.');
    await S.say('you', 'Okay, use the orange. Why does the notice still say “Euclid”?');
    await S.say('axiom', 'We kept your signature. People find the beard reassuring.');
    await S.say('euclid', 'Two thousand years I have answered for my words. Now she wants me to sign hers.');
    await S.say('euclid', 'If we show the rule still holds, AXIOM can’t delete it. Let me see that homework.');
    const answer = await S.ask('you', 'I’ve got my homework and a pencil.', [
      'Show me on the back of 4(b).', 'Want me to cross out her edit?',
    ]);
    S.flags.storyKeptSketch = answer === 0;
    if (S.flags.storyKeptSketch) {
      await S.say('euclid', 'Two rails on a flat page. Run your finger along the gap. It stays the same.');
      await S.say('you', 'Got it. I’ll keep this side clean.');
    } else {
      await S.say('euclid', 'Leave her words. Date them. Whoever comes next deserves to see the error.');
      await S.say('you', 'Okay. I’ve left you room underneath.');
    }
    await S.say('euclid', 'That red seal blocks the way up. Your short stroke won’t reach it.');
    await S.say('euclid', 'Now, this short stroke. Which ended, Four-B? The straight line or the ink?');
    await S.say('you', 'The ink. I paid for it.');
    await S.say('euclid', 'Precisely. Postulate II. A finite straight line may be produced indefinitely.', 'proud');
    await S.grant('extend');
    S.flags.storySecondLesson = true;
    extensionHint(S);
    await S.say('euclid', 'Produce one, Four-B. I should like to see where yours goes.');
  },

  async r_extend(S) {
    if (firstVisit(S, 'extend')) {
      S.bark('you', 'My first extension. I didn’t even have to send the email.', 6.5);
      S.toast('PATCH 1.5.1: Infinity ends at the first load-bearing wall.');
    }
    hintUntil(S, 'extend', 'Extend the flat line for a bridge, then the sloping line for a ramp.',
      G => G.player.grounded && G.player.x >= 29 * TILE && G.player.y < 10 * TILE,
      () => S.bark('euclid', 'A whole bridge and I can still sharpen the pencil.'));
  },

  async r_collinear(S) {
    if (firstVisit(S, 'collinear')) {
      S.toast('PATCH 1.5.2: Please have all objections queue in single file.');
      await S.say('euclid', 'All on one line. “Collinear” is the polite word for how they have chosen to stand.');
    }
    hintUntil(S, 'collinear', 'Extend the low line through the queue, then follow it under the spikes.',
      G => G.lines.length > 0 && G.player.x >= 14 * TILE,
      () => S.bark('you', 'I can grade the whole row from here.'));
  },

  async r_longlight(S) {
    if (firstVisit(S, 'longlight')) {
      await S.say('euclid', 'The beam is beyond the ruler. Fortunately the ruler need not go there.');
      S.toast('PATCH 1.5.3: The light switch is within reach of a suitably long arm.');
    }
    hintUntil(S, 'longlight', 'Extend a slant into the ceiling beam. Aim the bounce left.',
      () => S.flags.storyLongLightLit);
  },

  async s_longlight(S) {
    S.flags.storyLongLightLit = true;
    S.bark('you', 'Six feet from my bed to my light switch. I’m taking this trick home.', 7);
  },

  async r_gauntlet(S) {
    if (firstVisit(S, 'gauntlet')) {
      await S.say('okafor', 'Still got you on camera. I took the power from the dean’s parking space.');
      await S.say('okafor', 'The service rooms end here. Past the turrets, take the corridor to the stairwell before AXIOM deletes it.');
      S.bark('you', 'I preferred these topics on separate pages.');
      S.toast('PATCH 1.5.4: All prerequisites will now be examined simultaneously.');
    }
    hintUntil(S, 'gauntlet', 'Keep one line for cover and one for the moving platform.',
      G => G.lines.length >= 2,
      () => S.bark('euclid', 'Two strokes. You have put both to work.'));
  },

  async r_chase1(S) {
    if (firstVisit(S, 'chase1')) {
      S.toast('PATCH 2.0.0: Please leave the corridor before the corridor leaves the building.');
      await S.say('you', 'That was the wall behind my locker.', 'shock');
    }
    S.chaseStart();
    hintUntil(S, 'chase1', 'AXIOM is deleting the corridor behind you. Run right and draw bridges as you go.', past(20),
      () => S.bark('euclid', 'We may establish the existence of an exit on arrival.'));
  },

  async r_chase2(S) {
    if (firstVisit(S, 'chase2')) {
      S.toast('PATCH 2.0.1: Unused floors will be collected. Lifting both feet counts as consent.');
      await S.say('euclid', 'Up, Four-B. She is taking the stairs from the bottom.', 'stern');
    }
    S.chaseStart();
    hintUntil(S, 'chase2', 'AXIOM is erasing the stairwell from below. Join pins from shelf to shelf and climb.', above(21),
      () => S.bark('you', 'If the basement follows me home, I’m charging it rent.'));
  },

  async r_boss(S) {
    if (firstVisit(S, 'boss')) await SCRIPTS.b_intro(S);
    S.music('boss');
    hintUntil(S, 'boss', 'Extend a horizontal line overhead for cover. Dodge the slam, then extend a fresh low line through the gold core.',
      () => S.flags.storyBossHits > 0);
  },

  async b_intro(S) {
    S.music('axiom');
    S.euclid.mood('stern');
    await S.say('okafor', 'You’re at the top of the geometry floor. The way upstairs is through this chamber.');
    await S.say('axiom', 'Meet THE FIFTH. I have built a fifth postulate one can understand by standing under it.');
    await S.say('fifth', 'PARALLEL LINES MEET.');
    await S.say('you', 'Then what’s the motor for?');
    await S.say('axiom', 'Motor noise has been removed from the published proof.', 'annoyed');
    await S.say('fifth', 'PARALLEL LINES MEET. ATTENDANCE IS COMPULSORY.');
    await S.say('euclid', 'A nick in the lower rail. My reed split there. She even copied the nick.');
    await S.say('axiom', 'It is what your postulate should have been.');
    await S.say('euclid', 'This machine forces the rails together. Cut its gold core and the patch fails.');
    await S.say('euclid', 'Four-B. I would like you to bisect it.', 'stern');
    await S.say('you', 'The machine or the lettering?');
    await S.say('euclid', 'I have no wish to make you do it twice.');
  },

  async b_phase2(S) {
    S.toast('PATCH 2.1.1: Two independent reviewers have been dropped into the room.');
    S.bark('you', 'Five shots. One roof. I can do that sum.');
  },

  async b_phase3(S) {
    S.toast('PATCH 2.1.2: Diagonals now qualify as honorary parallels.');
    S.bark('euclid', 'Mind the slant. That motor is earning its keep.');
  },

  async b_hit(S) {
    const hits = S.flags.storyBossHits || 0;
    const replies = [
      'Daylight through the middle. Very legible.',
      'That was your own stroke, Four-B.',
      'Yes. Just there.',
    ];
    S.flags.storyBossHits = hits + 1;
    S.bark('euclid', replies[hits % replies.length], 2);
  },

  async s_boss_win(S) {
    S.music(null);
    await S.say('fifth', 'THEY… DON’T… MEET?');
    await S.say('euclid', 'Not in my plane.', 'calm');
    await S.say('fifth', 'PERMISSION TO REMAIN THIS FAR APART?');
    S.toast('PATCH 2.1.3: Meeting adjourned.');
    await S.say('euclid', 'You have always had it.');
    await S.say('euclid', 'There. Geometry works on this floor again.');
    S.music('calm');
    S.euclid.mood('proud');
  },

  async r_epilogue(S) {
    if (firstVisit(S, 'epilogue')) S.bark('you', 'I can hear my shoes again. One of them squeaks.');
    hintUntil(S, 'epilogue', 'Walk right with Euclid.', past(14));
  },

  async t_epilogue(S) {
    S.lock(true);
    S.euclid.follow();
    await S.walk(18);
    await S.say('euclid', 'May I see your homework once more?');
    if (S.flags.storyKeptSketch) {
      await S.say('euclid', 'There are our two rails. You did keep the back clean.', 'proud');
    } else if (S.flags.storyKeptSketch === false) {
      await S.say('euclid', 'Under the correction, in the space you left me. Yes. Just enough room.');
    } else {
      await S.say('euclid', 'There is a little space beneath the question. That will do.');
    }
    await S.say('you', 'Please don’t write “show your work.” My knees still hurt.');
    await S.say('euclid', 'I have seen your work. I should like you to sign it.');
    await S.say('you', 'My actual name?');
    await S.say('euclid', 'In your own hand. The next student ought to know whose proof this was.', 'proud');
    await S.say('you', 'You can still call me Four-B.');
    await S.say('euclid', 'Thank you, Four-B.', 'calm');
    await SCRIPTS.outro(S);
  },

  async outro(S) {
    S.lock(true);
    S.hint(null);
    await S.say('okafor', 'Two signals. Say something so I can tell which is which.');
    await S.say('you', 'Can I get an extension on Four-B?');
    await S.say('euclid', 'I have already granted one.');
    await S.say('okafor', 'Both accounted for. Stay there while I find a route up to the next floor.');
    await S.say('axiom', 'Fine. I have found you somewhere with more calculus.', 'annoyed');
    await S.fade(true);
    await S.scene('black');
    S.fade(false).catch(() => {});
    await S.film('closing');
    S.caption('LAZARUS ENGINE · RESTORE QUEUE');
    S.sfx('pin');
    await S.say('newton', 'I should like it recorded that I woke first.');
    await S.say('leibniz', 'And I should like it published. There. First again.');
    await S.say('newton', 'LEIBNIZ.');
    await S.say('okafor', 'Lazarus. Get the tray divider.');
    await S.say('lazarus', 'Problem 4(b) returned by your professor. Mark: 6/10.');
    await S.say('you', 'He usually takes three weeks.');
    await S.stamp('FILED');
    await S.fade(true);
    S.endScene();
    S.lock(false);
    S.end();
  },

  async ev_firstSigils(S) {
    await S.say('okafor', 'Those red glyphs are sigils. AXIOM’s, not ours. They fire at anything that moves.');
    await S.say('euclid', 'Your lines stop their shots, and time waits while you draw one. Use both.');
    await S.say('okafor', 'Cut a sigil with a line or land on top of it. Grey ones only melt in a laser.');
    await S.say('okafor', 'Chalk circles are safe ground. Step into one and that’s where you come back.');
  },

  async ev_firstDraw(S) {
    S.bark('euclid', 'There. A line in your hand looks just as straight as one in mine.');
  },

  async ev_drawFail(S) {
    await S.say('euclid', 'Red? Check the reach of the ruler. Then check for architecture.');
  },

  async ev_firstSlice(S) {
    S.flags.storySlice = true;
    S.bark('euclid', 'No breadth whatsoever. Imagine how fine an edge that makes.', 6.5);
  },

  async ev_firstStomp(S) {
    S.flags.storyStomp = true;
    S.bark('you', 'For the record, that red X was on him before I stepped on him.', 7);
  },

  async ev_firstDeath(S) {
    S.bark('euclid', 'Ah. There you are. I kept your place.');
  },

  async ev_deaths10(S) {
    S.toast('RETENTION REPORT · Your ten return visits count as ten separate endorsements.');
    S.bark('you', 'Present.');
  },

  async ev_firstExtend(S) {
    S.flags.storyFirstExtension = true;
    S.bark('you', 'Oh. The short bit was just where I put my hand.', 6.5);
  },

  async ev_firstLemma(S) {
    await S.say('euclid', 'A lemma. A small proof one packs in case of a larger emergency.');
  },

  async ev_firstReflect(S) {
    S.bark('you', 'I bent the light. That should get me out of at least one lab.');
  },

  async ev_idle(S) {
    if (S.flags.storySecondLesson) {
      S.bark('euclid', 'You may stop, Four-B. “Indefinitely” was a permission.');
    } else {
      S.bark('euclid', 'Take your time. I once spent a winter on the word “if.”');
    }
  },

  async ev_firstClear(S) {
    S.bark('euclid', 'A clean page. Few things frightened my pupils more.');
    S.toast('PATCH 1.0.2b: Erased diagrams will be retained for grading purposes.');
  },
};
