// Hand-rolled localisation core (no new dependency).
//
// en-GB is the source locale and the only complete catalogue. es/fr/de/pt/ja
// are *skeleton* catalogues: core UI chrome (menu, settings, HUD labels,
// results) is translated, everything else falls back to en-GB string by
// string. That fallback is deliberate and visible in docs/LOCALISATION.md —
// a missing key never renders blank or as a raw key in a shipped locale,
// because translate() walks locale -> en-GB -> key.
//
// Canon note: nothing here adds a selectable domain. The four Sleeve domains
// stay Wind/Water/Earth/Fire (see DOMAIN_LIST in game/canon.ts); Cipher is a
// person/identity, never a domain, in every locale.

export type LocaleCode = 'en-GB' | 'es' | 'fr' | 'de' | 'pt' | 'ja';

export const DEFAULT_LOCALE: LocaleCode = 'en-GB';

export const enGB = {
  'app.title': 'The 5 Sleeves Game',
  'app.skip': 'Skip to game controls',
  'app.loading': 'Loading…',
  'app.canvasLabel': '3D game view. Use the on-screen controls and menus; keyboard shortcuts are listed in Settings.',
  'app.mainLabel': 'The 5 Sleeves game',
  'app.photo': '◉ PHOTO (P)',
  'app.photoLabel': 'Open photo mode',
  'app.languageChanged': 'Language changed to {language}.',
  'app.modeChanged': '{mode} screen.',
  'mode.menu': 'Main menu',
  'mode.story': 'Open World Story',
  'mode.fighting': 'Fighting Minigame',
  'mode.arena': 'Arena Ladder',
  'mode.bossRush': 'Boss Rush',
  'mode.raid': 'Boss Raid',
  'mode.customizer': 'Character Studio',

  'common.close': 'Close',
  'common.backToMenu': 'Back to menu',
  'common.mainMenu': 'Main Menu',
  'common.menu': 'Menu',
  'common.settings': 'Settings',
  'common.achievements': 'Achievements',
  'common.daily': 'Daily',
  'common.codex': 'Codex',
  'common.tutorial': 'Tutorial',
  'common.records': 'Records & Replays',
  'common.wardrobe': 'Wardrobe',
  'common.guildFriends': 'Guild & Friends',
  'common.marketplace': 'Marketplace',
  'common.homeBase': 'Home Base',
  'common.newGamePlus': 'New Game+',
  'common.exportSave': 'Export save',
  'common.importSave': 'Import save',
  'common.importSaveLabel': 'Choose a 5 Sleeves save file to import',
  'common.audioOn': 'Audio On',
  'common.audioMuted': 'Audio Muted',
  'common.mute': 'Mute audio',
  'common.unmute': 'Unmute audio',
  'common.musicPlayer': 'Guild Music Player',
  'common.locked': 'Locked',
  'common.unlocked': 'Unlocked',
  'common.cleared': 'Cleared',
  'common.on': 'On',
  'common.off': 'Off',

  'title.kicker': 'Book One · A World Divided · Five Powers Awaken',
  'title.subtitle': 'One world. Two eras. Your story begins here.',
  'title.actions': 'Title screen actions',
  'title.chooseMode': 'Choose Mode',
  'title.resume': 'Resume Story',
  'title.resumeNone': 'No story save on this device yet — Choose Mode to begin.',
  'title.howToPlay': 'How to Play',
  'title.hint': 'Touch, mouse, WASD / arrow keys or controller D-pad + A. Start button also begins.',
  'title.watchShowcase': 'Watch Showcase',
  'title.showcase': 'Showcase',
  'title.showcaseCuts': 'Showcase cuts',
  'title.showcaseDataSaver': 'Data Saver is on. This cut is {size} — play it anyway?',
  'title.showcasePlayAnyway': 'Play Anyway',
  'title.showcaseFailed': 'That showcase cut could not be loaded on this device. Pick another cut or close and play.',
  'title.showcaseHint': 'Esc or controller B closes. Cuts have no audio track.',
  'pause.kicker': 'Field Pause · System Access',
  'pause.title': 'Paused',
  'pause.sessionPaused': 'Session paused',
  'pause.resume': 'Resume',
  'pause.storyScene': 'Story Scene',
  'pause.quitToMenu': 'Exit to Main Menu',
  'pause.quitToTitle': 'Exit to Title Screen',
  'pause.quitMenuConfirm': 'Exit to the main menu? This live match/run ends unrecorded; story progress is saved first.',
  'pause.quitTitleConfirm': 'Exit to the title screen? This live match/run ends unrecorded; story progress is saved first.',
  'pause.keepPlaying': 'Keep Playing',
  'pause.hint': 'Esc, B / Circle or Start resumes. WASD / arrows / D-pad move, Enter / A confirms. Home / Guide opens Quick Settings.',
  'settings.touchLayout': 'Touch Layout',
  'settings.touchScale': 'Touch button size',
  'settings.touchOpacity': 'Touch opacity',
  'settings.touchLeftHanded': 'Left-handed layout (stick right, buttons left)',
  'menu.kicker': '2036 Post-Collapse • Rebind Sector 01',
  'menu.assetsReady': '3D Asset Library Ready',
  'menu.assetsLoading': 'Loading 3D Settlement & Towers…',
  'menu.badge': '3D Open World + Side Minigames',
  'menu.title': 'THE 5 SLEEVES GAME',
  'menu.intro': 'Explore Sector 01 in 3rd/1st-person 3D Open World as the main game, or drop into the 3D Fighting side minigames (Arcade Duels, Arena Ladder, Boss Rush, Boss Raid).',
  'menu.storyTag': 'Main Game · 3D Open World',
  'menu.story': 'Open World Story',
  'menu.storyDesc': '3rd/1st-person 3D exploration and parkour, four elemental towers linked by the Spirit tower, Supply Shop, quests, and Tower Warden boss. Guns are a thing of the past (cheat-only).',
  'menu.fightingTag': 'Arena Duel · 3D Fighter',
  'menu.fighting': 'Arena Duel vs CPU',
  'menu.fightingDesc': 'Playable 3D fighter: Ajaye vs CPU (Kael/Dark boss included), rounds, timer and nonlethal yield results — Ajaye never kills.',
  'menu.arenaTag': 'Minigame · Ranked',
  'menu.arena': 'Arena Ladder',
  'menu.arenaDesc': '8 ranked rungs inside the 3D fighting minigame with modifiers & ladder points.',
  'menu.bossRushTag': 'Minigame · Timed',
  'menu.bossRush': 'Boss Rush',
  'menu.bossRushDesc': 'Eight escalating fighting-minigame bosses back to back on one run clock.',
  'menu.raidTag': 'Minigame · Raid',
  'menu.raid': 'Boss Raid',
  'menu.raidDesc': 'Multi-phase boss gauntlet in the 3D fighting minigame with temporary Raid-only squad tactics.',
  'menu.studioTag': 'Custom Build',
  'menu.studio': 'Character Studio',
  'menu.studioDesc': 'Mix bodies, hairstyles, weapons, and Sleeve domains from the 3D library and deploy directly.',

  'settings.panelTitle': 'Settings, achievements, daily challenge and codex',
  'settings.sections': 'Panel sections',
  'settings.closePanel': 'Close panel',
  'settings.gameplay': 'Gameplay',
  'settings.difficulty': 'Difficulty',
  'settings.difficultyDefault': '(default)',
  'settings.accessibilityAudio': 'Accessibility & Audio',
  'settings.language': 'Language',
  'settings.languageHelp': 'Core menus, settings, HUD labels and results are translated; story text and long descriptions fall back to English (UK) until translated. Saved on this device.',
  'settings.textSize': 'Text size',
  'settings.textNormal': 'Normal',
  'settings.textLarge': 'Large',
  'settings.textExtraLarge': 'Extra large',
  'settings.highContrast': 'High contrast',
  'settings.reducedMotion': 'Reduced motion',
  'settings.autoSystem': 'Auto (system)',
  'settings.musicVolume': 'Music volume',
  'settings.contextBgm': 'Context BGM (menu / story / arena)',
  'settings.sfxVolume': 'Sound effects volume',
  'settings.muteAll': 'Mute all audio',
  'settings.cameraSensitivity': 'Camera sensitivity',
  'settings.screenShake': 'Screen shake (off when reduced motion is on)',
  'settings.savedNote': 'Settings save automatically on this device. Keyboard: B shop, M map, T skills, P photo, Esc close.',
  'settings.reset': 'Reset settings',
  'settings.achievementsCount': 'Achievements ({unlocked}/{total})',
  'settings.dailyTitle': 'Daily Challenge — {date} (UTC)',

  'hud.health': 'HEALTH',
  'hud.healthOf': '{name} health',
  'hud.sleeve': 'SLEEVE ({domain})',
  'hud.stamina': 'STAMINA',
  'hud.level': 'LVL {level}',
  'hud.shards': '{count} Shards',
  'hud.shards.one': '{count} Shard',
  'hud.shards.other': '{count} Shards',
  'hud.questChain': 'Book One quest chain, {completed} of {total} complete',
  'hud.questProgress': 'Quest chain progress',
  'hud.bossHealth': '{name} health: {hp} of {maxHp}',
  'hud.lowHealth': 'Low health',
  'hud.shop': 'Shop [B]',
  'hud.map': 'Map [M]',
  'hud.skills': 'Skills [T]',
  'hud.settingsSave': 'Settings and Save',
  'hud.wins': 'Wins: {wins}/2',
  'hud.wins.one': 'Wins: {wins}/2',
  'hud.wins.other': 'Wins: {wins}/2',
  'hud.round': 'ROUND {round}',
  'hud.stage': 'STG {stage}/{total}',
  'hud.rung': 'RUNG {stage}/{total}',
  'hud.boss': 'BOSS {stage}/{total}',
  'hud.phase': 'PHASE {stage}/{total}',
  'hud.raidTime': 'Raid time {time}, phase {boss} of {total}',
  'hud.dojo': 'DOJO',
  'hud.superReady': 'SUPER READY',
  'hud.combo': '{count} HIT COMBO!',
  'hud.combo.one': '{count} HIT COMBO!',
  'hud.combo.other': '{count} HIT COMBO!',
  'hud.runTime': 'Boss Rush run time {time}, boss {boss} of {total}',
  'hud.run': 'Run {time}',
  'hud.timer': '{seconds} seconds remaining',
  'hud.energyOf': '{name} energy',

  'results.rematch': 'Rematch',
  'results.restartRun': 'Restart Run',
  'results.nextRung': 'Next Rung',
  'results.ladder': 'Ladder',
  'results.points': '+{points} pts',
  'results.champion': '🏆 SLEEVEBOUND CHAMPION — LADDER CLEARED!',
  'results.rungCleared': 'RUNG CLEARED — RANK: {rank}',
  'results.pointsBanked': 'LADDER POINTS BANKED',
  'results.rushCleared': 'RUSH CLEARED IN {time} — RESULTS INCOMING',
  'results.bossDown': 'BOSS {boss} DOWN AT {time} — NEXT BOSS INCOMING',
  'results.runOver': 'RUN OVER AT BOSS {boss}/{total} — {time}',
  'results.bossRushKicker': 'Guild Boss Rush • Results',
  'results.runResults': 'Run results',
  'results.rank': 'Rank {rank}',
  'results.bestRank': 'Best rank {rank}',
  'results.raidCleared': 'RAID CLEARED IN {time} — RESULTS INCOMING',
  'results.phaseDown': 'PHASE {boss} DOWN AT {time} — NEXT PHASE INCOMING',
  'results.raidWipe': 'RAID WIPE AT PHASE {boss}/{total} — {time}',
  'results.restartRaid': 'Restart Raid',
} as const;

