// Ported from The-5-Sleeves-3D src/character-profiles.js and
// src/character-visual-reference.js (port slice 1: profiles/customization).
// Canon-grounded cast descriptions and structured visual direction
// transcribed from the supplied THE 5 SLEEVES character reference sheet.
// Measurements are canonical character heights in centimetres; model scale
// should derive from these. Biography/appearance text is donor-verbatim.
//
// Canon guards: Ajaye is 16 and his BLUE Sleeve (until Cipher appears) is on his
// left forearm only, after the Edge-Rock bond. Cipher is a non-playable
// ancient intelligence, only genuinely communicating after the first tower.

export type StoryCharacterId =
  | 'ajaye' | 'sensei' | 'mother' | 'lex' | 'korb' | 'ella'
  | 'kael' | 'oscar' | 'reegan' | 'jax' | 'cipher';

export interface StoryCharacterProfile {
  id: StoryCharacterId;
  name: string;
  role: string;
  age: number | null;
  heightCm: number | null;
  biography: string;
  appearance: string;
  debut: string;
  visualStatus: string;
  /** Story cast are authored identities, never player profile identities. */
  playable: false;
}

const DONOR_PROFILES: readonly Omit<StoryCharacterProfile, 'playable'>[] = [
  {
    "id": "ajaye",
    "name": "Ajaye",
    "role": "Protagonist",
    "age": 16,
    "heightCm": 168,
    "biography": "Loyal, curious, practical and technically gifted. He is trained in weapons and excels at hands-on repairs, testing and improvisation. His weakness is rushing ahead and treating people like parts of a plan; his growth is learning to listen and share responsibility.",
    "appearance": "16 years old; 168 cm (5 ft 6 in). Compact, youthful adventurer silhouette. Voluminous curly brown hair with warm chestnut highlights and loose fringe, blue eyes, freckles, dark hood/scarf, charcoal/black layered field clothing, crossed utility straps, belt pouches and rugged boots. Keep the face youthful; do not age him up. His Sleeve is BLUE on his left forearm only until Cipher appears (platinum 2026-12-16), after the Edge-Rock bond.",
    "debut": "Book One · Chapters 1–2",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built, likeness review pending"
  },
  {
    "id": "sensei",
    "name": "Father / Sensei",
    "role": "Ajaye’s father · martial-arts teacher",
    "age": 44,
    "heightCm": 180,
    "biography": "44 years old; loving, disciplined and controlled. He teaches judgement and restraint as well as combat, and may recognise fragments of an ancient symbol without understanding the full history. He teaches through action, not long explanations. Never invent a personal name.",
    "appearance": "44 years old; 180 cm (5 ft 11 in). Tall, solid, experienced build; long braided hair, strong brows, goatee. Layered brown gear with worn leather, practical belt, boots and staff. His presence is calm and protective, not bulky or monstrous.",
    "debut": "Book One · Chapter 1",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built, likeness review pending"
  },
  {
    "id": "mother",
    "name": "Mother",
    "role": "Ajaye’s mother",
    "age": 43,
    "heightCm": 165,
    "biography": "Warm, perceptive and protective without smothering him. She keeps ordinary family life and humour alive, notices what Ajaye is feeling, and worries about practical danger rather than delivering exposition.",
    "appearance": "43 years old; 165 cm (5 ft 5 in). Long, flowing dark-brown hair; warm expression. Layered green/teal clothing with rust-orange patterned shawl or outer wrap, practical belt and worn travel-ready layers. Grounded, observant and strong.",
    "debut": "Book One · Chapters 1 and 3",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built, likeness review pending"
  },
  {
    "id": "lex",
    "name": "Lex",
    "role": "Ajaye’s sister · Wayfinder",
    "age": 23,
    "heightCm": 173,
    "biography": "A capable Wayfinder whose affection appears through competition, familiar insults and protectiveness. She makes difficult choices for the people who rely on her and does not abandon her independence or the Wayfinders.",
    "appearance": "23 years old; 173 cm (5 ft 8 in). Long dark hair, capable athletic adventurer silhouette, muted olive/grey short-sleeved field layers, cross-body straps, utility belt, gloves/wrist wraps and rugged boots. Sharp, independent and protective.",
    "debut": "Book Two · Chapter 6",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built, story debut remains unchanged"
  },
  {
    "id": "korb",
    "name": "Korb",
    "role": "Wind ally",
    "age": 17,
    "heightCm": 175,
    "biography": "Agile, quick, expressive and funny. Humour shields fear and loneliness, but the story must also show when the jokes stop. His early Wind use is instinctive and uncontrolled, costs stamina and can leave him dizzy or exhausted.",
    "appearance": "17 years old; 175 cm (5 ft 9 in). Slightly taller than Ajaye, with an expressive youthful face, tousled warm-brown hair and green/earth-toned layered adventuring clothes. Emerald/green Wind Sleeve. Preserve an agile, lively silhouette; do not make him substantially shorter than Ajaye.",
    "debut": "Book One · Chapter 7",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built"
  },
  {
    "id": "ella",
    "name": "Ella",
    "role": "Tide ally",
    "age": 16,
    "heightCm": 170,
    "biography": "Capable, sharp, independent and protective of her community. Her trust and relationship with Ajaye develop through disagreement, practical kindness, training and awkward honesty; she is never reduced to a romantic prize.",
    "appearance": "16 years old; 170 cm (5 ft 7 in). Long dark hair, composed alert expression, blue/steel Tide accents and practical layered dark-blue field clothing. Sharp and independent; keep her youthful and athletic rather than ornamental.",
    "debut": "Book Two · Chapter 4",
    "visualStatus": "DESIGN OPTIONS PENDING platinum approval (2026-12-16 decision 10A); donor text above is not a final Ella design -- do not invent/ship as final"
  },
  {
    "id": "kael",
    "name": "Kael",
    "role": "Antagonist · Rust legacy",
    "age": 28,
    "heightCm": 183,
    "biography": "Refined, severe, controlled and accustomed to control. He inherits family myths and fragments of truth, not complete knowledge. His fear and desire for order help explain his choices but do not absolve him of responsibility.",
    "appearance": "28 years old; 183 cm (6 ft 0 in). Tall, lean, refined and severe. Dark hair, sharp features, black high-collar clothing with restrained red seams and dark layered equipment. Artificial obsidian Sleeve with red/black seams; avoid making him a generic armoured brute.",
    "debut": "Book One · Chapter 11",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built"
  },
  {
    "id": "oscar",
    "name": "Oscar",
    "role": "Earth ally",
    "age": 24,
    "heightCm": 178,
    "biography": "Disciplined and duty-driven. His strict exterior conceals care for his settlement; he earns his place through practical work and personal reasons, not as a convenient power-up.",
    "appearance": "24 years old; 178 cm (5 ft 10 in). Strong, grounded build, close-cropped dark hair, practical dark earth-brown layers and sturdy field gear. Earth identity is signalled through restrained warm-gold details, not glowing armour.",
    "debut": "Book Three · Chapter 4",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built"
  },
  {
    "id": "reegan",
    "name": "Reegan",
    "role": "Fire ally",
    "age": 26,
    "heightCm": 186,
    "biography": "26 years old; his anger comes from real harm done to his community. Trust develops gradually; humour can emerge later. His choices must remain rooted in the damage his people have suffered.",
    "appearance": "186 cm (6 ft 1 in). Tall, broad/athletic silhouette, tousled copper-red hair, rugged expression and worn rust/orange-brown field layers. Fire identity uses warm ember accents; avoid turning him into a caricature of rage.",
    "debut": "Book Four · Chapter 4",
    "visualStatus": "approved character sheet supplied; procedural model detail pass 1 built"
  },
  {
    "id": "jax",
    "name": "Jax",
    "role": "Later animal companion",
    "age": null,
    "heightCm": null,
    "biography": "Jax is not a starting companion. Any introduction must show how Ajaye encounters or adopts the animal and how he can care for it in a resource-scarce world. Jax must not become a convenient solution to major obstacles.",
    "appearance": "The supplied sheet includes a dog illustration beside the Cipher portrait, but does not label it as Jax. Treat the dog as an unassigned visual reference until its identity is confirmed; do not spawn Jax by default.",
    "debut": "Later story event · not part of the opening",
    "visualStatus": "possible dog reference present; identity unconfirmed"
  },
  {
    "id": "cipher",
    "name": "Cipher",
    "role": "Allied ancient intelligence",
    "age": null,
    "heightCm": null,
    "biography": "Dormant or partially dormant at the beginning, with incomplete memory, access and understanding. Before the first tower activation, foreshadow only through anomalous readings, interface reactions and brief signals; no full explanatory conversation.",
    "appearance": "Cipher (platinum 2026-12-16): white/purple presentation of a Black woman with warm brown skin, long neat dark braids, dark-brown eyes, metallic rectangular earrings and a delicate chain necklace; blue holographs, green hacker text, recognisable human face. Spirit-AI bonded to Ajaye only, not a playable faction. The early story still limits Cipher to incomplete signals.",
    "debut": "Book One · first genuine communication at the First Tower",
    "visualStatus": "approved visual direction supplied; animation/voice treatment remains open"
  }
];

