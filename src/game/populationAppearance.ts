// Platinum 2026-12-16 00:59 GMT: locked appearances + explicitly female
// NPCs/operatives; do not default the world/cast/operators to male.
// Colour canon (00:52 decision 7): Water blue, Fire red, Wind green,
// Earth amber/brown (recommended, pending platinum confirm), Dark
// black/red (Kael only). Ajaye's Sleeve is BLUE until Cipher appears;
// Cipher is white/purple with blue holographs + green hacker text.
// Ella: design-sheet options pending platinum approval (decision 10A)
// -- appearance is deliberately null here; do not invent a final Ella.
// Voice profiles are descriptor ids only; generated voice audio is the
// voice slice's work. No generated images; sprite/palette tokens only.
export const ELEMENT_COLOURS = Object.freeze({
 "wind": {
  "colourName": "green",
  "hex": "#22c55e"
 },
 "water": {
  "colourName": "blue",
  "hex": "#2563eb"
 },
 "earth": {
  "colourName": "amber/brown (recommended, pending confirm)",
  "hex": "#b45309"
 },
 "fire": {
  "colourName": "red",
  "hex": "#dc2626"
 },
 "dark": {
  "colourName": "black/red",
  "hex": "#111111",
  "accentHex": "#c1272d",
  "holder": "kael",
  "selectable": false
 },
 "spirit": {
  "colourName": "undecided",
  "hex": null,
  "note": "fifth tower/element (decision 12); colour not yet decided"
 }
});
export const LOCKED_APPEARANCES = Object.freeze({
 "ajaye": {
  "name": "Ajaye",
  "presentation": "masculine",
  "pronouns": "he/him",
  "age": 16,
  "tokens": [
   "teen",
   "voluminous curly brown hair",
   "warm chestnut highlights",
   "blue eyes",
   "freckles",
   "dark hood/scarf",
   "charcoal layered scavenger clothing",
   "utility vest",
   "pouches",
   "rugged boots"
  ],
  "sleeve": {
   "side": "left forearm only",
   "colourBeforeCipher": "blue",
   "hex": "#2563eb",
   "holder": "ajaye",
   "selectable": false
  },
  "palette": {
   "main": "#2b2f36",
   "accent": "#2563eb",
   "hair": "#2b1912",
   "hairHighlight": "#7d4d31"
  }
 },
 "korb": {
  "name": "Korb",
  "presentation": "masculine",
  "pronouns": "he/him",
  "tokens": [
   "young, close in age to Ajaye",
   "lean/agile",
   "lighter hair and light practical clothing vs Ajaye",
   "green scarf",
   "sideways grin",
   "expressive eyebrows"
  ],
  "element": "wind",
  "sleeve": {
   "colourName": "emerald green / wind-silver",
   "hex": "#22c55e"
  },
  "palette": {
   "main": "#234a46",
   "accent": "#22c55e"
  }
 },
 "kael": {
  "name": "Kael",
  "presentation": "masculine",
  "pronouns": "he/him",
  "tokens": [
   "refined, severe, composed",
   "immaculate expensive clothing vs Ajaye's patched gear",
   "no early monstrous form"
  ],
  "element": null,
  "sleeve": {
   "colourName": "obsidian black with restrained red/black seams",
   "hex": "#111111",
   "accentHex": "#c1272d",
   "holder": "kael",
   "selectable": false
  },
  "palette": {
   "main": "#221e2b",
   "accent": "#c1272d"
  }
 },
 "sensei": {
  "name": "Sensei",
  "presentation": "masculine",
  "pronouns": "he/him",
  "tokens": [
   "long braided hair",
   "goatee",
   "layered brown gear",
   "staff",
   "disciplined, calm, protective"
  ],
  "palette": {
   "main": "#6c91a0",
   "accent": "#d9c28b",
   "trim": "#7c4e35"
  }
 },
 "cipher": {
  "name": "Cipher",
  "presentation": "feminine",
  "pronouns": "she/her",
  "tokens": [
   "Black woman, warm brown skin",
   "long neat dark braids",
   "dark-brown eyes",
   "metallic rectangular earrings",
   "delicate chain necklace",
   "understated dark top",
   "recognisable human face in projection"
  ],
  "sleeve": {
   "colourName": "white/purple",
   "hex": "#f5f2ff",
   "accentHex": "#7b4fd0",
   "holographHex": "#35b6ff",
   "hackerTextHex": "#39ff6a",
   "holder": "ajaye",
   "selectable": false
  },
  "palette": {
   "main": "#f5f2ff",
   "accent": "#7b4fd0",
   "holograph": "#35b6ff",
   "hackerText": "#39ff6a"
  }
 },
 "ella": {
  "name": "Ella",
  "presentation": "feminine",
  "pronouns": "she/her",
  "status": "design-options-pending-approval",
  "appearance": null,
  "tokens": [],
  "note": "Decision 10A design-sheet options pending; do not invent final face/hair/costume/Sleeve arm."
 }
});
export const NAMED_WOMEN = Object.freeze({
 "ella": {
  "name": "Ella",
  "presentation": "feminine",
  "pronouns": "she/her",
  "role": "Tide/Water ally, protective of her coastal community",
  "element": "water",
  "status": "design-options-pending-approval",
  "appearance": null,
  "note": "Decision 10A options pending; donor game text is not a final design. Do not invent face/hair/costume/Sleeve arm."
 },
 "alexis": {
  "name": "Alexis",
  "presentation": "feminine",
  "pronouns": "she/her",
  "role": null,
  "element": null,
  "status": "design-options-pending-approval",
  "appearance": null,
  "note": "Named by platinum 2026-12-16 as one of four named women. No character Alexis found in canon/assets searched; the only Alexis in-tree is the Cards & Puzzles repo owner -- do NOT assume they are the same person. Role/design/element are options for platinum approval, not invented final."
 },
 "mother": {
  "name": "Mother",
  "presentation": "feminine",
  "pronouns": "she/her",
  "role": "Ajaye's mother; perceptive, caring, practical, emotionally grounding",
  "element": null,
  "status": "candidate-master-unconfirmed",
  "appearance": "donor profile: 43, long flowing dark-brown hair, layered green/teal clothing with rust-orange patterned shawl/wrap, practical belt",
  "note": "Inspect PA-0028 (Father and Mother sheet) vs PA-0042 (mother design.jpg) and select one approved master; do not blend."
 },
 "christina": {
  "name": "Christina",
  "alsoKnownAs": "Aunty Christina",
  "presentation": "feminine",
  "pronouns": "she/her",
  "role": "expert consultant (recorded/relay): identifies symbol beneath a tower mark; Book 3 consult, Book 5 relay support; brisk, diagnostic",
  "element": null,
  "status": "design-options-pending-approval",
  "appearance": null,
  "note": "Canon: named-but-undefined person; no invented biography/location/design in outline/scripts. Options for platinum approval."
 },
 "cipher": {
  "name": "Cipher",
  "presentation": "feminine",
  "pronouns": "she/her",
  "role": "female-presenting spirit-AI, exclusively bonded to Ajaye (separate from the four named women)",
  "element": null,
  "status": "locked",
  "appearance": "white/purple; Black woman, warm brown skin, long neat dark braids, dark-brown eyes; blue holographs, green hacker text"
 }
});
export const POPULATION_ROSTER = Object.freeze([
 {
  "id": "mara-vane",
  "name": "Mara Vane",
  "presentation": "feminine",
  "pronouns": "she/her",
  "element": "wind",
  "role": "Wind scout-leader",
  "tokens": [
   "long dark ponytail",
   "athletic build",
   "green scarf"
  ],
  "voiceProfile": "feminine-1"
 },
 {
  "id": "elian-reed",
  "name": "Elian Reed",
  "presentation": "masculine",
  "pronouns": "he/him",
  "element": "wind",
  "role": "sailwright",
  "tokens": [
   "tousled crop",
   "lean build"
  ],
  "voiceProfile": "masculine-1"
 },
 {
  "id": "ines-tide",
  "name": "Ines Marlow",
  "presentation": "feminine",
  "pronouns": "she/her",
  "element": "water",
  "role": "settlement medic",
  "tokens": [
   "braided rows",
   "sturdy build",
   "blue medic sash"
  ],
  "voiceProfile": "feminine-2"
 },
 {
  "id": "corin-ash",
  "name": "Corin Ash",
  "presentation": "masculine",
  "pronouns": "he/him",
  "element": "water",
  "role": "ferrymaster",
  "tokens": [
   "close crop",
   "broad build"
  ],
  "voiceProfile": "masculine-2"
 },
 {
  "id": "petra-loam",
  "name": "Petra Loam",
  "presentation": "feminine",
  "pronouns": "she/her",
  "element": "earth",
  "role": "earthworks engineer",
  "tokens": [
   "hair bun",
   "strong build",
   "amber tool belt"
  ],
  "voiceProfile": "feminine-1"
 },
 {
  "id": "aldo-stone",
  "name": "Aldo Stone",
  "presentation": "masculine",
  "pronouns": "he/him",
  "element": "earth",
  "role": "quarry foreman",
  "tokens": [
   "shaved head",
   "broad build"
  ],
  "voiceProfile": "masculine-1"
 },
 {
  "id": "sera-cinder",
  "name": "Sera Cinder",
  "presentation": "feminine",
  "pronouns": "she/her",
  "element": "fire",
  "role": "fire warden",
  "tokens": [
   "long layered hair",
   "athletic build",
   "red warden coat"
  ],
  "voiceProfile": "feminine-2"
 },
 {
  "id": "dario-ember",
  "name": "Dario Ember",
  "presentation": "masculine",
  "pronouns": "he/him",
  "element": "fire",
  "role": "smith",
  "tokens": [
   "curly fade",
   "sturdy build"
  ],
  "voiceProfile": "masculine-2"
 },
 {
  "id": "june-aural",
  "name": "June Aural",
  "presentation": "feminine",
  "pronouns": "she/her",
  "element": null,
  "role": "archive keeper",
  "tokens": [
   "layered locs",
   "soft build"
  ],
  "voiceProfile": "feminine-1"
 },
 {
  "id": "felix-hale",
  "name": "Felix Hale",
  "presentation": "masculine",
  "pronouns": "he/him",
  "element": null,
  "role": "settlement teacher",
  "tokens": [
   "side part",
   "lean build"
  ],
  "voiceProfile": "masculine-1"
 },
 {
  "id": "rowan-quill",
  "name": "Rowan Quill",
  "presentation": "neutral",
  "pronouns": "they/them",
  "element": null,
  "role": "quartermaster",
  "tokens": [
   "topknot",
   "lean build"
  ],
  "voiceProfile": "neutral-1"
 },
 {
  "id": "vale-orr",
  "name": "Vale Orr",
  "presentation": "neutral",
  "pronouns": "they/them",
  "element": null,
  "role": "surveyor",
  "tokens": [
   "swept undercut",
   "athletic build"
  ],
  "voiceProfile": "neutral-2"
 }
]);
export const CUSTOM_CHARACTER_OPTIONS = Object.freeze({
 "presentation": [
  {
   "id": "feminine",
   "label": "Feminine"
  },
  {
   "id": "masculine",
   "label": "Masculine"
  },
  {
   "id": "neutral",
   "label": "Neutral"
  }
 ],
 "pronouns": [
  {
   "id": "she/her",
   "label": "She/her"
  },
  {
   "id": "he/him",
   "label": "He/him"
  },
  {
   "id": "they/them",
   "label": "They/them"
  }
 ],
 "body": [
  {
   "id": "feminine-athletic",
   "label": "Feminine athletic"
  },
  {
   "id": "feminine-soft",
   "label": "Feminine soft"
  },
  {
   "id": "masculine-athletic",
   "label": "Masculine athletic"
  },
  {
   "id": "masculine-broad",
   "label": "Masculine broad"
  },
  {
   "id": "neutral-lean",
   "label": "Neutral lean"
  },
  {
   "id": "neutral-sturdy",
   "label": "Neutral sturdy"
  }
 ],
 "hair": [
  {
   "id": "long-layered",
   "label": "Long layered"
  },
  {
   "id": "braids",
   "label": "Braids"
  },
  {
   "id": "ponytail",
   "label": "Ponytail"
  },
  {
   "id": "bun",
   "label": "Bun"
  },
  {
   "id": "locs",
   "label": "Locs"
  },
  {
   "id": "curls",
   "label": "Curls"
  },
  {
   "id": "tousled",
   "label": "Tousled"
  },
  {
   "id": "crop",
   "label": "Close crop"
  },
  {
   "id": "shaved",
   "label": "Shaved"
  }
 ],
 "voiceProfile": [
  {
   "id": "feminine-1",
   "label": "Feminine voice 1"
  },
  {
   "id": "feminine-2",
   "label": "Feminine voice 2"
  },
  {
   "id": "masculine-1",
   "label": "Masculine voice 1"
  },
  {
   "id": "masculine-2",
   "label": "Masculine voice 2"
  },
  {
   "id": "neutral-1",
   "label": "Neutral voice 1"
  },
  {
   "id": "neutral-2",
   "label": "Neutral voice 2"
  },
  {
   "id": "silent",
   "label": "Silent"
  }
 ],
 "element": [
  {
   "id": "wind",
   "label": "Wind (green)"
  },
  {
   "id": "water",
   "label": "Water (blue)"
  },
  {
   "id": "earth",
   "label": "Earth (amber/brown)"
  },
  {
   "id": "fire",
   "label": "Fire (red)"
  }
 ]
});
export function populationCounts(roster: readonly { presentation: string }[] = POPULATION_ROSTER) {
  const counts = { feminine: 0, masculine: 0, neutral: 0, total: roster.length };
  for (const person of roster) if (person.presentation === 'feminine' || person.presentation === 'masculine' || person.presentation === 'neutral') counts[person.presentation] += 1;
  return counts;
}
export function isValidCustomCharacter(choice: Record<string, string | undefined> = {}) {
  return Object.entries(CUSTOM_CHARACTER_OPTIONS).every(([slot, options]) =>
    choice[slot] === undefined || options.some((option) => option.id === choice[slot]));
}
export function sanitiseCustomCharacter(choice: Record<string, string | undefined> = {}) {
  const defaults = { presentation: 'neutral', pronouns: 'they/them', body: 'neutral-lean', hair: 'tousled', voiceProfile: 'neutral-1', element: 'wind' };
  const out: Record<string, string> = { ...defaults };
  for (const [slot, options] of Object.entries(CUSTOM_CHARACTER_OPTIONS)) {
    const value = choice[slot];
    if (value !== undefined && options.some((option) => option.id === value)) out[slot] = value;
  }
  return out;
}