export type MessageKey = keyof typeof enGB;
export type Messages = Partial<Record<MessageKey, string>>;

const es: Messages = {
  'app.skip': 'Saltar a los controles del juego', 'app.loading': 'Cargando…',
  'app.canvasLabel': 'Vista del juego en 3D. Usa los controles y menús en pantalla; los atajos de teclado están en Ajustes.',
  'app.photoLabel': 'Abrir modo foto', 'app.languageChanged': 'Idioma cambiado a {language}.', 'app.modeChanged': 'Pantalla de {mode}.',
  'mode.menu': 'Menú principal', 'mode.story': 'Historia', 'mode.fighting': 'Lucha', 'mode.arena': 'Escalera de la arena', 'mode.bossRush': 'Asalto a jefes', 'mode.customizer': 'Estudio de personaje',
  'common.close': 'Cerrar', 'common.backToMenu': 'Volver al menú', 'common.mainMenu': 'Menú principal', 'common.menu': 'Menú',
  'common.settings': 'Ajustes', 'common.achievements': 'Logros', 'common.daily': 'Diario', 'common.codex': 'Códice',
  'common.tutorial': 'Tutorial', 'common.records': 'Récords y repeticiones', 'common.wardrobe': 'Vestuario',
  'common.exportSave': 'Exportar partida', 'common.importSave': 'Importar partida',
  'common.audioOn': 'Audio activado', 'common.audioMuted': 'Audio silenciado', 'common.mute': 'Silenciar audio', 'common.unmute': 'Activar audio',
  'common.locked': 'Bloqueado', 'common.unlocked': 'Desbloqueado', 'common.cleared': 'Superado', 'common.on': 'Activado', 'common.off': 'Desactivado',
  'menu.assetsReady': 'Biblioteca de recursos 3D lista', 'menu.assetsLoading': 'Cargando asentamiento y torres 3D…',
  'menu.badge': 'Un juego 3D • Cinco modos',
  'menu.intro': 'Juega como Ajaye en el asentamiento de 2036, domina la carrera por paredes y las Mangas elementales, entra en la arena de lucha 3D o crea un agente personalizado con la biblioteca 3D.',
  'menu.storyTag': 'Un jugador', 'menu.story': 'Modo historia',
  'menu.storyDesc': 'Exploración en 3.ª/1.ª/2.5D, carrera por paredes, 4 pilonos elementales, tienda de suministros y el jefe Guardián de la Torre.',
  'menu.fightingTag': 'Arena 3D', 'menu.fighting': 'Modo lucha',
  'menu.fightingDesc': 'Duelos 3D contra la IA o local para 2 jugadores, con combos y especiales de Manga.',
  'menu.arenaTag': 'Escalera clasificatoria', 'menu.arena': 'Escalera de la arena',
  'menu.arenaDesc': '8 peldaños con modificadores reales: rivales más pesados, IA más precisa y relojes más cortos.',
  'menu.bossRushTag': 'Carrera contrarreloj', 'menu.bossRush': 'Asalto a jefes',
  'menu.bossRushDesc': 'Ocho jefes cada vez más duros, seguidos y con un solo reloj: si pierdes, la carrera termina.',
  'menu.studioTag': 'Creación personalizada', 'menu.studio': 'Estudio de personaje',
  'menu.studioDesc': 'Combina cuerpos, peinados, armas y dominios de Manga de la biblioteca 3D y despliega al instante.',
  'settings.panelTitle': 'Ajustes, logros, desafío diario y códice', 'settings.sections': 'Secciones del panel', 'settings.closePanel': 'Cerrar panel',
  'settings.gameplay': 'Jugabilidad', 'settings.difficulty': 'Dificultad', 'settings.difficultyDefault': '(predeterminado)',
  'settings.accessibilityAudio': 'Accesibilidad y audio', 'settings.language': 'Idioma',
  'settings.languageHelp': 'Los menús, ajustes, etiquetas del HUD y resultados principales están traducidos; el texto de la historia vuelve al inglés (Reino Unido) hasta traducirse. Se guarda en este dispositivo.',
  'settings.textSize': 'Tamaño del texto', 'settings.textNormal': 'Normal', 'settings.textLarge': 'Grande', 'settings.textExtraLarge': 'Extragrande',
  'settings.highContrast': 'Contraste alto', 'settings.reducedMotion': 'Movimiento reducido', 'settings.autoSystem': 'Automático (sistema)',
  'settings.musicVolume': 'Volumen de la música', 'settings.contextBgm': 'Música según contexto (menú / historia / arena)',
  'settings.sfxVolume': 'Volumen de efectos de sonido', 'settings.muteAll': 'Silenciar todo el audio',
  'settings.cameraSensitivity': 'Sensibilidad de la cámara', 'settings.screenShake': 'Sacudida de pantalla (desactivada con movimiento reducido)',
  'settings.savedNote': 'Los ajustes se guardan automáticamente en este dispositivo. Teclado: B tienda, M mapa, T habilidades, P foto, Esc cerrar.',
  'settings.reset': 'Restablecer ajustes', 'settings.achievementsCount': 'Logros ({unlocked}/{total})', 'settings.dailyTitle': 'Desafío diario — {date} (UTC)',
  'hud.health': 'SALUD', 'hud.healthOf': 'Salud de {name}', 'hud.sleeve': 'MANGA ({domain})', 'hud.stamina': 'RESISTENCIA',
  'hud.level': 'NIV {level}', 'hud.shards.one': '{count} fragmento', 'hud.shards.other': '{count} fragmentos',
  'hud.questChain': 'Cadena de misiones del Libro Uno, {completed} de {total} completadas', 'hud.questProgress': 'Progreso de la cadena de misiones',
  'hud.bossHealth': 'Salud de {name}: {hp} de {maxHp}', 'hud.lowHealth': 'Salud baja',
  'hud.shop': 'Tienda [B]', 'hud.map': 'Mapa [M]', 'hud.skills': 'Habilidades [T]', 'hud.settingsSave': 'Ajustes y guardar',
  'hud.wins.one': 'Victorias: {wins}/2', 'hud.wins.other': 'Victorias: {wins}/2', 'hud.round': 'RONDA {round}',
  'hud.rung': 'PELDAÑO {stage}/{total}', 'hud.boss': 'JEFE {stage}/{total}', 'hud.superReady': 'SÚPER LISTO',
  'hud.combo.one': '¡COMBO DE {count} GOLPE!', 'hud.combo.other': '¡COMBO DE {count} GOLPES!',
  'hud.runTime': 'Tiempo del asalto a jefes {time}, jefe {boss} de {total}', 'hud.run': 'Carrera {time}',
  'hud.timer': 'Quedan {seconds} segundos', 'hud.energyOf': 'Energía de {name}',
  'results.rematch': 'Revancha', 'results.restartRun': 'Reiniciar carrera', 'results.nextRung': 'Siguiente peldaño', 'results.ladder': 'Escalera',
  'results.points': '+{points} pts', 'results.champion': '🏆 CAMPEÓN SLEEVEBOUND — ¡ESCALERA SUPERADA!',
  'results.rungCleared': 'PELDAÑO SUPERADO — RANGO: {rank}', 'results.pointsBanked': 'PUNTOS DE ESCALERA GUARDADOS',
  'results.rushCleared': 'ASALTO SUPERADO EN {time} — RESULTADOS EN CAMINO',
  'results.bossDown': 'JEFE {boss} DERROTADO EN {time} — SIGUIENTE JEFE EN CAMINO',
  'results.runOver': 'CARRERA TERMINADA EN EL JEFE {boss}/{total} — {time}',
  'results.bossRushKicker': 'Asalto a jefes del Gremio • Resultados', 'results.runResults': 'Resultados de la carrera',
  'results.rank': 'Rango {rank}', 'results.bestRank': 'Mejor rango {rank}',
};

