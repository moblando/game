/**
 * Zoo Nights — Animatronic AI v4
 *
 * CAMERA IMAGE SYSTEM:
 * Each room has per-state images selected by current occupants.
 * Bathroom is the ONLY room that holds 2 animatronics simultaneously.
 *
 * ROOM RESTRICTIONS:
 *   plaza        — all 4 (one at a time)
 *   bathroom     — zebra + hippo only (allows BOTH at once)
 *   hallway      — all 4 (one at a time)
 *   arcade       — giraffe + zebra only (one at a time)
 *   ticket       — lion + hippo only (one at a time)
 *   vent         — lion + hippo only (one at a time)
 *   outside      — giraffe + zebra only (one at a time)
 */

// ── Camera image resolver ──────────────────────────────────────────
function getRoomImage(roomId, occupants) {
  switch (roomId) {
    case 'lion':    return occupants.includes('lion')    ? 'cameras/lionden/lionden.png'         : 'cameras/lionden/liondenempty.png';
    case 'zebra':   return occupants.includes('zebra')   ? 'cameras/zebraden/zebraden.png'       : 'cameras/zebraden/zebradenEmpty.png';
    case 'giraffe': return occupants.includes('giraffe') ? 'cameras/giraffeden/giraffeden.png'   : 'cameras/giraffeden/giraffedenempty.png';
    case 'hippo':   return occupants.includes('hippo')   ? 'cameras/hippoden/hippoden.png'       : 'cameras/hippoden/hippodenempty.png';

    case 'plaza':
      if (occupants.includes('lion'))    return 'cameras/camera5%28plaza%29/plazalion.png';
      if (occupants.includes('zebra'))   return 'cameras/camera5%28plaza%29/plazazebra.png';
      if (occupants.includes('giraffe')) return 'cameras/camera5%28plaza%29/plazagiraffe.png';
      if (occupants.includes('hippo'))   return 'cameras/camera5%28plaza%29/plazahippo.png';
      return 'cameras/camera5%28plaza%29/plazaempty.png';

    case 'bathroom': {
      const z = occupants.includes('zebra'), h = occupants.includes('hippo');
      if (z && h) return 'cameras/camera4%28bathroom%29/bathroomtwo.png';
      if (z)      return 'cameras/camera4%28bathroom%29/bathroomzebra.png';
      if (h)      return 'cameras/camera4%28bathroom%29/bathroomhippo.png';
      return 'cameras/camera4%28bathroom%29/bathroomempty.png';
    }

    case 'hallway':
      if (occupants.includes('lion'))    return 'cameras/camera6%28hallway%29/hallwaylion.png';
      if (occupants.includes('zebra'))   return 'cameras/camera6%28hallway%29/hallwayzebra.png';
      if (occupants.includes('giraffe')) return 'cameras/camera6%28hallway%29/hallwaygiraffe.png';
      if (occupants.includes('hippo'))   return 'cameras/camera6%28hallway%29/hallwayhippo.png';
      return 'cameras/camera6%28hallway%29/hallwayempty.png';

    case 'arcade':
      if (occupants.includes('giraffe')) return 'cameras/camera7%28arcade%29/arcadegiraffe.png';
      if (occupants.includes('zebra'))   return 'cameras/camera7%28arcade%29/arcadezebra.png';
      return 'cameras/camera7%28arcade%29/arcadeempty.png';

    case 'outside':
      if (occupants.includes('giraffe')) return 'cameras/camera8%28securitydooroutside%29/securitydooroutsidegiraffe.png';
      if (occupants.includes('zebra'))   return 'cameras/camera8%28securitydooroutside%29/securitydooroutsidezebra.png';
      return 'cameras/camera8%28securitydooroutside%29/securitydooroutsideempty.png';

    case 'ticket':
      if (occupants.includes('lion'))  return 'cameras/camera9%28entrance%29/entrancelion.png';
      if (occupants.includes('hippo')) return 'cameras/camera9%28entrance%29/entrancehippo.png';
      return 'cameras/camera9%28entrance%29/entranceempty.png';

    case 'vent':
      if (occupants.includes('lion'))  return 'cameras/camera10%28vent%29/ventlion.png';
      if (occupants.includes('hippo')) return 'cameras/camera10%28vent%29/venthippo.png';
      return 'cameras/camera10%28vent%29/ventempty.png';

    default: return '';
  }
}

