import {
  defaultBindings, gamepadActionForButton, sanitizeBindings,
  translateGamepadButton, type Bindings,
} from './bindings';

export type ActiveInputKind = 'touch' | 'mouse' | 'keyboard' | 'gamepad';

export type GamepadStoryAction =
  | 'jump'
  | 'interact'
  | 'melee'
  | 'cast'
  | 'blaster'
  | 'dash'
  | 'overdrive'
  | 'kick'
  | 'slam'
  | 'cover'
  | 'slide'
  | 'glide'
  | 'pause'
  | 'map'
  | 'swapWeapon'
  | 'weaponPrev'
  | 'heal'
  | 'mount'
  | 'fish';

export type GamepadFightAction =
  | 'jump'
  | 'lp'
  | 'mp'
  | 'hp'
  | 'lk'
  | 'mk'
  | 'hk'
  | 'throw'
  | 'special'
  | 'super'
  | 'launcher'
  | 'dash'
  | 'pause';

export interface GamepadFrame {
  connected: boolean;
  name: string;
  hadActivity: boolean;
  moveX: number;
  moveZ: number;
  camX: number;
  camY: number;
  sprint: boolean;
  block: boolean;
  crouch: boolean;
  storyActions: GamepadStoryAction[];
  fightActions: GamepadFightAction[];
}

function applyDeadzone(value: number | undefined, deadzone = 0.22): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const abs = Math.abs(value);
  if (abs < deadzone) return 0;
  return Math.sign(value) * ((abs - deadzone) / (1 - deadzone));
}

function buttonDown(gp: Gamepad, idx: number, threshold = 0.45): boolean {
  const btn = gp.buttons[idx];
  return Boolean(btn && (btn.pressed || btn.value >= threshold));
}

/**
 * Polls standard HTML5 Gamepad API state once per animation frame with
 * edge-triggered action detection for Story Mode, Fighting Mode, and menus.
 */
/**
 * L3 sprint latch (platinum 2026-12-17): clicking the left stick toggles
 * sprint on, clicking again (or stopping) toggles it off — holding L3
 * down while steering is awkward, so a click must be enough. Pure so the
 * check script can drive it without a pad.
 */
export function nextSprintLatch(
  latched: boolean, l3JustPressed: boolean, moving: boolean,
): boolean {
  if (!moving) return false;
  return l3JustPressed ? !latched : latched;
}

export class GamepadPoller {
  private prevButtons: boolean[] = [];
  private prevStickUp = false;
  private prevPhysical: boolean[] = [];
  private sprintLatched = false;
  private wasMoving = false;
  private bindings: Bindings = defaultBindings();

  /** Player remaps (bindings.ts); physical buttons translate to the
   * canonical button of their bound action before the fixed map below. */
  public setBindings(bindings: unknown): void {
    this.bindings = sanitizeBindings(bindings);
    this.prevButtons = [];
  }