export const STORY_CHARACTER_PROFILES: readonly StoryCharacterProfile[] =
  DONOR_PROFILES.map((profile) => Object.freeze({ ...profile, playable: false as const }));

export function getStoryCharacterProfile(id: string): StoryCharacterProfile | null {
  return STORY_CHARACTER_PROFILES.find((item) => item.id === id) ?? null;
}

/** Ajaye's Sleeve placement rule, for builders/UI that need it structured. */
export const AJAYE_SLEEVE_RULE = Object.freeze({
  characterId: 'ajaye',
  age: 16,
  heightCm: 168,
  sleeve: 'blue Sleeve until Cipher appears',
  side: 'left',
  placement: 'left forearm only',
  appearsAfter: 'Edge-Rock bond',
} as const);

/** Cipher availability rule: non-playable, post-first-tower only. */
export const CIPHER_PROFILE_RULE = Object.freeze({
  characterId: 'cipher',
  playable: false,
  isDomain: false,
  isFaction: false,
  genuineCommunicationAfter: 'first tower activation',
  beforeFirstTower: 'foreshadow only: anomalous readings, interface reactions, brief signals',
} as const);

export interface CharacterVisualPaletteEntry {
  name: string;
  role: string;
}

export interface CharacterVisualReferenceEntry {
  age: number | null;
  heightCm: number | null;
  eyes?: string;
  hair?: string;
  facialHair?: string;
  silhouette: string;
  clothing?: readonly string[];
  sleeve?: string;
  keyRule?: string;
}

