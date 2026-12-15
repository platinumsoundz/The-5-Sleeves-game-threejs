// Ported from The-5-Sleeves-3D src/character-customization-data.js and
// src/operative-appearance.js (port slice 1: profiles/customization).
// Engine-independent catalogue and validation for Next Era cosmetic
// customization: 14 slots, 63 options, 6 palettes, 5 appearance presets.
// Cosmetics only — wardrobe items grant no combat stats (see gear contract
// at the bottom). Ids are unchanged from the donor so saves stay compatible.

export type CustomizationSlot =
  | 'skinTone' | 'eyeColour' | 'faceShape' | 'hair' | 'headwear' | 'upper'
  | 'outerwear' | 'lower' | 'footwear' | 'gloves' | 'armour' | 'facialHair'
  | 'faceDetails' | 'accessories';

export interface CustomizationOption {
  id: string;
  label: string;
  description: string;
  /** Renderer variant key the character builder switches on. */
  variant: string;
}

export type CustomizationPaletteId =
  | 'field-slate' | 'forest-trail' | 'tide-steel'
  | 'rust-wanderer' | 'night-charcoal' | 'warm-ochre';

export interface CustomizationPalette {
  primary: number;
  secondary: number;
  accent: number;
  leather: number;
  hair: number;
  hairHighlight: number;
}

/** One chosen option id (or null for "none") per slot, plus a palette. */
export type CustomizationLoadout = Record<CustomizationSlot, string | null> & {
  palette: CustomizationPaletteId;
};

export const CUSTOMIZATION_SLOTS: readonly CustomizationSlot[] = [
  'skinTone', 'eyeColour', 'faceShape', 'hair', 'headwear', 'upper',
  'outerwear', 'lower', 'footwear', 'gloves', 'armour', 'facialHair',
  'faceDetails', 'accessories',
];

export const CHARACTER_CUSTOMIZATION_CATALOG: Readonly<
  Record<CustomizationSlot, readonly CustomizationOption[]>