  public poll(): GamepadFrame {
    const empty: GamepadFrame = {
      connected: false,
      name: '',
      hadActivity: false,
      moveX: 0,
      moveZ: 0,
      camX: 0,
      camY: 0,
      sprint: false,
      block: false,
      crouch: false,
      storyActions: [],
      fightActions: [],
    };
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return empty;
    }
    const pads = navigator.getGamepads();
    let gp: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const candidate = pads[i];
      if (candidate && candidate.connected) {
        gp = candidate;
        break;
      }
    }
    if (!gp) {
      this.prevButtons = [];
      this.prevPhysical = [];
      this.prevStickUp = false;
      this.sprintLatched = false;
      return empty;
    }

    const lsX = applyDeadzone(gp.axes[0]);
    const lsY = applyDeadzone(gp.axes[1]);
    const rsX = applyDeadzone(gp.axes[2]);
    const rsY = applyDeadzone(gp.axes[3]);

    const dUp = buttonDown(gp, 12);
    const dDown = buttonDown(gp, 13);
    const dLeft = buttonDown(gp, 14);
    const dRight = buttonDown(gp, 15);

    const moveX = Math.max(-1, Math.min(1, lsX !== 0 ? lsX : (dRight ? 1 : 0) - (dLeft ? 1 : 0)));
    // Story forward (+Z input) corresponds to Stick Up (axes[1] < 0).
    const moveZ = Math.max(-1, Math.min(1, lsY !== 0 ? -lsY : (dUp ? 1 : 0) - (dDown ? 1 : 0)));

    // Canonical-space buttons: a remapped physical button reads as the
    // default button of its action; a default button rebound away reads
    // as nothing. Actions with no canonical button (weapon/heal/mount/
    // fish bound by the player) are emitted directly below.
    const curButtons: boolean[] = new Array(Math.max(18, gp.buttons.length)).fill(false);
    const boundActions: string[] = [];
    gp.buttons.forEach((_, i) => {
      if (!buttonDown(gp, i)) return;
      const canonical = translateGamepadButton(this.bindings, i);
      if (canonical !== null) curButtons[canonical] = true;
      else {
        const action = gamepadActionForButton(this.bindings, i);
        if (action && !this.prevPhysical[i]) boundActions.push(action);
      }
    });
    const justPressed = (idx: number): boolean => Boolean(curButtons[idx] && !this.prevButtons[idx]);
    const stickUpNow = lsY < -0.62;
    const stickUpEdge = stickUpNow && !this.prevStickUp;

    const storyActions: GamepadStoryAction[] = [];
    if (justPressed(0)) storyActions.push('jump');      // A / Cross
    if (justPressed(1)) storyActions.push('interact');  // B / Circle
    if (justPressed(2)) storyActions.push('melee');     // X / Square
    if (justPressed(3)) storyActions.push('cast');      // Y / Triangle
    if (justPressed(5)) storyActions.push('blaster');   // RB / R1
    if (justPressed(6)) storyActions.push('dash');      // LT / L2
    if (justPressed(7)) storyActions.push('overdrive'); // RT / R2
    if (justPressed(14)) storyActions.push('kick');     // D-Left
    if (justPressed(15)) storyActions.push('slam');     // D-Right
    if (justPressed(12)) storyActions.push('cover');    // D-Up
    if (justPressed(13)) storyActions.push('slide');    // D-Down
    if (justPressed(11)) storyActions.push('glide');    // R3
    if (justPressed(9)) storyActions.push('pause');     // Start
    if (justPressed(8)) storyActions.push('map');       // Select / Back
    // Player-bound actions with no canonical button ship unbound; when
    // bound they fire here directly (heal/mount/fish/weapon cycle).
    for (const action of boundActions) {
      if (action === 'weaponNext') storyActions.push('swapWeapon');
      else if (action === 'weaponPrev' || action === 'heal'
        || action === 'mount' || action === 'fish') storyActions.push(action);
    }

    const fightActions: GamepadFightAction[] = [];
    if (stickUpEdge || justPressed(12)) fightActions.push('jump');     // Stick Up / D-Up
    if (justPressed(2)) fightActions.push('lp');                       // X / Square
    if (justPressed(3)) fightActions.push('mp');                       // Y / Triangle
    if (justPressed(5)) fightActions.push('hp');                       // RB / R1
    if (justPressed(0)) fightActions.push('lk');                       // A / Cross
    if (justPressed(1)) fightActions.push('mk');                       // B / Circle
    if (justPressed(7)) fightActions.push('hk');                       // RT / R2
    if (justPressed(14)) fightActions.push('throw');                   // D-Left
    if (justPressed(15)) fightActions.push('special');                 // D-Right
    if (justPressed(13)) fightActions.push('launcher');                // D-Down
    if (justPressed(11)) fightActions.push('super');                   // R3
    if (justPressed(6)) fightActions.push('dash');                     // LT / L2
    if (justPressed(9)) fightActions.push('pause');                    // Start

    const hadButtonPress = gp.buttons.some((_, i) => buttonDown(gp, i));
    const hadStickMove = Math.abs(lsX) > 0.1 || Math.abs(lsY) > 0.1 || Math.abs(rsX) > 0.1 || Math.abs(rsY) > 0.1;

    const movingNow = Math.hypot(moveX, moveZ) > 0.2;
    // Clear on the moving->stopped transition only, so clicking L3
    // while stationary still arms sprint for the next move.
    this.sprintLatched = nextSprintLatch(
      this.sprintLatched, justPressed(10), movingNow || !this.wasMoving);
    this.wasMoving = movingNow;
    this.prevButtons = curButtons;
    this.prevPhysical = gp.buttons.map((_, i) => buttonDown(gp, i));
    this.prevStickUp = stickUpNow;

    return {
      connected: true,
      name: gp.id || 'Controller',
      hadActivity: hadButtonPress || hadStickMove,
      moveX,
      moveZ,
      camX: rsX,
      camY: rsY,
      // Held states read canonical space so sprint/guard rebinds hold.
      // Sprint: L3 click toggles the latch (clears when you stop), L3
      // hold and LT hold also sprint, Shift/touch unchanged in engine.
      sprint: this.sprintLatched
        || Boolean(curButtons[10]) || buttonDown(gp, 6, 0.35),
      block: Boolean(curButtons[4]),                               // LB / L1
      crouch: lsY > 0.55 || dDown,
      storyActions,
      fightActions,
    };
  }
}