const fr: Messages = {
  'app.skip': 'Aller aux commandes du jeu', 'app.loading': 'Chargement…',
  'app.canvasLabel': 'Vue du jeu en 3D. Utilisez les commandes et menus à l’écran ; les raccourcis clavier sont dans les Réglages.',
  'app.photoLabel': 'Ouvrir le mode photo', 'app.languageChanged': 'Langue changée : {language}.', 'app.modeChanged': 'Écran {mode}.',
  'mode.menu': 'Menu principal', 'mode.story': 'Histoire', 'mode.fighting': 'Combat', 'mode.arena': 'Échelle de l’arène', 'mode.bossRush': 'Ruée de boss', 'mode.customizer': 'Studio de personnage',
  'common.close': 'Fermer', 'common.backToMenu': 'Retour au menu', 'common.mainMenu': 'Menu principal', 'common.menu': 'Menu',
  'common.settings': 'Réglages', 'common.achievements': 'Succès', 'common.daily': 'Quotidien', 'common.codex': 'Codex',
  'common.tutorial': 'Tutoriel', 'common.records': 'Records et rediffusions', 'common.wardrobe': 'Garde-robe',
  'common.exportSave': 'Exporter la sauvegarde', 'common.importSave': 'Importer une sauvegarde',
  'common.audioOn': 'Audio activé', 'common.audioMuted': 'Audio coupé', 'common.mute': 'Couper l’audio', 'common.unmute': 'Réactiver l’audio',
  'common.locked': 'Verrouillé', 'common.unlocked': 'Déverrouillé', 'common.cleared': 'Terminé', 'common.on': 'Activé', 'common.off': 'Désactivé',
  'menu.assetsReady': 'Bibliothèque 3D prête', 'menu.assetsLoading': 'Chargement du campement et des tours 3D…',
  'menu.badge': 'Un jeu 3D • Cinq modes',
  'menu.intro': 'Incarnez Ajaye dans le campement de 2036, maîtrisez la course murale et les Manches élémentaires, entrez dans l’arène de combat 3D ou créez un agent personnalisé depuis la bibliothèque 3D.',
  'menu.storyTag': 'Solo', 'menu.story': 'Mode histoire',
  'menu.storyDesc': 'Exploration 3e/1re/2.5D, course murale, 4 pylônes élémentaires, boutique et boss Gardien de la Tour.',
  'menu.fightingTag': 'Arène 3D', 'menu.fighting': 'Mode combat',
  'menu.fightingDesc': 'Duels 3D contre l’IA ou en local à 2, avec combos et spéciaux de Manche.',
  'menu.arenaTag': 'Échelle classée', 'menu.arena': 'Échelle de l’arène',
  'menu.arenaDesc': '8 échelons avec de vrais modificateurs — adversaires plus lourds, IA plus vive, temps plus courts.',
  'menu.bossRushTag': 'Course chronométrée', 'menu.bossRush': 'Ruée de boss',
  'menu.bossRushDesc': 'Huit boss de plus en plus forts à la suite, un seul chrono — une défaite et la course s’arrête.',
  'menu.studioTag': 'Création libre', 'menu.studio': 'Studio de personnage',
  'menu.studioDesc': 'Mélangez corps, coiffures, armes et domaines de Manche de la bibliothèque 3D, puis déployez-vous.',
  'settings.panelTitle': 'Réglages, succès, défi quotidien et codex', 'settings.sections': 'Sections du panneau', 'settings.closePanel': 'Fermer le panneau',
  'settings.gameplay': 'Jeu', 'settings.difficulty': 'Difficulté', 'settings.difficultyDefault': '(par défaut)',
  'settings.accessibilityAudio': 'Accessibilité et audio', 'settings.language': 'Langue',
  'settings.languageHelp': 'Les menus, réglages, libellés du HUD et résultats principaux sont traduits ; le texte de l’histoire reste en anglais (Royaume-Uni) jusqu’à traduction. Enregistré sur cet appareil.',
  'settings.textSize': 'Taille du texte', 'settings.textNormal': 'Normale', 'settings.textLarge': 'Grande', 'settings.textExtraLarge': 'Très grande',
  'settings.highContrast': 'Contraste élevé', 'settings.reducedMotion': 'Mouvement réduit', 'settings.autoSystem': 'Auto (système)',
  'settings.musicVolume': 'Volume de la musique', 'settings.contextBgm': 'Musique selon le contexte (menu / histoire / arène)',
  'settings.sfxVolume': 'Volume des effets sonores', 'settings.muteAll': 'Couper tout l’audio',
  'settings.cameraSensitivity': 'Sensibilité de la caméra', 'settings.screenShake': 'Tremblement d’écran (coupé si mouvement réduit)',
  'settings.savedNote': 'Les réglages sont enregistrés automatiquement sur cet appareil. Clavier : B boutique, M carte, T compétences, P photo, Échap fermer.',
  'settings.reset': 'Réinitialiser les réglages', 'settings.achievementsCount': 'Succès ({unlocked}/{total})', 'settings.dailyTitle': 'Défi quotidien — {date} (UTC)',
  'hud.health': 'SANTÉ', 'hud.healthOf': 'Santé de {name}', 'hud.sleeve': 'MANCHE ({domain})', 'hud.stamina': 'ENDURANCE',
  'hud.level': 'NIV {level}', 'hud.shards.one': '{count} éclat', 'hud.shards.other': '{count} éclats',
  'hud.questChain': 'Chaîne de quêtes du Livre Un, {completed} sur {total} terminées', 'hud.questProgress': 'Progression de la chaîne de quêtes',
  'hud.bossHealth': 'Santé de {name} : {hp} sur {maxHp}', 'hud.lowHealth': 'Santé faible',
  'hud.shop': 'Boutique [B]', 'hud.map': 'Carte [M]', 'hud.skills': 'Compétences [T]', 'hud.settingsSave': 'Réglages et sauvegarde',
  'hud.wins.one': 'Victoires : {wins}/2', 'hud.wins.other': 'Victoires : {wins}/2', 'hud.round': 'MANCHE {round}',
  'hud.rung': 'ÉCHELON {stage}/{total}', 'hud.boss': 'BOSS {stage}/{total}', 'hud.superReady': 'SUPER PRÊT',
  'hud.combo.one': 'COMBO DE {count} COUP !', 'hud.combo.other': 'COMBO DE {count} COUPS !',
  'hud.runTime': 'Temps de ruée de boss {time}, boss {boss} sur {total}', 'hud.run': 'Course {time}',
  'hud.timer': '{seconds} secondes restantes', 'hud.energyOf': 'Énergie de {name}',
  'results.rematch': 'Revanche', 'results.restartRun': 'Recommencer la course', 'results.nextRung': 'Échelon suivant', 'results.ladder': 'Échelle',
  'results.points': '+{points} pts', 'results.champion': '🏆 CHAMPION SLEEVEBOUND — ÉCHELLE TERMINÉE !',
  'results.rungCleared': 'ÉCHELON TERMINÉ — RANG : {rank}', 'results.pointsBanked': 'POINTS D’ÉCHELLE ENREGISTRÉS',
  'results.rushCleared': 'RUÉE TERMINÉE EN {time} — RÉSULTATS EN COURS',
  'results.bossDown': 'BOSS {boss} VAINCU EN {time} — BOSS SUIVANT EN APPROCHE',
  'results.runOver': 'COURSE TERMINÉE AU BOSS {boss}/{total} — {time}',
  'results.bossRushKicker': 'Ruée de boss de la Guilde • Résultats', 'results.runResults': 'Résultats de la course',
  'results.rank': 'Rang {rank}', 'results.bestRank': 'Meilleur rang {rank}',
};