> = {
  "skinTone": [
    {
      "id": "skin-warm",
      "label": "Warm",
      "description": "Warm medium skin tone",
      "variant": "skin-warm"
    },
    {
      "id": "skin-light",
      "label": "Light",
      "description": "Light warm skin tone",
      "variant": "skin-light"
    },
    {
      "id": "skin-olive",
      "label": "Olive",
      "description": "Olive undertone",
      "variant": "skin-olive"
    },
    {
      "id": "skin-deep",
      "label": "Deep",
      "description": "Deep brown skin tone",
      "variant": "skin-deep"
    }
  ],
  "eyeColour": [
    {
      "id": "eyes-blue",
      "label": "Blue",
      "description": "Blue eyes",
      "variant": "eyes-blue"
    },
    {
      "id": "eyes-green",
      "label": "Green",
      "description": "Green eyes",
      "variant": "eyes-green"
    },
    {
      "id": "eyes-brown",
      "label": "Brown",
      "description": "Brown eyes",
      "variant": "eyes-brown"
    },
    {
      "id": "eyes-hazel",
      "label": "Hazel",
      "description": "Hazel eyes",
      "variant": "eyes-hazel"
    },
    {
      "id": "eyes-grey",
      "label": "Grey",
      "description": "Grey eyes",
      "variant": "eyes-grey"
    }
  ],
  "faceShape": [
    {
      "id": "face-shape-soft",
      "label": "Soft",
      "description": "Rounded face silhouette",
      "variant": "soft"
    },
    {
      "id": "face-shape-angular",
      "label": "Angular",
      "description": "Narrower angular face silhouette",
      "variant": "angular"
    },
    {
      "id": "face-shape-broad",
      "label": "Broad",
      "description": "Wider, fuller face silhouette",
      "variant": "broad"
    }
  ],
  "hair": [
    {
      "id": "hair-curls",
      "label": "Dense curls",
      "description": "Ajaye-inspired textured curls",
      "variant": "curls"
    },
    {
      "id": "hair-tousled",
      "label": "Tousled crop",
      "description": "Loose uneven field cut",
      "variant": "tousled"
    },
    {
      "id": "hair-long",
      "label": "Long layered",
      "description": "Shoulder-length layered hair",
      "variant": "long"
    },
    {
      "id": "hair-tied",
      "label": "Tied-back",
      "description": "Practical tied-back hair",
      "variant": "tied"
    },
    {
      "id": "hair-cropped",
      "label": "Close crop",
      "description": "Short close-cut hair",
      "variant": "cropped"
    },
    {
      "id": "hair-swept",
      "label": "Swept back",
      "description": "Controlled swept silhouette",
      "variant": "swept"
    },
    {
      "id": "hair-braids",
      "label": "Braided rows",
      "description": "Tight practical braids gathered behind the head",
      "variant": "braids"
    },
    {
      "id": "hair-undercut",
      "label": "Swept undercut",
      "description": "Close sides with a textured swept top",
      "variant": "undercut"
    },
    {
      "id": "hair-topknot",
      "label": "Field topknot",
      "description": "Tied top section with a compact knot",
      "variant": "topknot"
    },
    {
      "id": "hair-curly-fade",
      "label": "Curly fade",
      "description": "Close-cut sides with dense defined curls on top",
      "variant": "curlyFade"
    },
    {
      "id": "hair-locs",
      "label": "Layered locs",
      "description": "Medium locs with individually shaped hanging sections",
      "variant": "locs"
    },
    {
      "id": "hair-side-part",
      "label": "Side part",
      "description": "Clean side part with swept layered fringe",
      "variant": "sidePart"
    }
  ],
  "headwear": [
    {
      "id": "headwrap-field",
      "label": "Field headwrap",
      "description": "Worn cloth wrap",
      "variant": "wrap"
    },
    {
      "id": "hood-trail",
      "label": "Trail hood",
      "description": "Layered cloth hood",
      "variant": "hood"
    },
    {
      "id": "goggles-brass",
      "label": "Workshop goggles",
      "description": "Raised brass-rim utility goggles",
      "variant": "goggles"
    },
    {
      "id": "mask-field",
      "label": "Field respirator",
      "description": "Compact lower-face field mask with filter details",
      "variant": "mask"
    },
    {
      "id": "band-scout",
      "label": "Scout headband",
      "description": "Layered forehead band with a centred metal insignia",
      "variant": "headband"
    }
  ],
  "upper": [
    {
      "id": "top-field-jacket",
      "label": "Field jacket",
      "description": "Layered repaired field jacket",
      "variant": "jacket"
    },
    {
      "id": "top-wrap-tunic",
      "label": "Wrap tunic",
      "description": "Cross-over cloth tunic",
      "variant": "tunic"
    },
    {
      "id": "top-high-collar",
      "label": "High collar",
      "description": "Structured high-collar top",
      "variant": "collar"
    },
    {
      "id": "top-trail-shirt",
      "label": "Trail shirt",
      "description": "Short-sleeve practical shirt",
      "variant": "shirt"
    }
  ],
  "outerwear": [
    {
      "id": "coat-long",
      "label": "Long field coat",
      "description": "Split travel coat panels",
      "variant": "coat"
    },
    {
      "id": "shawl-rust",
      "label": "Rust shawl",
      "description": "Shoulder wrap with warm patterned trim",
      "variant": "shawl"
    },
    {
      "id": "mantle-short",
      "label": "Short mantle",
      "description": "Compact shoulder mantle",
      "variant": "mantle"
    },
    {
      "id": "vest-reinforced",
      "label": "Reinforced vest",
      "description": "Padded utility vest",
      "variant": "vest"
    },
    {
      "id": "cloak-traveller",
      "label": "Traveller cloak",
      "description": "Layered hoodless travel cloak with split draped panels",
      "variant": "cloak"
    }
  ],
  "lower": [
    {
      "id": "trousers-field",
      "label": "Field trousers",
      "description": "Layered practical trousers",
      "variant": "field"
    },
    {
      "id": "trousers-reinforced",
      "label": "Reinforced trousers",
      "description": "Knee-reinforced travel trousers",
      "variant": "reinforced"
    },
    {
      "id": "wrap-leggings",
      "label": "Wrapped leggings",
      "description": "Cloth wrap lower layers",
      "variant": "wrap"
    }
  ],
  "footwear": [
    {
      "id": "boots-trail",
      "label": "Trail boots",
      "description": "Rugged high boots",
      "variant": "boots"
    },
    {
      "id": "boots-armoured",
      "label": "Reinforced boots",
      "description": "Layered shin and toe guards",
      "variant": "armoured"
    },
    {
      "id": "boots-light",
      "label": "Light field shoes",
      "description": "Flexible low-profile footwear",
      "variant": "light"
    }
  ],
  "gloves": [
    {
      "id": "gloves-wrap",
      "label": "Wrist wraps",
      "description": "Layered forearm and wrist wraps",
      "variant": "wrap"
    },
    {
      "id": "gloves-leather",
      "label": "Leather gloves",
      "description": "Practical fitted gloves",
      "variant": "leather"
    },
    {
      "id": "gloves-reinforced",
      "label": "Reinforced bracers",
      "description": "Utility forearm guards",
      "variant": "bracer"
    }
  ],
  "armour": [
    {
      "id": "armour-shoulders",
      "label": "Shoulder guards",
      "description": "Paired layered shoulder protection",
      "variant": "shoulders"
    },
    {
      "id": "armour-chest",
      "label": "Chest plate",
      "description": "Compact reinforced chest plate",
      "variant": "chest"
    },
    {
      "id": "armour-forearms",
      "label": "Forearm guards",
      "description": "Paired forearm protection",
      "variant": "forearms"
    },
    {
      "id": "armour-knees",
      "label": "Knee guards",
      "description": "Reinforced knee plates",
      "variant": "knees"
    }
  ],
  "facialHair": [
    {
      "id": "facial-stubble",
      "label": "Short stubble",
      "description": "Subtle close-cropped beard",
      "variant": "stubble"
    },
    {
      "id": "facial-goatee",
      "label": "Goatee",
      "description": "Compact chin beard",
      "variant": "goatee"
    },
    {
      "id": "facial-full-beard",
      "label": "Full beard",
      "description": "Practical full beard",
      "variant": "beard"
    },
    {
      "id": "facial-moustache",
      "label": "Moustache",
      "description": "Trimmed upper-lip moustache",
      "variant": "moustache"
    }
  ],
  "faceDetails": [
    {
      "id": "face-freckles",
      "label": "Freckles",
      "description": "Small natural freckle clusters",
      "variant": "freckles"
    },
    {
      "id": "face-warpaint",
      "label": "Field markings",
      "description": "Subtle removable field paint",
      "variant": "paint"
    },
    {
      "id": "face-scar",
      "label": "Small scar",
      "description": "A narrow cosmetic cheek scar",
      "variant": "scar"
    }
  ],
  "accessories": [
    {
      "id": "belt-utility",
      "label": "Utility belt",
      "description": "Belt pouches and buckle",
      "variant": "belt"
    },
    {
      "id": "satchel-crossbody",
      "label": "Crossbody satchel",
      "description": "Compact field satchel",
      "variant": "satchel"
    },
    {
      "id": "scarf-trail",
      "label": "Trail scarf",
      "description": "Layered neck scarf",
      "variant": "scarf"
    },
    {
      "id": "shoulder-kit",
      "label": "Shoulder kit",
      "description": "Repair and field tool harness",
      "variant": "kit"
    },
    {
      "id": "field-pack",
      "label": "Field pack",
      "description": "Compact framed travel backpack",
      "variant": "pack"
    }
  ]
};