export interface CharacterVisualReference {
  source: string;
  sourceDate: string;
  palette: readonly CharacterVisualPaletteEntry[];
  characters: Readonly<Record<StoryCharacterId, CharacterVisualReferenceEntry>>;
  modellingRules: readonly string[];
}

export const CHARACTER_VISUAL_REFERENCE: CharacterVisualReference = {
  "source": "User-supplied THE 5 SLEEVES — Character Reference Sheet",
  "sourceDate": "2026-11-06",
  "palette": [
    {
      "name": "Charcoal / Black",
      "role": "base clothing, shadows, equipment"
    },
    {
      "name": "Steel Blue / Slate",
      "role": "cool cloth and secondary layers"
    },
    {
      "name": "Earth / Brown",
      "role": "leather, belts, worn gear"
    },
    {
      "name": "Olive / Khaki",
      "role": "field clothing and utility layers"
    },
    {
      "name": "Rust / Orange",
      "role": "warm cloth, shawls and Fire identity"
    },
    {
      "name": "Cyan / Tech Blue",
      "role": "ancient technology, Cipher and restrained interface light"
    },
    {
      "name": "Warm Amber / Gold",
      "role": "Earth identity and warm metal accents"
    },
    {
      "name": "Skin Tones",
      "role": "natural, varied skin materials"
    },
    {
      "name": "Accent Colours",
      "role": "small character-specific identifiers"
    }
  ],
  "characters": {
    "ajaye": {
      "age": 16,
      "heightCm": 168,
      "eyes": "blue",
      "hair": "dense tousled dark-brown curls with loose fringe",
      "silhouette": "youthful compact adventurer",
      "clothing": [
        "charcoal layered fieldwear",
        "dark scarf",
        "crossed utility straps",
        "belt pouches",
        "rugged boots"
      ],
      "keyRule": "Cipher Sleeve is worn on left forearm only and appears only after Edge-Rock bond."
    },
    "sensei": {
      "age": 44,
      "heightCm": 180,
      "hair": "long dark hair tied or braided back",
      "facialHair": "moustache and close beard",
      "silhouette": "tall, solid, experienced martial-arts teacher",
      "clothing": [
        "charcoal layers",
        "earth-brown garments",
        "worn leather",
        "practical belt",
        "boots"
      ]
    },
    "mother": {
      "age": 43,
      "heightCm": 165,
      "hair": "long flowing dark-brown hair",
      "silhouette": "grounded and strong",
      "clothing": [
        "green and teal layers",
        "rust-orange patterned shawl or wrap",
        "practical belt"
      ]
    },
    "lex": {
      "age": 23,
      "heightCm": 173,
      "hair": "long dark hair",
      "silhouette": "capable athletic Wayfinder",
      "clothing": [
        "muted olive and grey field layers",
        "cross-body straps",
        "utility belt",
        "gloves or wrist wraps",
        "rugged boots"
      ]
    },
    "korb": {
      "age": 17,
      "heightCm": 175,
      "hair": "tousled warm-brown hair",
      "silhouette": "agile, youthful and expressive",
      "clothing": [
        "green and earth-toned adventuring layers"
      ],
      "sleeve": "emerald / green Wind"
    },
    "ella": {
      "age": 16,
      "heightCm": 170,
      "hair": "long dark hair",
      "silhouette": "alert, composed and athletic",
      "clothing": [
        "dark-blue practical field layers"
      ],
      "sleeve": "blue / steel Tide"
    },
    "kael": {
      "age": 28,
      "heightCm": 183,
      "hair": "dark hair",
      "silhouette": "tall, lean, refined and severe",
      "clothing": [
        "black high-collar layers",
        "restrained red seams",
        "dark equipment"
      ],
      "sleeve": "artificial obsidian with red / black seams"
    },
    "oscar": {
      "age": 24,
      "heightCm": 178,
      "hair": "close-cropped dark hair",
      "silhouette": "strong and grounded",
      "clothing": [
        "dark earth-brown practical layers",
        "sturdy field gear"
      ],
      "sleeve": "Earth; restrained warm-gold details"
    },
    "reegan": {
      "age": 26,
      "heightCm": 186,
      "hair": "tousled copper-red hair",
      "silhouette": "tall, broad and athletic",
      "clothing": [
        "worn rust and orange-brown field layers"
      ],
      "sleeve": "Fire; warm ember accents"
    },
    "cipher": {
      "age": null,
      "heightCm": null,
      "silhouette": "luminous cyan-blue spectral spirit / AI; non-human",
      "keyRule": "not a human companion or playable faction; early story communication remains incomplete"
    },
    "jax": {
      "age": null,
      "heightCm": null,
      "silhouette": "unconfirmed",
      "keyRule": "A dog is pictured adjacent to Cipher on the supplied sheet but is not labelled; do not assume it is Jax until confirmed."
    }
  },
  "modellingRules": [
    "Use heightCm as the source for relative character scale; do not use one generic height for the whole cast.",
    "Keep age-appropriate facial proportions and body silhouettes, especially for Ajaye, Korb and Ella.",
    "Use worn, repaired, practical clothing. Avoid generic glossy cyberpunk armour.",
    "Sleeve colours are restrained identifiers, not full-body elemental costumes.",
    "Do not create final cast models from portrait crops alone; use the full-body turnaround proportions and clothing layers.",
    "Where a character is not yet present in the playable story, keep their model/codex entry story-gated."
  ]
};

export function getCharacterVisualReference(
  id: string,
): CharacterVisualReferenceEntry | null {
  return (CHARACTER_VISUAL_REFERENCE.characters as Record<
    string, CharacterVisualReferenceEntry
  >)[id] ?? null;
}