const de: Messages = {
  'app.skip': 'Zu den Spielsteuerungen springen', 'app.loading': 'Lädt…',
  'app.canvasLabel': '3D-Spielansicht. Nutze die Bildschirmsteuerung und Menüs; Tastaturkürzel stehen in den Einstellungen.',
  'app.photoLabel': 'Fotomodus öffnen', 'app.languageChanged': 'Sprache gewechselt zu {language}.', 'app.modeChanged': '{mode}-Bildschirm.',
  'mode.menu': 'Hauptmenü', 'mode.story': 'Story', 'mode.fighting': 'Kampf', 'mode.arena': 'Arena-Leiter', 'mode.bossRush': 'Boss-Rush', 'mode.customizer': 'Charakterstudio',
  'common.close': 'Schließen', 'common.backToMenu': 'Zurück zum Menü', 'common.mainMenu': 'Hauptmenü', 'common.menu': 'Menü',
  'common.settings': 'Einstellungen', 'common.achievements': 'Erfolge', 'common.daily': 'Täglich', 'common.codex': 'Kodex',
  'common.tutorial': 'Tutorial', 'common.records': 'Rekorde & Wiederholungen', 'common.wardrobe': 'Garderobe',
  'common.exportSave': 'Spielstand exportieren', 'common.importSave': 'Spielstand importieren',
  'common.audioOn': 'Audio an', 'common.audioMuted': 'Audio stumm', 'common.mute': 'Audio stummschalten', 'common.unmute': 'Audio einschalten',
  'common.locked': 'Gesperrt', 'common.unlocked': 'Freigeschaltet', 'common.cleared': 'Geschafft', 'common.on': 'An', 'common.off': 'Aus',
  'menu.assetsReady': '3D-Asset-Bibliothek bereit', 'menu.assetsLoading': '3D-Siedlung & Türme laden…',
  'menu.badge': 'Ein 3D-Spiel • Fünf Modi',
  'menu.intro': 'Spiele als Ajaye in der Siedlung von 2036, meistere Wandlauf und die Elementar-Ärmel, betritt die 3D-Kampfarena oder erstelle einen eigenen Agenten aus der 3D-Bibliothek.',
  'menu.storyTag': 'Einzelspieler', 'menu.story': 'Story-Modus',
  'menu.storyDesc': 'Erkundung in 3rd/1st/2.5D, Wandlauf, 4 Elementarpylonen, Versorgungsshop und der Turmwächter-Boss.',
  'menu.fightingTag': '3D-Arena', 'menu.fighting': 'Kampfmodus',
  'menu.fightingDesc': '3D-Duelle gegen KI oder lokal zu zweit, mit Combos und Ärmel-Specials.',
  'menu.arenaTag': 'Rang-Leiter', 'menu.arena': 'Arena-Leiter',
  'menu.arenaDesc': '8 Rangstufen mit echten Modifikatoren — schwerere Gegner, schärfere KI, kürzere Uhren.',
  'menu.bossRushTag': 'Zeitlauf', 'menu.bossRush': 'Boss-Rush',
  'menu.bossRushDesc': 'Acht immer stärkere Bosse hintereinander auf einer Laufuhr — eine Niederlage beendet den Lauf.',
  'menu.studioTag': 'Eigener Bau', 'menu.studio': 'Charakterstudio',
  'menu.studioDesc': 'Mische Körper, Frisuren, Waffen und Ärmel-Domänen aus der 3D-Bibliothek und ziehe direkt los.',
  'settings.panelTitle': 'Einstellungen, Erfolge, Tagesherausforderung und Kodex', 'settings.sections': 'Panel-Bereiche', 'settings.closePanel': 'Panel schließen',
  'settings.gameplay': 'Gameplay', 'settings.difficulty': 'Schwierigkeit', 'settings.difficultyDefault': '(Standard)',
  'settings.accessibilityAudio': 'Barrierefreiheit & Audio', 'settings.language': 'Sprache',
  'settings.languageHelp': 'Hauptmenüs, Einstellungen, HUD-Beschriftungen und Ergebnisse sind übersetzt; Story-Text fällt bis zur Übersetzung auf Englisch (UK) zurück. Auf diesem Gerät gespeichert.',
  'settings.textSize': 'Textgröße', 'settings.textNormal': 'Normal', 'settings.textLarge': 'Groß', 'settings.textExtraLarge': 'Extra groß',
  'settings.highContrast': 'Hoher Kontrast', 'settings.reducedMotion': 'Reduzierte Bewegung', 'settings.autoSystem': 'Auto (System)',
  'settings.musicVolume': 'Musiklautstärke', 'settings.contextBgm': 'Kontextmusik (Menü / Story / Arena)',
  'settings.sfxVolume': 'Lautstärke der Soundeffekte', 'settings.muteAll': 'Gesamtes Audio stummschalten',
  'settings.cameraSensitivity': 'Kameraempfindlichkeit', 'settings.screenShake': 'Bildschirmwackeln (aus bei reduzierter Bewegung)',
  'settings.savedNote': 'Einstellungen werden automatisch auf diesem Gerät gespeichert. Tastatur: B Shop, M Karte, T Fähigkeiten, P Foto, Esc schließen.',
  'settings.reset': 'Einstellungen zurücksetzen', 'settings.achievementsCount': 'Erfolge ({unlocked}/{total})', 'settings.dailyTitle': 'Tagesherausforderung — {date} (UTC)',
  'hud.health': 'GESUNDHEIT', 'hud.healthOf': 'Gesundheit von {name}', 'hud.sleeve': 'ÄRMEL ({domain})', 'hud.stamina': 'AUSDAUER',
  'hud.level': 'STUFE {level}', 'hud.shards.one': '{count} Splitter', 'hud.shards.other': '{count} Splitter',
  'hud.questChain': 'Questkette Buch Eins, {completed} von {total} abgeschlossen', 'hud.questProgress': 'Fortschritt der Questkette',
  'hud.bossHealth': 'Gesundheit von {name}: {hp} von {maxHp}', 'hud.lowHealth': 'Wenig Gesundheit',
  'hud.shop': 'Shop [B]', 'hud.map': 'Karte [M]', 'hud.skills': 'Fähigkeiten [T]', 'hud.settingsSave': 'Einstellungen und Speichern',
  'hud.wins.one': 'Siege: {wins}/2', 'hud.wins.other': 'Siege: {wins}/2', 'hud.round': 'RUNDE {round}',
  'hud.rung': 'STUFE {stage}/{total}', 'hud.boss': 'BOSS {stage}/{total}', 'hud.superReady': 'SUPER BEREIT',
  'hud.combo.one': '{count} TREFFER-COMBO!', 'hud.combo.other': '{count} TREFFER-COMBO!',
  'hud.runTime': 'Boss-Rush-Laufzeit {time}, Boss {boss} von {total}', 'hud.run': 'Lauf {time}',
  'hud.timer': 'Noch {seconds} Sekunden', 'hud.energyOf': 'Energie von {name}',
  'results.rematch': 'Rückkampf', 'results.restartRun': 'Lauf neu starten', 'results.nextRung': 'Nächste Stufe', 'results.ladder': 'Leiter',
  'results.points': '+{points} Pkt.', 'results.champion': '🏆 SLEEVEBOUND-CHAMPION — LEITER GESCHAFFT!',
  'results.rungCleared': 'STUFE GESCHAFFT — RANG: {rank}', 'results.pointsBanked': 'LEITERPUNKTE GESICHERT',
  'results.rushCleared': 'RUSH IN {time} GESCHAFFT — ERGEBNISSE FOLGEN',
  'results.bossDown': 'BOSS {boss} BEI {time} BESIEGT — NÄCHSTER BOSS KOMMT',
  'results.runOver': 'LAUF VORBEI BEI BOSS {boss}/{total} — {time}',
  'results.bossRushKicker': 'Gilden-Boss-Rush • Ergebnisse', 'results.runResults': 'Laufergebnisse',
  'results.rank': 'Rang {rank}', 'results.bestRank': 'Bester Rang {rank}',
};