export const CHARACTER_CUSTOMIZATION_PALETTES: Readonly<
  Record<CustomizationPaletteId, CustomizationPalette>
> = {
  "field-slate": {
    "primary": 0x252c31,
    "secondary": 0x48545b,
    "accent": 0xa58b68,
    "leather": 0x49372b,
    "hair": 0x38271f,
    "hairHighlight": 0x674633
  },
  "forest-trail": {
    "primary": 0x355a45,
    "secondary": 0x64654e,
    "accent": 0xa58b68,
    "leather": 0x604633,
    "hair": 0x493526,
    "hairHighlight": 0x795b3b
  },
  "tide-steel": {
    "primary": 0x48545b,
    "secondary": 0x315f79,
    "accent": 0x858d8d,
    "leather": 0x191b20,
    "hair": 0x252b31,
    "hairHighlight": 0x46525a
  },
  "rust-wanderer": {
    "primary": 0x604633,
    "secondary": 0x9b573b,
    "accent": 0xa58b68,
    "leather": 0x49372b,
    "hair": 0x38271f,
    "hairHighlight": 0x80513a
  },
  "night-charcoal": {
    "primary": 0x191b20,
    "secondary": 0x252c31,
    "accent": 0x852d35,
    "leather": 0x191b20,
    "hair": 0x19191c,
    "hairHighlight": 0x38353a
  },
  "warm-ochre": {
    "primary": 0x604633,
    "secondary": 0xa58b68,
    "accent": 0xb18a45,
    "leather": 0x49372b,
    "hair": 0x70462c,
    "hairHighlight": 0x9a6940
  }
};