// ── Room definitions ───────────────────────────────────────────────
const ROOMS = {
  lion:     { name: 'Lion Den',            connects: ['plaza'] },
  zebra:    { name: 'Zebra Den',           connects: ['plaza'] },
  hippo:    { name: 'Hippo Den',           connects: ['plaza'] },
  giraffe:  { name: 'Giraffe Den',         connects: ['plaza'] },
  plaza:    { name: 'Zoo Plaza',           connects: ['lion','zebra','hippo','giraffe','hallway','bathroom'] },
  bathroom: { name: 'Bathrooms',           connects: ['plaza'] },
  hallway:  { name: 'Zoo Hallway',         connects: ['plaza','arcade','ticket'] },
  arcade:   { name: 'Arcade',              connects: ['hallway','outside'] },
  ticket:   { name: 'Ticket / Entrance',   connects: ['hallway','vent'] },
  outside:  { name: 'Outside Office',      connects: ['arcade','DOOR_LEFT'] },
  vent:     { name: 'Vent Cam',            connects: ['ticket','VENT_OFFICE'] },
};

// Rooms that only certain characters can enter
const ROOM_ACCESS = {
  bathroom: new Set(['zebra','hippo']),
  arcade:   new Set(['giraffe','zebra']),
  outside:  new Set(['giraffe','zebra']),
  ticket:   new Set(['lion','hippo']),
  vent:     new Set(['lion','hippo']),
};

// Only bathroom allows 2 occupants simultaneously
const MULTI_ROOM = new Set(['bathroom']);

// Jump scare sprites (only sprite usage)
const JUMPSCARES = {
  lion:    'sprites/leolionjump.png',
  zebra:   'sprites/zarazebrajump.png',
  giraffe: 'sprites/geralgiraffejump.png',
  hippo:   'sprites/hippahippojump.png',
};

// AI tables — 1/N chance per 8-second tick (lower = more frequent)
// Night:        1    2    3    4    5    6    7(nightmare)
const AI_TABLE = {
  lion:    [999, 999,  15,   6,   3,   1,   1],
  zebra:   [  8,   5,   3,   2,   1,   1,   1],
  giraffe: [ 14,  10,   7,   4,   3,   2,   1],
  hippo:   [  9,   6,   4,   2,   1,   1,   1],
};

// Character paths toward the office
const CHAR_PATHS = {
  lion:    { normal: ['lion','plaza','hallway','ticket','vent','VENT_OFFICE'] },
  zebra:   {
    door:     ['zebra','plaza','hallway','arcade','outside','DOOR_LEFT'],
    bathroom: ['zebra','plaza','bathroom','plaza','hallway','arcade','outside','DOOR_LEFT'],
    bathroom2:['zebra','bathroom','plaza','hallway','arcade','outside','DOOR_LEFT'],
  },
  giraffe: { door: ['giraffe','plaza','hallway','arcade','outside','DOOR_LEFT'] },
  hippo:   {
    normal:   ['hippo','plaza','hallway','ticket','vent','VENT_OFFICE'],
    bathroom: ['hippo','plaza','bathroom','plaza','hallway','ticket','vent','VENT_OFFICE'],
    bathroom2:['hippo','bathroom','plaza','hallway','ticket','vent','VENT_OFFICE'],
  },
};

// ── Animatronic class ──────────────────────────────────────────────
class Animatronic {
  constructor(id) {
    this.id       = id;
    this.name     = { lion:'Leo the Lion', zebra:'Zara the Zebra', giraffe:'Gerral the Giraffe', hippo:'Hippa the Hippo' }[id];
    this.homeRoom = id;
    this.room     = id;
    this.active   = false;
    this.chance   = 30;
    this.activePath = null;
    this._onMove  = null;
    this.camsOpen = false;
    this.blockedTicks = 0; // how many ticks spent waiting at a closed entrance
    this.stunTicks    = 0; // ticks remaining of post-shock slowdown
  }

  setCallback(fn) { this._onMove = fn; }

  activate(night) {
    const idx       = Math.min(night - 1, AI_TABLE[this.id].length - 1);
    this.chance     = AI_TABLE[this.id][idx];
    this.room       = this.homeRoom;
    this.active     = true;
    this.activePath = this._choosePath();
  }

  deactivate() { this.active = false; }

  _choosePath() {
    const paths = CHAR_PATHS[this.id];
    const keys  = Object.keys(paths);
    // Zebra and hippo: bathroom paths each get 2 votes vs 1 for direct route
    if (this.id === 'zebra' || this.id === 'hippo') {
      const weighted = [];
      keys.forEach(k => { weighted.push(k); if (k.startsWith('bathroom')) weighted.push(k); });
      const pick = weighted[Math.floor(Math.random() * weighted.length)];
      return paths[pick];
    }
    return paths[keys[Math.floor(Math.random() * keys.length)]];
  }