const pt: Messages = {
  'app.skip': 'Saltar para os controlos do jogo', 'app.loading': 'A carregar…',
  'app.canvasLabel': 'Vista do jogo em 3D. Usa os controlos e menus no ecrã; os atalhos de teclado estão nas Definições.',
  'app.photoLabel': 'Abrir modo foto', 'app.languageChanged': 'Idioma alterado para {language}.', 'app.modeChanged': 'Ecrã de {mode}.',
  'mode.menu': 'Menu principal', 'mode.story': 'História', 'mode.fighting': 'Luta', 'mode.arena': 'Escada da arena', 'mode.bossRush': 'Corrida de chefes', 'mode.customizer': 'Estúdio de personagem',
  'common.close': 'Fechar', 'common.backToMenu': 'Voltar ao menu', 'common.mainMenu': 'Menu principal', 'common.menu': 'Menu',
  'common.settings': 'Definições', 'common.achievements': 'Conquistas', 'common.daily': 'Diário', 'common.codex': 'Códice',
  'common.tutorial': 'Tutorial', 'common.records': 'Recordes e repetições', 'common.wardrobe': 'Guarda-roupa',
  'common.exportSave': 'Exportar gravação', 'common.importSave': 'Importar gravação',
  'common.audioOn': 'Áudio ligado', 'common.audioMuted': 'Áudio silenciado', 'common.mute': 'Silenciar áudio', 'common.unmute': 'Ligar áudio',
  'common.locked': 'Bloqueado', 'common.unlocked': 'Desbloqueado', 'common.cleared': 'Concluído', 'common.on': 'Ligado', 'common.off': 'Desligado',
  'menu.assetsReady': 'Biblioteca de recursos 3D pronta', 'menu.assetsLoading': 'A carregar povoamento e torres 3D…',
  'menu.badge': 'Um jogo 3D • Cinco modos',
  'menu.intro': 'Joga como Ajaye no povoamento de 2036, domina a corrida nas paredes e as Mangas elementais, entra na arena de luta 3D ou cria um agente personalizado a partir da biblioteca 3D.',
  'menu.storyTag': 'Um jogador', 'menu.story': 'Modo história',
  'menu.storyDesc': 'Exploração em 3.ª/1.ª/2.5D, corrida nas paredes, 4 pilones elementais, loja de suprimentos e o chefe Guardião da Torre.',
  'menu.fightingTag': 'Arena 3D', 'menu.fighting': 'Modo luta',
  'menu.fightingDesc': 'Duelos 3D contra a IA ou local para 2 jogadores, com combos e especiais de Manga.',
  'menu.arenaTag': 'Escada classificativa', 'menu.arena': 'Escada da arena',
  'menu.arenaDesc': '8 degraus com modificadores reais — adversários mais pesados, IA mais precisa, relógios mais curtos.',
  'menu.bossRushTag': 'Corrida cronometrada', 'menu.bossRush': 'Corrida de chefes',
  'menu.bossRushDesc': 'Oito chefes cada vez mais fortes seguidos, com um só relógio — perder termina a corrida.',
  'menu.studioTag': 'Criação personalizada', 'menu.studio': 'Estúdio de personagem',
  'menu.studioDesc': 'Combina corpos, penteados, armas e domínios de Manga da biblioteca 3D e entra em ação.',
  'settings.panelTitle': 'Definições, conquistas, desafio diário e códice', 'settings.sections': 'Secções do painel', 'settings.closePanel': 'Fechar painel',
  'settings.gameplay': 'Jogabilidade', 'settings.difficulty': 'Dificuldade', 'settings.difficultyDefault': '(predefinido)',
  'settings.accessibilityAudio': 'Acessibilidade e áudio', 'settings.language': 'Idioma',
  'settings.languageHelp': 'Menus principais, definições, etiquetas do HUD e resultados estão traduzidos; o texto da história volta ao inglês (Reino Unido) até ser traduzido. Guardado neste dispositivo.',
  'settings.textSize': 'Tamanho do texto', 'settings.textNormal': 'Normal', 'settings.textLarge': 'Grande', 'settings.textExtraLarge': 'Extragrande',
  'settings.highContrast': 'Contraste elevado', 'settings.reducedMotion': 'Movimento reduzido', 'settings.autoSystem': 'Automático (sistema)',
  'settings.musicVolume': 'Volume da música', 'settings.contextBgm': 'Música por contexto (menu / história / arena)',
  'settings.sfxVolume': 'Volume dos efeitos sonoros', 'settings.muteAll': 'Silenciar todo o áudio',
  'settings.cameraSensitivity': 'Sensibilidade da câmara', 'settings.screenShake': 'Tremor de ecrã (desligado com movimento reduzido)',
  'settings.savedNote': 'As definições são guardadas automaticamente neste dispositivo. Teclado: B loja, M mapa, T habilidades, P foto, Esc fechar.',
  'settings.reset': 'Repor definições', 'settings.achievementsCount': 'Conquistas ({unlocked}/{total})', 'settings.dailyTitle': 'Desafio diário — {date} (UTC)',
  'hud.health': 'SAÚDE', 'hud.healthOf': 'Saúde de {name}', 'hud.sleeve': 'MANGA ({domain})', 'hud.stamina': 'RESISTÊNCIA',
  'hud.level': 'NÍV {level}', 'hud.shards.one': '{count} fragmento', 'hud.shards.other': '{count} fragmentos',
  'hud.questChain': 'Cadeia de missões do Livro Um, {completed} de {total} concluídas', 'hud.questProgress': 'Progresso da cadeia de missões',
  'hud.bossHealth': 'Saúde de {name}: {hp} de {maxHp}', 'hud.lowHealth': 'Saúde baixa',
  'hud.shop': 'Loja [B]', 'hud.map': 'Mapa [M]', 'hud.skills': 'Habilidades [T]', 'hud.settingsSave': 'Definições e guardar',
  'hud.wins.one': 'Vitórias: {wins}/2', 'hud.wins.other': 'Vitórias: {wins}/2', 'hud.round': 'RONDA {round}',
  'hud.rung': 'DEGRAU {stage}/{total}', 'hud.boss': 'CHEFE {stage}/{total}', 'hud.superReady': 'SUPER PRONTO',
  'hud.combo.one': 'COMBO DE {count} GOLPE!', 'hud.combo.other': 'COMBO DE {count} GOLPES!',
  'hud.runTime': 'Tempo da corrida de chefes {time}, chefe {boss} de {total}', 'hud.run': 'Corrida {time}',
  'hud.timer': 'Restam {seconds} segundos', 'hud.energyOf': 'Energia de {name}',
  'results.rematch': 'Desforra', 'results.restartRun': 'Reiniciar corrida', 'results.nextRung': 'Degrau seguinte', 'results.ladder': 'Escada',
  'results.points': '+{points} pts', 'results.champion': '🏆 CAMPEÃO SLEEVEBOUND — ESCADA CONCLUÍDA!',
  'results.rungCleared': 'DEGRAU CONCLUÍDO — CLASSIFICAÇÃO: {rank}', 'results.pointsBanked': 'PONTOS DA ESCADA GUARDADOS',
  'results.rushCleared': 'CORRIDA CONCLUÍDA EM {time} — RESULTADOS A CAMINHO',
  'results.bossDown': 'CHEFE {boss} DERROTADO EM {time} — PRÓXIMO CHEFE A CAMINHO',
  'results.runOver': 'CORRIDA TERMINADA NO CHEFE {boss}/{total} — {time}',
  'results.bossRushKicker': 'Corrida de chefes da Guilda • Resultados', 'results.runResults': 'Resultados da corrida',
  'results.rank': 'Classificação {rank}', 'results.bestRank': 'Melhor classificação {rank}',
};