export const CUSTOMIZATION_PALETTE_IDS = Object.keys(
  CHARACTER_CUSTOMIZATION_PALETTES,
) as CustomizationPaletteId[];

export const CHARACTER_CUSTOMIZATION_DEFAULTS: CustomizationLoadout = {
  "faceShape": "face-shape-soft",
  "hair": "hair-tousled",
  "headwear": null,
  "upper": "top-field-jacket",
  "outerwear": null,
  "lower": "trousers-field",
  "footwear": "boots-trail",
  "gloves": "gloves-wrap",
  "armour": null,
  "accessories": "belt-utility",
  "facialHair": null,
  "faceDetails": null,
  "skinTone": "skin-warm",
  "eyeColour": "eyes-blue",
  "palette": "field-slate"
};

const OPTION_SLOT: Readonly<Record<string, CustomizationSlot>> = Object.fromEntries(
  CUSTOMIZATION_SLOTS.flatMap((slot) =>
    CHARACTER_CUSTOMIZATION_CATALOG[slot].map((option) => [option.id, slot])),
);

const OPTIONS_BY_ID: Readonly<Record<string, CustomizationOption>> = Object.fromEntries(
  CUSTOMIZATION_SLOTS.flatMap((slot) =>
    CHARACTER_CUSTOMIZATION_CATALOG[slot].map((option) => [option.id, option])),
);

export function customizationOptionsForSlot(
  slot: CustomizationSlot,
): readonly CustomizationOption[] {
  return CHARACTER_CUSTOMIZATION_CATALOG[slot];
}

export function customizationOption(id: string): CustomizationOption | null {
  return OPTIONS_BY_ID[id] ?? null;
}

export function customizationSlotOf(id: string): CustomizationSlot | null {
  return OPTION_SLOT[id] ?? null;
}

export function isCustomizationPaletteId(value: unknown): value is CustomizationPaletteId {
  return typeof value === 'string'
    && Object.prototype.hasOwnProperty.call(CHARACTER_CUSTOMIZATION_PALETTES, value);
}

/**
 * Repair any input into a complete, valid loadout: unknown/wrong-slot ids
 * fall back to the slot default, an explicit null stays "none", and an
 * unknown palette falls back to the default palette.
 */
export function sanitizeCustomizationLoadout(input: unknown = {}): CustomizationLoadout {
  const source = (input && typeof input === 'object' && !Array.isArray(input))
    ? input as Record<string, unknown>
    : {};
  const out: CustomizationLoadout = { ...CHARACTER_CUSTOMIZATION_DEFAULTS };
  for (const slot of CUSTOMIZATION_SLOTS) {
    const id = source[slot];
    if (id === null) out[slot] = null;
    else if (typeof id === 'string' && OPTION_SLOT[id] === slot) out[slot] = id;
  }
  if (isCustomizationPaletteId(source.palette)) out.palette = source.palette;
  return out;
}

/** Strict check (donor semantics): present fields must be valid; absent is ok. */
export function isValidCustomizationLoadout(input: unknown): boolean {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const source = input as Record<string, unknown>;
  for (const slot of CUSTOMIZATION_SLOTS) {
    const id = source[slot];
    if (id !== undefined && id !== null
      && (typeof id !== 'string' || OPTION_SLOT[id] !== slot)) return false;
  }
  return source.palette === undefined || isCustomizationPaletteId(source.palette);
}

