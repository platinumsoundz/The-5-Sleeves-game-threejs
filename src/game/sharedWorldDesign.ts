// Shared world design catalogue — Blueprint A, identical in every game.
// LOCAL/BRANCHES ONLY: no merge/publish without Ashley + Valerie. Dark is a region, not a domain; Cipher is not a domain/place.

export const SHARED_WORLD_DESIGN = Object.freeze({
 "version": 1,
 "blueprint": "blueprint-a",
 "radius": 4600,
 "catalogue": [
  {
   "id": "house",
   "label": "House",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "house.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "shop",
   "label": "Shop",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "shop.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "forge",
   "label": "Forge",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "forge.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "infirmary",
   "label": "Infirmary",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "infirmary.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "archive",
   "label": "Archive",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "archive.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "lodge",
   "label": "Guild Lodge",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "lodge.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "atelier",
   "label": "Sleeve Atelier",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "atelier.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "inn",
   "label": "Inn",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "inn.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "stable",
   "label": "Stable",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "stable.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "merchant-hall",
   "label": "Merchant Hall",
   "category": "building",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "merchant-hall.png",
   "width": 320,
   "height": 320,
   "enterable": true,
   "interact": "doorway"
  },
  {
   "id": "cliff",
   "label": "Wind Cliff",
   "category": "environment",
   "regions": [
    "wind"
   ],
   "sprite": "cliff.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "cloud-bank",
   "label": "Cloud Bank",
   "category": "environment",
   "regions": [
    "wind"
   ],
   "sprite": "cloud-bank.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "windmill",
   "label": "Windmill",
   "category": "environment",
   "regions": [
    "wind"
   ],
   "sprite": "windmill.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "sky-arch",
   "label": "Sky Arch",
   "category": "environment",
   "regions": [
    "wind"
   ],
   "sprite": "sky-arch.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "gale-pines",
   "label": "Gale Pines",
   "category": "environment",
   "regions": [
    "wind"
   ],
   "sprite": "gale-pines.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "lake",
   "label": "Lake",
   "category": "environment",
   "regions": [
    "water"
   ],
   "sprite": "lake.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": "explore"
  },
  {
   "id": "river",
   "label": "River",
   "category": "environment",
   "regions": [
    "water"
   ],
   "sprite": "river.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "waterfall",
   "label": "Waterfall",
   "category": "environment",
   "regions": [
    "water"
   ],
   "sprite": "waterfall.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "dock",
   "label": "Dock",
   "category": "environment",
   "regions": [
    "water"
   ],
   "sprite": "dock.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "reed-bed",
   "label": "Reed Bed",
   "category": "environment",
   "regions": [
    "water"
   ],
   "sprite": "reed-bed.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "mountain",
   "label": "Mountain",
   "category": "environment",
   "regions": [
    "earth"
   ],
   "sprite": "mountain.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "cave",
   "label": "Cave",
   "category": "environment",
   "regions": [
    "earth"
   ],
   "sprite": "cave.png",
   "width": 384,
   "height": 320,
   "enterable": true,
   "interact": "explore"
  },
  {
   "id": "stone-circle",
   "label": "Stone Circle",
   "category": "environment",
   "regions": [
    "earth"
   ],
   "sprite": "stone-circle.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "quarry",
   "label": "Quarry",
   "category": "environment",
   "regions": [
    "earth"
   ],
   "sprite": "quarry.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "pine-forest",
   "label": "Pine Forest",
   "category": "environment",
   "regions": [
    "earth"
   ],
   "sprite": "pine-forest.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "volcano",
   "label": "Volcano",
   "category": "environment",
   "regions": [
    "fire"
   ],
   "sprite": "volcano.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": "explore"
  },
  {
   "id": "lava-pool",
   "label": "Lava Pool",
   "category": "environment",
   "regions": [
    "fire"
   ],
   "sprite": "lava-pool.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "obsidian-spire",
   "label": "Obsidian Spire",
   "category": "environment",
   "regions": [
    "fire"
   ],
   "sprite": "obsidian-spire.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "hot-spring",
   "label": "Hot Spring",
   "category": "environment",
   "regions": [
    "fire"
   ],
   "sprite": "hot-spring.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "ash-dunes",
   "label": "Ash Dunes",
   "category": "environment",
   "regions": [
    "fire"
   ],
   "sprite": "ash-dunes.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "ruins",
   "label": "Ruins",
   "category": "environment",
   "regions": [
    "dark"
   ],
   "sprite": "ruins.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "mist-bank",
   "label": "Mist Bank",
   "category": "environment",
   "regions": [
    "dark"
   ],
   "sprite": "mist-bank.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "dead-trees",
   "label": "Dead Trees",
   "category": "environment",
   "regions": [
    "dark"
   ],
   "sprite": "dead-trees.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "broken-arch",
   "label": "Broken Arch",
   "category": "environment",
   "regions": [
    "dark"
   ],
   "sprite": "broken-arch.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "cipher-obelisk",
   "label": "Cipher Obelisk",
   "category": "environment",
   "regions": [
    "dark"
   ],
   "sprite": "cipher-obelisk.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "plaza-fountain",
   "label": "Plaza Fountain",
   "category": "environment",
   "regions": [
    "centre"
   ],
   "sprite": "plaza-fountain.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "training-yard",
   "label": "Training Yard",
   "category": "environment",
   "regions": [
    "centre"
   ],
   "sprite": "training-yard.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "market-stalls",
   "label": "Market Stalls",
   "category": "environment",
   "regions": [
    "centre"
   ],
   "sprite": "market-stalls.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "banner-poles",
   "label": "Banner Poles",
   "category": "environment",
   "regions": [
    "centre"
   ],
   "sprite": "banner-poles.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "sakura-grove",
   "label": "Sakura Grove",
   "category": "environment",
   "regions": [
    "centre"
   ],
   "sprite": "sakura-grove.png",
   "width": 384,
   "height": 320,
   "enterable": false,
   "interact": null
  },
  {
   "id": "bridge",
   "label": "Bridge",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "bridge.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "lamp-post",
   "label": "Lamp Post",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "lamp-post.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "bench",
   "label": "Bench",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "bench.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "rest"
  },
  {
   "id": "crate-stack",
   "label": "Crates",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "crate-stack.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "barrel",
   "label": "Barrel",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "barrel.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "fence",
   "label": "Fence",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "fence.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "well",
   "label": "Well",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "well.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "water"
  },
  {
   "id": "campfire",
   "label": "Campfire",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "campfire.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "rest"
  },
  {
   "id": "notice-board",
   "label": "Notice Board",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "notice-board.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "quests"
  },
  {
   "id": "gate",
   "label": "Gate",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "gate.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "travel"
  },
  {
   "id": "statue",
   "label": "Statue",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "statue.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": null
  },
  {
   "id": "garden",
   "label": "Garden",
   "category": "prop",
   "regions": [
    "centre",
    "wind",
    "water",
    "earth",
    "fire",
    "dark"
   ],
   "sprite": "garden.png",
   "width": 192,
   "height": 192,
   "enterable": false,
   "interact": "gather"
  }
 ],
 "placements": [
  {
   "id": "centre-house-0",
   "item": "house",
   "region": "centre",
   "x": 53,
   "z": -162,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "centre-shop-1",
   "item": "shop",
   "region": "centre",
   "x": 138,
   "z": -100,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "centre-forge-2",
   "item": "forge",
   "region": "centre",
   "x": 170,
   "z": 0,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "centre-infirmary-3",
   "item": "infirmary",
   "region": "centre",
   "x": 138,
   "z": 100,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "centre-archive-4",
   "item": "archive",
   "region": "centre",
   "x": 53,
   "z": 162,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "centre-lodge-5",
   "item": "lodge",
   "region": "centre",
   "x": -53,
   "z": 162,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "centre-atelier-6",
   "item": "atelier",
   "region": "centre",
   "x": -138,
   "z": 100,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "centre-inn-7",
   "item": "inn",
   "region": "centre",
   "x": -170,
   "z": 0,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "centre-stable-8",
   "item": "stable",
   "region": "centre",
   "x": -138,
   "z": -100,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "centre-house-9",
   "item": "house",
   "region": "centre",
   "x": -53,
   "z": -162,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "centre-lamp-0",
   "item": "lamp-post",
   "region": "centre",
   "x": 60,
   "z": 60,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "centre-well",
   "item": "well",
   "region": "centre",
   "x": -70,
   "z": 40,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "centre-board",
   "item": "notice-board",
   "region": "centre",
   "x": 40,
   "z": -80,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "centre-gate",
   "item": "gate",
   "region": "centre",
   "x": 0,
   "z": 190,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-house-0",
   "item": "house",
   "region": "wind",
   "x": 46,
   "z": -2443,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-shop-1",
   "item": "shop",
   "region": "wind",
   "x": 121,
   "z": -2388,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "wind-forge-2",
   "item": "forge",
   "region": "wind",
   "x": 150,
   "z": -2300,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "wind-infirmary-3",
   "item": "infirmary",
   "region": "wind",
   "x": 121,
   "z": -2212,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "wind-archive-4",
   "item": "archive",
   "region": "wind",
   "x": 46,
   "z": -2157,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "wind-lodge-5",
   "item": "lodge",
   "region": "wind",
   "x": -46,
   "z": -2157,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "wind-atelier-6",
   "item": "atelier",
   "region": "wind",
   "x": -121,
   "z": -2212,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "wind-inn-7",
   "item": "inn",
   "region": "wind",
   "x": -150,
   "z": -2300,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "wind-stable-8",
   "item": "stable",
   "region": "wind",
   "x": -121,
   "z": -2388,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "wind-house-9",
   "item": "house",
   "region": "wind",
   "x": -46,
   "z": -2443,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "wind-lamp-0",
   "item": "lamp-post",
   "region": "wind",
   "x": 60,
   "z": -2240,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-well",
   "item": "well",
   "region": "wind",
   "x": -70,
   "z": -2260,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-board",
   "item": "notice-board",
   "region": "wind",
   "x": 40,
   "z": -2380,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-gate",
   "item": "gate",
   "region": "wind",
   "x": 0,
   "z": -2110,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-house-0",
   "item": "house",
   "region": "water",
   "x": 2234,
   "z": -854,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-shop-1",
   "item": "shop",
   "region": "water",
   "x": 2309,
   "z": -799,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "water-forge-2",
   "item": "forge",
   "region": "water",
   "x": 2338,
   "z": -711,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "water-infirmary-3",
   "item": "infirmary",
   "region": "water",
   "x": 2309,
   "z": -623,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "water-archive-4",
   "item": "archive",
   "region": "water",
   "x": 2234,
   "z": -568,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "water-lodge-5",
   "item": "lodge",
   "region": "water",
   "x": 2142,
   "z": -568,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "water-atelier-6",
   "item": "atelier",
   "region": "water",
   "x": 2067,
   "z": -623,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "water-inn-7",
   "item": "inn",
   "region": "water",
   "x": 2038,
   "z": -711,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "water-stable-8",
   "item": "stable",
   "region": "water",
   "x": 2067,
   "z": -799,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "water-house-9",
   "item": "house",
   "region": "water",
   "x": 2142,
   "z": -854,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "water-lamp-0",
   "item": "lamp-post",
   "region": "water",
   "x": 2248,
   "z": -651,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-well",
   "item": "well",
   "region": "water",
   "x": 2118,
   "z": -671,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-board",
   "item": "notice-board",
   "region": "water",
   "x": 2228,
   "z": -791,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-gate",
   "item": "gate",
   "region": "water",
   "x": 2188,
   "z": -521,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-house-0",
   "item": "house",
   "region": "earth",
   "x": 1398,
   "z": 1718,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-shop-1",
   "item": "shop",
   "region": "earth",
   "x": 1473,
   "z": 1773,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "earth-forge-2",
   "item": "forge",
   "region": "earth",
   "x": 1502,
   "z": 1861,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "earth-infirmary-3",
   "item": "infirmary",
   "region": "earth",
   "x": 1473,
   "z": 1949,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "earth-archive-4",
   "item": "archive",
   "region": "earth",
   "x": 1398,
   "z": 2004,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "earth-lodge-5",
   "item": "lodge",
   "region": "earth",
   "x": 1306,
   "z": 2004,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "earth-atelier-6",
   "item": "atelier",
   "region": "earth",
   "x": 1231,
   "z": 1949,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "earth-inn-7",
   "item": "inn",
   "region": "earth",
   "x": 1202,
   "z": 1861,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "earth-stable-8",
   "item": "stable",
   "region": "earth",
   "x": 1231,
   "z": 1773,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "earth-house-9",
   "item": "house",
   "region": "earth",
   "x": 1306,
   "z": 1718,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "earth-lamp-0",
   "item": "lamp-post",
   "region": "earth",
   "x": 1412,
   "z": 1921,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-well",
   "item": "well",
   "region": "earth",
   "x": 1282,
   "z": 1901,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-board",
   "item": "notice-board",
   "region": "earth",
   "x": 1392,
   "z": 1781,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-gate",
   "item": "gate",
   "region": "earth",
   "x": 1352,
   "z": 2051,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-house-0",
   "item": "house",
   "region": "fire",
   "x": -1306,
   "z": 1718,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-shop-1",
   "item": "shop",
   "region": "fire",
   "x": -1231,
   "z": 1773,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "fire-forge-2",
   "item": "forge",
   "region": "fire",
   "x": -1202,
   "z": 1861,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "fire-infirmary-3",
   "item": "infirmary",
   "region": "fire",
   "x": -1231,
   "z": 1949,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "fire-archive-4",
   "item": "archive",
   "region": "fire",
   "x": -1306,
   "z": 2004,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "fire-lodge-5",
   "item": "lodge",
   "region": "fire",
   "x": -1398,
   "z": 2004,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "fire-atelier-6",
   "item": "atelier",
   "region": "fire",
   "x": -1473,
   "z": 1949,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "fire-inn-7",
   "item": "inn",
   "region": "fire",
   "x": -1502,
   "z": 1861,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "fire-stable-8",
   "item": "stable",
   "region": "fire",
   "x": -1473,
   "z": 1773,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "fire-house-9",
   "item": "house",
   "region": "fire",
   "x": -1398,
   "z": 1718,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "fire-lamp-0",
   "item": "lamp-post",
   "region": "fire",
   "x": -1292,
   "z": 1921,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-well",
   "item": "well",
   "region": "fire",
   "x": -1422,
   "z": 1901,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-board",
   "item": "notice-board",
   "region": "fire",
   "x": -1312,
   "z": 1781,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-gate",
   "item": "gate",
   "region": "fire",
   "x": -1352,
   "z": 2051,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-house-0",
   "item": "house",
   "region": "dark",
   "x": -2142,
   "z": -854,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-shop-1",
   "item": "shop",
   "region": "dark",
   "x": -2067,
   "z": -799,
   "scale": 1.0,
   "rotation": 36
  },
  {
   "id": "dark-forge-2",
   "item": "forge",
   "region": "dark",
   "x": -2038,
   "z": -711,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "dark-infirmary-3",
   "item": "infirmary",
   "region": "dark",
   "x": -2067,
   "z": -623,
   "scale": 1.0,
   "rotation": 108
  },
  {
   "id": "dark-archive-4",
   "item": "archive",
   "region": "dark",
   "x": -2142,
   "z": -568,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "dark-lodge-5",
   "item": "lodge",
   "region": "dark",
   "x": -2234,
   "z": -568,
   "scale": 1.0,
   "rotation": 180
  },
  {
   "id": "dark-atelier-6",
   "item": "atelier",
   "region": "dark",
   "x": -2309,
   "z": -623,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "dark-inn-7",
   "item": "inn",
   "region": "dark",
   "x": -2338,
   "z": -711,
   "scale": 1.0,
   "rotation": 252
  },
  {
   "id": "dark-stable-8",
   "item": "stable",
   "region": "dark",
   "x": -2309,
   "z": -799,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "dark-house-9",
   "item": "house",
   "region": "dark",
   "x": -2234,
   "z": -854,
   "scale": 1.0,
   "rotation": 324
  },
  {
   "id": "dark-lamp-0",
   "item": "lamp-post",
   "region": "dark",
   "x": -2128,
   "z": -651,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-well",
   "item": "well",
   "region": "dark",
   "x": -2258,
   "z": -671,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-board",
   "item": "notice-board",
   "region": "dark",
   "x": -2148,
   "z": -791,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-gate",
   "item": "gate",
   "region": "dark",
   "x": -2188,
   "z": -521,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-cliff",
   "item": "cliff",
   "region": "wind",
   "x": -420,
   "z": -1500,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "wind-cloud-bank",
   "item": "cloud-bank",
   "region": "wind",
   "x": 430,
   "z": -1900,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "wind-windmill",
   "item": "windmill",
   "region": "wind",
   "x": -520,
   "z": -2750,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "wind-sky-arch",
   "item": "sky-arch",
   "region": "wind",
   "x": 480,
   "z": -3200,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "wind-gale-pines",
   "item": "gale-pines",
   "region": "wind",
   "x": -380,
   "z": -4050,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "wind-bridge",
   "item": "bridge",
   "region": "wind",
   "x": 0,
   "z": -1150,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "wind-campfire",
   "item": "campfire",
   "region": "wind",
   "x": 260,
   "z": -3000,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "water-lake",
   "item": "lake",
   "region": "water",
   "x": 1297,
   "z": -863,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "water-river",
   "item": "river",
   "region": "water",
   "x": 1940,
   "z": -178,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "water-waterfall",
   "item": "waterfall",
   "region": "water",
   "x": 2455,
   "z": -1345,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "water-dock",
   "item": "dock",
   "region": "water",
   "x": 3193,
   "z": -533,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "water-reed-bed",
   "item": "reed-bed",
   "region": "water",
   "x": 3735,
   "z": -1613,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "water-bridge",
   "item": "bridge",
   "region": "water",
   "x": 1094,
   "z": -356,
   "scale": 1.0,
   "rotation": 72
  },
  {
   "id": "water-campfire",
   "item": "campfire",
   "region": "water",
   "x": 2934,
   "z": -680,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "earth-mountain",
   "item": "mountain",
   "region": "earth",
   "x": 1222,
   "z": 967,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "earth-cave",
   "item": "cave",
   "region": "earth",
   "x": 769,
   "z": 1790,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "earth-stone-circle",
   "item": "stone-circle",
   "region": "earth",
   "x": 2037,
   "z": 1919,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "earth-quarry",
   "item": "quarry",
   "region": "earth",
   "x": 1493,
   "z": 2871,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "earth-pine-forest",
   "item": "pine-forest",
   "region": "earth",
   "x": 2688,
   "z": 3054,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "earth-bridge",
   "item": "bridge",
   "region": "earth",
   "x": 676,
   "z": 930,
   "scale": 1.0,
   "rotation": 144
  },
  {
   "id": "earth-campfire",
   "item": "campfire",
   "region": "earth",
   "x": 1553,
   "z": 2580,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "fire-volcano",
   "item": "volcano",
   "region": "fire",
   "x": -542,
   "z": 1461,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "fire-lava-pool",
   "item": "lava-pool",
   "region": "fire",
   "x": -1465,
   "z": 1285,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "fire-obsidian-spire",
   "item": "obsidian-spire",
   "region": "fire",
   "x": -1196,
   "z": 2531,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "fire-hot-spring",
   "item": "hot-spring",
   "region": "fire",
   "x": -2269,
   "z": 2307,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "fire-ash-dunes",
   "item": "ash-dunes",
   "region": "fire",
   "x": -2073,
   "z": 3500,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "fire-bridge",
   "item": "bridge",
   "region": "fire",
   "x": -676,
   "z": 930,
   "scale": 1.0,
   "rotation": 216
  },
  {
   "id": "fire-campfire",
   "item": "campfire",
   "region": "fire",
   "x": -1974,
   "z": 2275,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "dark-ruins",
   "item": "ruins",
   "region": "dark",
   "x": -1557,
   "z": -64,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "dark-mist-bank",
   "item": "mist-bank",
   "region": "dark",
   "x": -1675,
   "z": -996,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "dark-dead-trees",
   "item": "dead-trees",
   "region": "dark",
   "x": -2777,
   "z": -355,
   "scale": 1.4,
   "rotation": 0
  },
  {
   "id": "dark-broken-arch",
   "item": "broken-arch",
   "region": "dark",
   "x": -2896,
   "z": -1446,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "dark-cipher-obelisk",
   "item": "cipher-obelisk",
   "region": "dark",
   "x": -3970,
   "z": -890,
   "scale": 1.1,
   "rotation": 0
  },
  {
   "id": "dark-bridge",
   "item": "bridge",
   "region": "dark",
   "x": -1094,
   "z": -356,
   "scale": 1.0,
   "rotation": 288
  },
  {
   "id": "dark-campfire",
   "item": "campfire",
   "region": "dark",
   "x": -2774,
   "z": -1175,
   "scale": 1.0,
   "rotation": 0
  },
  {
   "id": "centre-plaza-fountain",
   "item": "plaza-fountain",
   "region": "centre",
   "x": 0,
   "z": -95,
   "scale": 1.2,
   "rotation": 0
  },
  {
   "id": "centre-training-yard",
   "item": "training-yard",
   "region": "centre",
   "x": 90,
   "z": -29,
   "scale": 1.2,
   "rotation": 0
  },
  {
   "id": "centre-market-stalls",
   "item": "market-stalls",
   "region": "centre",
   "x": 56,
   "z": 77,
   "scale": 1.2,
   "rotation": 0
  },
  {
   "id": "centre-banner-poles",
   "item": "banner-poles",
   "region": "centre",
   "x": -56,
   "z": 77,
   "scale": 1.2,
   "rotation": 0
  },
  {
   "id": "centre-sakura-grove",
   "item": "sakura-grove",
   "region": "centre",
   "x": -90,
   "z": -29,
   "scale": 1.2,
   "rotation": 0
  }
 ]
});
export const WORLD_CATALOGUE = SHARED_WORLD_DESIGN.catalogue;
export const WORLD_PLACEMENTS = SHARED_WORLD_DESIGN.placements;
export const catalogueById = (id: string) => WORLD_CATALOGUE.find(i => i.id === id) || null;
export const placementsForRegion = (region: string) => WORLD_PLACEMENTS.filter(p => p.region === region);
export const placementsForItem = (item: string) => WORLD_PLACEMENTS.filter(p => p.item === item);
export function validateSharedWorldDesign() {
  const ids = new Set(WORLD_CATALOGUE.map(i => i.id)); const errors: string[] = [];
  if (ids.size !== WORLD_CATALOGUE.length) errors.push('duplicate catalogue id');
  const pids = new Set<string>();
  for (const p of WORLD_PLACEMENTS) {
    if (pids.has(p.id)) errors.push('duplicate placement ' + p.id); pids.add(p.id);
    if (!ids.has(p.item)) errors.push('unknown item ' + p.item);
    if (Math.hypot(p.x, p.z) > SHARED_WORLD_DESIGN.radius) errors.push('outside disc ' + p.id);
    if (p.region === 'cipher') errors.push('cipher region');
  }
  for (const r of ['centre','wind','water','earth','fire','dark'])
    if (!placementsForRegion(r).length) errors.push('empty region ' + r);
  return { ok: errors.length === 0, errors };
}