const ja: Messages = {
  'app.skip': 'ゲーム操作へスキップ', 'app.loading': '読み込み中…',
  'app.canvasLabel': '3Dゲーム画面。画面上の操作とメニューを使ってください。キーボードショートカットは設定にあります。',
  'app.photoLabel': 'フォトモードを開く', 'app.languageChanged': '言語を{language}に変更しました。', 'app.modeChanged': '{mode}画面。',
  'mode.menu': 'メインメニュー', 'mode.story': 'ストーリー', 'mode.fighting': '格闘', 'mode.arena': 'アリーナラダー', 'mode.bossRush': 'ボスラッシュ', 'mode.customizer': 'キャラクタースタジオ',
  'common.close': '閉じる', 'common.backToMenu': 'メニューに戻る', 'common.mainMenu': 'メインメニュー', 'common.menu': 'メニュー',
  'common.settings': '設定', 'common.achievements': '実績', 'common.daily': 'デイリー', 'common.codex': 'コーデックス',
  'common.tutorial': 'チュートリアル', 'common.records': '記録とリプレイ', 'common.wardrobe': 'ワードローブ',
  'common.exportSave': 'セーブを書き出す', 'common.importSave': 'セーブを読み込む',
  'common.audioOn': '音声オン', 'common.audioMuted': '音声ミュート', 'common.mute': '音声をミュート', 'common.unmute': 'ミュート解除',
  'common.locked': 'ロック中', 'common.unlocked': '解除済み', 'common.cleared': 'クリア済み', 'common.on': 'オン', 'common.off': 'オフ',
  'menu.assetsReady': '3Dアセットライブラリ準備完了', 'menu.assetsLoading': '3D集落と塔を読み込み中…',
  'menu.badge': '1つの3Dゲーム • 5つのモード',
  'menu.intro': '2036年の集落でアジャイとして壁走りと元素スリーブを極め、3D格闘アリーナへ入るか、3Dライブラリでカスタム隊員を作ろう。',
  'menu.storyTag': 'シングルプレイ', 'menu.story': 'ストーリーモード',
  'menu.storyDesc': '3人称／1人称／2.5D探索、壁走り、4つの元素パイロン、補給ショップ、塔の番人ボス。',
  'menu.fightingTag': '3Dアリーナ', 'menu.fighting': '格闘モード',
  'menu.fightingDesc': 'AI戦またはローカル2Pの3D対戦。コンボとスリーブ必殺技付き。',
  'menu.arenaTag': 'ランク制ラダー', 'menu.arena': 'アリーナラダー',
  'menu.arenaDesc': '本物の補正付き8段階 — 重い相手、鋭いAI、短い制限時間。',
  'menu.bossRushTag': 'タイムアタック', 'menu.bossRush': 'ボスラッシュ',
  'menu.bossRushDesc': '強くなる8体のボスを1つの時計で連戦 — 負けたらラン終了。',
  'menu.studioTag': 'カスタムビルド', 'menu.studio': 'キャラクタースタジオ',
  'menu.studioDesc': '3Dライブラリの体、髪型、武器、スリーブ領域を組み合わせてすぐ出撃。',
  'settings.panelTitle': '設定、実績、デイリーチャレンジ、コーデックス', 'settings.sections': 'パネルのセクション', 'settings.closePanel': 'パネルを閉じる',
  'settings.gameplay': 'ゲームプレイ', 'settings.difficulty': '難易度', 'settings.difficultyDefault': '（既定）',
  'settings.accessibilityAudio': 'アクセシビリティと音声', 'settings.language': '言語',
  'settings.languageHelp': '主要メニュー、設定、HUDラベル、結果は翻訳済みです。ストーリー文は翻訳されるまで英語（UK）にフォールバックします。この端末に保存されます。',
  'settings.textSize': '文字サイズ', 'settings.textNormal': '標準', 'settings.textLarge': '大', 'settings.textExtraLarge': '特大',
  'settings.highContrast': 'ハイコントラスト', 'settings.reducedMotion': '動きを減らす', 'settings.autoSystem': '自動（システム）',
  'settings.musicVolume': '音楽の音量', 'settings.contextBgm': '場面別BGM（メニュー／ストーリー／アリーナ）',
  'settings.sfxVolume': '効果音の音量', 'settings.muteAll': 'すべての音声をミュート',
  'settings.cameraSensitivity': 'カメラ感度', 'settings.screenShake': '画面の揺れ（動きを減らすとオフ）',
  'settings.savedNote': '設定はこの端末に自動保存されます。キー：B ショップ、M マップ、T スキル、P フォト、Esc 閉じる。',
  'settings.reset': '設定をリセット', 'settings.achievementsCount': '実績（{unlocked}/{total}）', 'settings.dailyTitle': 'デイリーチャレンジ — {date}（UTC）',
  'hud.health': '体力', 'hud.healthOf': '{name}の体力', 'hud.sleeve': 'スリーブ（{domain}）', 'hud.stamina': 'スタミナ',
  'hud.level': 'LV {level}', 'hud.shards.other': '欠片 {count}',
  'hud.questChain': '第1巻クエストチェーン、{total}件中{completed}件完了', 'hud.questProgress': 'クエストチェーンの進行',
  'hud.bossHealth': '{name}の体力：{maxHp}中{hp}', 'hud.lowHealth': '体力低下',
  'hud.shop': 'ショップ [B]', 'hud.map': 'マップ [M]', 'hud.skills': 'スキル [T]', 'hud.settingsSave': '設定とセーブ',
  'hud.wins.other': '勝利：{wins}/2', 'hud.round': 'ラウンド {round}',
  'hud.rung': '段階 {stage}/{total}', 'hud.boss': 'ボス {stage}/{total}', 'hud.superReady': 'スーパー準備完了',
  'hud.combo.other': '{count}ヒットコンボ！',
  'hud.runTime': 'ボスラッシュ時間 {time}、ボス{total}体中{boss}体目', 'hud.run': 'ラン {time}',
  'hud.timer': '残り{seconds}秒', 'hud.energyOf': '{name}のエネルギー',
  'results.rematch': '再戦', 'results.restartRun': 'ランを再開', 'results.nextRung': '次の段階', 'results.ladder': 'ラダー',
  'results.points': '+{points} pts', 'results.champion': '🏆 スリーブバウンド王者 — ラダークリア！',
  'results.rungCleared': '段階クリア — ランク：{rank}', 'results.pointsBanked': 'ラダーポイント獲得',
  'results.rushCleared': '{time}でラッシュクリア — 結果表示中',
  'results.bossDown': 'ボス{boss}を{time}で撃破 — 次のボス接近中',
  'results.runOver': 'ボス{boss}/{total}でラン終了 — {time}',
  'results.bossRushKicker': 'ギルド・ボスラッシュ • 結果', 'results.runResults': 'ラン結果',
  'results.rank': 'ランク {rank}', 'results.bestRank': '最高ランク {rank}',
};