// --- Appearance presets (donor operative-appearance.js) ---------------------
// Neutral, non-canon cosmetic palettes for player-created Next Era operatives.

export type OperativeAppearancePresetId = 'field' | 'ember' | 'tide' | 'stone' | 'dusk';

export interface OperativeAppearancePreset {
  id: OperativeAppearancePresetId;
  label: string;
  cloth: number;
  cloth2: number;
  cloth3: number;
  hair: number;
  hairHi: number;
}

export const OPERATIVE_APPEARANCE_PRESETS: Readonly<
  Record<OperativeAppearancePresetId, OperativeAppearancePreset>
> = {
  "field": {
    "id": "field",
    "label": "FIELD STANDARD",
    "cloth": 0x2d3432,
    "cloth2": 0x46504a,
    "cloth3": 0x5b604b,
    "hair": 0x2c2623,
    "hairHi": 0x4c3b31
  },
  "ember": {
    "id": "ember",
    "label": "EMBER",
    "cloth": 0x46312b,
    "cloth2": 0x704334,
    "cloth3": 0xb06b3f,
    "hair": 0x29211e,
    "hairHi": 0x594037
  },
  "tide": {
    "id": "tide",
    "label": "TIDE",
    "cloth": 0x263b43,
    "cloth2": 0x42616b,
    "cloth3": 0x6d9b9b,
    "hair": 0x252b31,
    "hairHi": 0x46525a
  },
  "stone": {
    "id": "stone",
    "label": "STONE",
    "cloth": 0x393a38,
    "cloth2": 0x66645d,
    "cloth3": 0x9a8c70,
    "hair": 0x292725,
    "hairHi": 0x51483d
  },
  "dusk": {
    "id": "dusk",
    "label": "DUSK",
    "cloth": 0x302b3c,
    "cloth2": 0x51445f,
    "cloth3": 0x81709a,
    "hair": 0x25212c,
    "hairHi": 0x51445c
  }
};

export const OPERATIVE_APPEARANCE_PRESET_IDS = Object.keys(
  OPERATIVE_APPEARANCE_PRESETS,
) as OperativeAppearancePresetId[];

export function getOperativeAppearancePreset(
  id: string = 'field',
): OperativeAppearancePreset {
  return isOperativeAppearancePreset(id)
    ? OPERATIVE_APPEARANCE_PRESETS[id]
    : OPERATIVE_APPEARANCE_PRESETS.field;
}

export function isOperativeAppearancePreset(
  id: unknown,
): id is OperativeAppearancePresetId {
  return typeof id === 'string'
    && Object.prototype.hasOwnProperty.call(OPERATIVE_APPEARANCE_PRESETS, id);
}

// --- Future equipment progression contract ----------------------------------
// Values deliberately remain unassigned: visual wardrobe items do not grant
// combat stats until a separately balanced equipment system and authoritative
// server validation exist. (Donor character-customization-data.js, verbatim.)

export const CHARACTER_GEAR_RARITY_TIERS = [
  'common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic',
] as const;
export type CharacterGearRarityTier = typeof CHARACTER_GEAR_RARITY_TIERS[number];

export interface CharacterGearProperties {
  id: string;
  slot: CustomizationSlot;
  rarity: 'unassigned';
  attack: null;
  defense: null;
  gameplayEnabled: false;
}

export const CHARACTER_GEAR_PROPERTIES: Readonly<Record<string, CharacterGearProperties>> =
  Object.fromEntries(
    CUSTOMIZATION_SLOTS.flatMap((slot) =>
      CHARACTER_CUSTOMIZATION_CATALOG[slot].map((option) => [option.id, Object.freeze({
        id: option.id,
        slot,
        rarity: 'unassigned' as const,
        attack: null,
        defense: null,
        gameplayEnabled: false as const,
      })])),
  );

export function getCharacterGearProperties(id: string): CharacterGearProperties | null {
  return CHARACTER_GEAR_PROPERTIES[id] ?? null;
}
