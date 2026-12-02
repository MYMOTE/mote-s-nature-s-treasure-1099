// Deterministic, endless terrain. The engine and every browser compute the same land from the seed,
// so only what Mote changed has to be saved or sent.
export const CHUNK = 32
export const WATER = -0.12

export function hash(seed, a, b, c = 0) {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x1b873593)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const smooth = t => t * t * t * (t * (t * 6 - 15) + 10)
function noise(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi)
  const a = hash(seed, xi, zi), b = hash(seed, xi + 1, zi), c = hash(seed, xi, zi + 1), d = hash(seed, xi + 1, zi + 1)
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1
}
function fbm(seed, x, z, octaves) {
  let sum = 0, amp = .5, f = 1
  for (let i = 0; i < octaves; i++) { sum += noise(seed + i * 101, x * f, z * f) * amp; amp *= .5; f *= 2.03 }
  return sum
}
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

export function createTerrain(seed) {
  const cache = new Map()
  function height(x, z) {
    const hills = fbm(seed, x / 130, z / 130, 4) * 11
    const range = step(.12, .55, fbm(seed + 7, x / 420, z / 420, 2))
    const peaks = range * (10 + (1 - Math.abs(fbm(seed + 9, x / 90, z / 90, 4))) * 26)
    let h = 4.2 + hills + peaks
    const river = Math.abs(fbm(seed + 3, x / 230, z / 230, 3))
    const bed = 1 - step(.012, .075, river)
    if (bed > 0) h += (-1.7 - h) * bed * (1 - range * .6)
    const near = 1 - step(16, 46, Math.hypot(x, z))
    if (near > 0) h += (2.4 + hills * .04 - h) * near
    return h + noise(seed + 5, x / 9, z / 9) * .16 * (1 - near)
  }
  const slope = (x, z) => Math.hypot(height(x + 1, z) - height(x - 1, z), height(x, z + 1) - height(x, z - 1)) / 2
  function biome(x, z, h = height(x, z)) {
    if (h < WATER) return 'water'
    if (h < .75) return 'shore'
    if (h > 25) return 'peak'
    if (h > 16) return 'highland'
    const wet = fbm(seed + 21, x / 170, z / 170, 2), warm = fbm(seed + 31, x / 210, z / 210, 2)
    if (wet > .16 && h < 3.2) return 'marsh'
    if (warm > .17) return wet > -.02 ? 'blossom' : 'heath'
    if (warm < -.15) return wet > 0 ? 'pinewood' : 'birchwood'
    return wet > .02 ? 'oakwood' : 'meadow'
  }
  const flora = {
    meadow: { flax: 5, flower: 8, oak: 2, bush: 3, stick: 2, rock: 1.5, wildgrain: 4, none: 10 },
    oakwood: { oak: 15, bush: 4, mushroom: 3, stick: 4, flower: 2, rock: 2, none: 4 },
    pinewood: { pine: 18, mushroom: 4, stick: 4, rock: 2.5, bush: 1, none: 3 },
    birchwood: { birch: 14, flower: 3, stick: 4, mushroom: 2, rock: 1.5, none: 5 },
    blossom: { blossom: 9, apple: 5, flower: 9, bush: 3, wildgrain: 2, none: 5 },
    heath: { flax: 5, flower: 5, rock: 5, stick: 3, bush: 3, boulder: 2, none: 9 },
    marsh: { reed: 12, willow: 6, mushroom: 3, claypit: 4, flower: 2, none: 5 },
    shore: { reed: 5, sandbank: 5, claypit: 3, rock: 2, none: 10 },
    highland: { pine: 4, boulder: 7, rock: 5, flower: 2, none: 8 },
    peak: { boulder: 8, rock: 4, crystal: 1, none: 10 },
    water: { lily: 1, none: 12 },
  }
  const ores = ['iron', 'copper', 'coal', 'iron', 'copper', 'coal', 'crystal']
  function nodes(cx, cz) {
    const key = cx + ',' + cz
    if (cache.has(key)) return cache.get(key)
    const list = [], grid = 6, cell = CHUNK / grid
    const put = (type, x, z, i) => {
      if (Math.hypot(x, z) < 11) return
      list.push({ id: key + ',' + i, type, x: +x.toFixed(2), z: +z.toFixed(2), s: +(.75 + hash(seed, cx * 71 + i, cz * 37, 4) * .6).toFixed(2), r: +(hash(seed, cx, cz, i + 900) * 6.28).toFixed(2) })
    }
    for (let i = 0; i < grid * grid; i++) {
      const x = cx * CHUNK + (i % grid + .15 + hash(seed, cx, cz, i * 3) * .7) * cell
      const z = cz * CHUNK + (Math.floor(i / grid) + .15 + hash(seed, cx, cz, i * 3 + 1) * .7) * cell
      const h = height(x, z), table = flora[biome(x, z, h)]
      if (h < WATER && h < -1.3 || slope(x, z) > 1.5) continue
      let roll = hash(seed, cx, cz, i * 3 + 2) * Object.values(table).reduce((a, b) => a + b, 0)
      for (const type in table) { roll -= table[type]; if (roll < 0) { if (type !== 'none') put(type, x, z, i); break } }
    }
    const high = height((cx + .5) * CHUNK, (cz + .5) * CHUNK)
    if (hash(seed, cx, cz, 777) < (high > 14 ? .7 : .22)) {
      const type = ores[Math.floor(hash(seed, cx, cz, 778) * ores.length)]
      const ox = (cx + .2 + hash(seed, cx, cz, 779) * .6) * CHUNK, oz = (cz + .2 + hash(seed, cx, cz, 780) * .6) * CHUNK
      const n = 3 + Math.floor(hash(seed, cx, cz, 781) * 4)
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.28, x = ox + Math.cos(a) * 3.1, z = oz + Math.sin(a) * 3.1
        if (height(x, z) > .3) put(type, x, z, 100 + i)
      }
    }
    if (cache.size > 4000) cache.clear()
    cache.set(key, list)
    return list
  }
  return { seed, height, slope, biome, nodes, isWater: (x, z) => height(x, z) < WATER }
}

// Weather and season come from the PC's clock. The engine sends local time, so a phone elsewhere sees Mote's sky.
export function seasonOf(date, southern) {
  return ['summer', 'autumn', 'winter', 'spring'][(Math.floor(((date.getMonth() + 1) % 12) / 3) + (southern ? 0 : 2)) % 4]
}
export function weatherOf(seed, hour, season) {
  const roll = hash(seed + 55, Math.floor(hour / 3), 3), wet = { summer: .12, autumn: .3, winter: .34, spring: .26 }[season]
  if (roll < wet) return season === 'winter' && roll < .2 ? 'snow' : 'rain'
  if (roll < wet + .22) return 'cloudy'
  if (roll < wet + .28) return 'mist'
  if (roll < wet + .4) return 'windy'
  return 'clear'
}