  tryMove(occupancyMap, allAnimatronics, doorClosed, ventClosed) {
    if (!this.active) return;
    // Post-shock stun — skip movement ticks
    if (this.stunTicks > 0) { this.stunTicks--; return; }
    if (this.id === 'lion' && this.camsOpen && Math.random() > 0.08) return;

    const atDoor = this.room === 'outside' || this.room === 'DOOR_LEFT';
    const atVent = this.room === 'vent'    || this.room === 'VENT_OFFICE';
    const blocked = (atDoor && doorClosed) || (atVent && ventClosed);

    if (blocked) {
      this.blockedTicks++;
      // After 3–5 ticks blocked, give up and retreat (random so not perfectly predictable)
      if (this.blockedTicks >= 3 && Math.random() < 0.55) {
        this.blockedTicks = 0;
        this._retreat(occupancyMap, allAnimatronics);
      }
      return; // never advance while door/vent is closed
    }

    // Not blocked — reset counter and try a normal advance
    this.blockedTicks = 0;
    if (Math.floor(Math.random() * this.chance) !== 0) return;

    // Linger chance at the room just before the entrance — less on nightmare
    const lingerChance = (this.room === 'outside' || this.room === 'vent')
      ? (Math.min(this.chance, 2) === 1 ? 0.40 : 0.70) // nightmare: 40%, normal: 70%
      : 0;
    if (lingerChance > 0 && Math.random() < lingerChance) return;

    this._advance(occupancyMap, allAnimatronics);
  }

  // Walk back along the path, skipping rooms that are occupied
  _retreat(occupancyMap, allAnimatronics) {
    const path = this.activePath;
    if (!path) { this.room = this.homeRoom; return; }
    const idx = path.indexOf(this.room);
    if (idx <= 0) { this.room = this.homeRoom; return; }

    // Try retreating 2 steps, then 1, then home — skipping occupied rooms
    for (let steps = 2; steps >= 1; steps--) {
      const target = idx - steps >= 0 ? path[idx - steps] : null;
      if (!target) continue;
      const occ = (occupancyMap[target] || []).filter(id => id !== this.id);
      const maxOcc = MULTI_ROOM.has(target) ? 2 : 1;
      if (occ.length < maxOcc) {
        const prev = this.room;
        this.room = target;
        if (this._onMove) this._onMove(this, prev, target);
        // Pick a fresh path now they're retreating — keeps them unpredictable
        this.activePath = this._choosePath();
        return;
      }
    }
    // All nearby rooms blocked — skip straight to home den
    const prev = this.room;
    this.room = this.homeRoom;
    if (this._onMove) this._onMove(this, prev, this.homeRoom);
    this.activePath = this._choosePath();
  }

  _advance(occupancyMap, allAnimatronics) {
    const path = this.activePath;
    if (!path) return;
    const idx = path.indexOf(this.room);
    if (idx < 0 || idx >= path.length - 1) return;
    const next = path[idx + 1];

    // Access check
    if (ROOM_ACCESS[next] && !ROOM_ACCESS[next].has(this.id)) return;

    // Occupancy check — bathroom allows 2, all others allow 1
    if (next !== 'DOOR_LEFT' && next !== 'VENT_OFFICE') {
      const occ    = (occupancyMap[next] || []).filter(id => id !== this.id);
      const maxOcc = MULTI_ROOM.has(next) ? 2 : 1;
      if (occ.length >= maxOcc) {
        // Someone is blocking — push them forward one step instead of stopping
        if (allAnimatronics) {
          const blocker = Object.values(allAnimatronics).find(a => a.id !== this.id && a.room === next);
          if (blocker) blocker._advance(occupancyMap, allAnimatronics);
        }
        return;
      }
    }

    const prev = this.room;
    this.room  = next;
    if (this._onMove) this._onMove(this, prev, next);
  }

  stun(ticks = 3) { this.stunTicks = ticks; }

  getJumpscare() { return JUMPSCARES[this.id]; }
}

// ── Factory ────────────────────────────────────────────────────────
function buildAnimatronics(night) {
  const out = {};
  ['lion','zebra','giraffe','hippo'].forEach(id => { out[id] = new Animatronic(id); });
  return out;
}

// Returns { roomId: [charId, ...] }
function getOccupancyMap(animatronics) {
  const map = {};
  Object.values(animatronics).forEach(a => {
    if (!map[a.room]) map[a.room] = [];
    map[a.room].push(a.id);
  });
  return map;
}

// Global 8-second tick
const AnimTick = (() => {
  let _iv = null, _anims = null, _getState = null;
  function start(anims, getState) {
    _anims = anims; _getState = getState; stop();
    _iv = setInterval(() => {
      if (!_anims) return;
      const occ = getOccupancyMap(_anims);
      const { doorClosed, ventClosed } = _getState ? _getState() : { doorClosed: false, ventClosed: false };
      ['lion','zebra','giraffe','hippo'].forEach(id => _anims[id]?.tryMove(occ, _anims, doorClosed, ventClosed));
    }, 8000);
  }
  function stop() { if (_iv) { clearInterval(_iv); _iv = null; } }
  return { start, stop };
})();