export interface LocaleInfo {
  code: LocaleCode;
  /** Name in the locale itself, for the selector (never translated away). */
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  messages: Messages;
  /** True only for the source locale; skeletons fall back per-key. */
  complete: boolean;
}

export const LOCALE_REGISTRY: Record<LocaleCode, LocaleInfo> = {
  'en-GB': { code: 'en-GB', nativeName: 'English (UK)', englishName: 'English (UK)', dir: 'ltr', messages: enGB, complete: true },
  es: { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', messages: es, complete: false },
  fr: { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', messages: fr, complete: false },
  de: { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', messages: de, complete: false },
  pt: { code: 'pt', nativeName: 'Português', englishName: 'Portuguese', dir: 'ltr', messages: pt, complete: false },
  ja: { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', messages: ja, complete: false },
};

export const LOCALES: LocaleInfo[] = Object.values(LOCALE_REGISTRY);

export function isLocaleCode(value: unknown): value is LocaleCode {
  return typeof value === 'string' && value in LOCALE_REGISTRY;
}

/**
 * Resolve any BCP-47-ish input ('fr-CA', 'PT_br', navigator.languages, …)
 * to a shipped locale. English variants land on en-GB (the source locale);
 * anything unknown lands on en-GB too rather than guessing.
 */
export function resolveLocale(input?: string | readonly string[] | null): LocaleCode {
  const candidates = Array.isArray(input) ? input : input ? [input] : [];
  for (const raw of candidates) {
    if (!raw) continue;
    const tag = raw.trim().replace(/_/g, '-');
    const exact = LOCALES.find((l) => l.code.toLowerCase() === tag.toLowerCase());
    if (exact) return exact.code;
    const base = tag.split('-')[0].toLowerCase();
    if (base === 'en') return 'en-GB';
    const byBase = LOCALES.find((l) => l.code.split('-')[0].toLowerCase() === base);
    if (byBase) return byBase.code;
  }
  return DEFAULT_LOCALE;
}

export type MessageParams = Record<string, string | number | Date>;

function formatParam(locale: LocaleCode, value: string | number | Date): string {
  if (typeof value === 'number') return formatNumber(locale, value);
  if (value instanceof Date) return formatDate(locale, value);
  return value;
}

/**
 * Translate `key` for `locale` with `{name}` interpolation.
 * Fallback chain: locale catalogue -> en-GB -> the key itself.
 * Pluralisation: when params.count is a number, `key.<category>` (via
 * Intl.PluralRules for the *target* locale) then `key.other` are tried
 * before the bare key, in each catalogue along the fallback chain.
 * A missing interpolation param is left as `{name}` so it is visible in
 * testing instead of silently blank.
 */
export function translate(locale: LocaleCode, key: MessageKey, params?: MessageParams): string {
  const catalogues = locale === DEFAULT_LOCALE
    ? [LOCALE_REGISTRY[DEFAULT_LOCALE].messages]
    : [LOCALE_REGISTRY[locale].messages, LOCALE_REGISTRY[DEFAULT_LOCALE].messages];
  const variants: string[] = [];
  if (params && typeof params.count === 'number') {
    try {
      variants.push(`${key}.${new Intl.PluralRules(locale).select(params.count)}`);
    } catch { /* very old engine: fall through to .other */ }
    variants.push(`${key}.other`);
  }
  variants.push(key);
  let template: string | undefined;
  for (const catalogue of catalogues) {
    for (const variant of variants) {
      const hit = (catalogue as Record<string, string | undefined>)[variant];
      if (hit) { template = hit; break; }
    }
    if (template) break;
  }
  if (!template) return key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? formatParam(locale, params[name]) : whole);
}

/** Fraction of source keys present in a locale's own catalogue (0..1). */
export function localeCoverage(locale: LocaleCode): number {
  const total = Object.keys(enGB).length;
  const present = Object.keys(LOCALE_REGISTRY[locale].messages).length;
  return total === 0 ? 1 : present / total;
}

// --- Intl formatting helpers (all locale-aware, no hand-rolled grouping) ---

export function formatNumber(locale: LocaleCode, value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/** `value` is a fraction: 0.8 -> "80%" (en-GB) / "80 %" (fr). */
export function formatPercent(locale: LocaleCode, value: number): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(value);
}

export function formatDate(locale: LocaleCode, date: Date, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, options ?? { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function formatList(locale: LocaleCode, items: readonly string[]): string {
  try {
    return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
}

/** Whole seconds with a localised unit, e.g. "90 seconds" / "90 Sekunden". */
export function formatSeconds(locale: LocaleCode, seconds: number): string {
  return new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', unitDisplay: 'long' }).format(seconds);
}
