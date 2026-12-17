/**
 * controller.ts — phone-as-controller page (standalone fallback and
 * the guest page the Guild lobby QR points at when standalone).
 * Dual analogue sticks (move/camera) + held action buttons, 20 Hz
 * full-state snapshots, fail-closed pairing (room + SL1 session
 * codes). Input only: no account, tokens, saves or unlocks.
 */
import {
  createBroadcastTransport, createGuestAnswer, createPadGuest,
  decodeSessionCode, neutralPadInput, normalizeRoomCode,
  type PadButton, type PadInput,
} from './game/phonePad';
import { qrSvg } from './game/qrCode';
import {
  PHONE_LAYOUT_DESCRIPTOR, applyPhoneLayoutCustomization, gamepadStatusText,
  mergeGamepadInput, motionToAxes, mountPhoneControllerSettings, pickGamepad,
  requestMotionPermission, vibratePhone,
} from './game/phoneControllerLayout';

const $ = (id: string) => document.getElementById(id) as HTMLElement;
const params = new URLSearchParams(location.search);
let room = normalizeRoomCode(params.get('c'));
if (room) ($('roomInput') as HTMLInputElement).value = room;

const held = new Set<PadButton>();
const sticks = {
  move: { x: 0, y: 0, pointerId: null as number | null },
  cam: { x: 0, y: 0, pointerId: null as number | null },
};
let guest: ReturnType<typeof createPadGuest> | null = null;
let peer: Awaited<ReturnType<typeof createGuestAnswer>> = null;
let sendTimer: number | null = null;
let wakeLock: { release(): Promise<void> } | null = null;

function setStatus(text: string, state = 'idle'): void {
  const el = $('status');
  el.textContent = text;
  el.dataset.state = state;
  ($('disconnectButton') as HTMLButtonElement).disabled = !guest;
}

/* Layout descriptor + guest customization (profile-persisted on this
 * phone): joystick/D-pad swap for movement (camera stays a stick),
 * side swap, sensitivity/deadzone/curve, vibration, motion tilt,
 * GameSir/gamepad passthrough. */
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let padSettings: ReturnType<typeof mountPhoneControllerSettings>['getSettings'] extends () => infer S ? S : never;
let motionAxes: Record<string, number> = {};
let motionCalibration: { beta: number; gamma: number } | null = null;
const dpadHeld = new Set<string>();
const settingsHandle = mountPhoneControllerSettings($('padSettings'), {
  onChange: (next: typeof padSettings) => applyPadSettings(next),
});
padSettings = settingsHandle.getSettings();
function applyPadSettings(next: typeof padSettings): void {
  const motionChanged = padSettings?.motion !== next.motion;
  padSettings = next;
  applyPhoneLayoutCustomization($('playSection'), next);
  const dpad = next.movementMode === 'dpad';
  $('moveStick').classList.toggle('hidden', dpad);
  $('moveDpad').classList.toggle('hidden', !dpad);
  if (!dpad) dpadHeld.clear();
  const moveEl = dpad ? $('moveDpad') : $('moveStick');
  moveEl.style.order = next.swapSides ? '2' : '1';
  $('camStick').style.order = next.swapSides ? '1' : '2';
  if (motionChanged) {
    motionAxes = {};
    motionCalibration = null;
    if (next.motion !== 'off') void requestMotionPermission(window);
  }
  guest?.sendInput(currentInput());
}
applyPadSettings(padSettings);
document.querySelectorAll<HTMLButtonElement>('[data-dpad]').forEach((button) => {
  const name = button.dataset.dpad as string;
  const down = (event: PointerEvent) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    dpadHeld.add(name);
    button.classList.add('is-down');
    guest?.sendInput(currentInput());
  };
  const up = () => {
    dpadHeld.delete(name);
    button.classList.remove('is-down');
    guest?.sendInput(currentInput());
  };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('lostpointercapture', up);
});
window.addEventListener('deviceorientation', (event) => {
  if (!padSettings || padSettings.motion === 'off') return;
  if (!motionCalibration) {
    motionCalibration = { beta: event.beta ?? 0, gamma: event.gamma ?? 0 };
  }
  motionAxes = (motionToAxes(event, padSettings, motionCalibration) ?? {}) as Record<string, number>;
});
function refreshGamepadStatus(): void {
  const pad = pickGamepad(navigator.getGamepads?.() ?? []);
  settingsHandle.setGamepadStatus(gamepadStatusText(pad));
}
window.addEventListener('gamepadconnected', () => {
  refreshGamepadStatus();
  if (!reducedMotion) vibratePhone(padSettings, 40);
});
window.addEventListener('gamepaddisconnected', refreshGamepadStatus);
refreshGamepadStatus();
console.info('Phone layout', PHONE_LAYOUT_DESCRIPTOR.layoutId);

function currentInput(): PadInput {
  const input = neutralPadInput();
  const dpad = padSettings?.movementMode === 'dpad';
  if (dpad) {
    input.axes.moveX = (dpadHeld.has('right') ? 1 : 0) - (dpadHeld.has('left') ? 1 : 0);
    input.axes.moveY = (dpadHeld.has('down') ? 1 : 0) - (dpadHeld.has('up') ? 1 : 0);
  } else {
    input.axes.moveX = sticks.move.x;
    input.axes.moveY = sticks.move.y;
  }
  input.axes.camX = sticks.cam.x;
  input.axes.camY = sticks.cam.y;
  for (const [axis, value] of Object.entries(motionAxes)) {
    if (axis in input.axes) input.axes[axis as keyof PadInput['axes']] = value;
  }
  for (const button of held) input.buttons[button] = true;
  if (held.has('pause')) input.buttons.start = true;
  /* Shape analogue axes + merge a GameSir/gamepad on this phone. */
  return mergeGamepadInput(input,
    pickGamepad(navigator.getGamepads?.() ?? []), padSettings,
    { digitalMove: dpad && !('moveX' in motionAxes) }) as PadInput;
}

function startSending(): void {
  stopSending();
  sendTimer = window.setInterval(() => { guest?.sendInput(currentInput()); }, 50);
  guest?.sendInput(currentInput());
}
function stopSending(): void {
  if (sendTimer !== null) window.clearInterval(sendTimer);
  sendTimer = null;
}

async function requestWakeLock(): Promise<void> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> };
    };
    wakeLock = (await nav.wakeLock?.request('screen')) ?? null;
  } catch { wakeLock = null; }
}

function attachGuest(nextRoom: string, transport: Parameters<
  ReturnType<typeof createPadGuest>['attach']>[0]): void {
  guest?.dispose();
  room = nextRoom;
  guest = createPadGuest({
    room: nextRoom,
    onStatus: (status) => {
      if (status === 'connected') {
        setStatus(`Connected to room ${nextRoom} — you are in the game.`, 'connected');
        void requestWakeLock();
        try { navigator.vibrate?.(40); } catch { /* optional */ }
      } else if (status === 'disconnected') {
        setStatus('Disconnected — the game is paused holding your slot. Reconnect to rejoin.', 'disconnected');
      } else {
        setStatus(`Waiting for host in room ${nextRoom}…`, 'waiting');
      }
    },
  });
  guest.attach(transport);
  startSending();
}

function disconnect(): void {
  stopSending();
  guest?.dispose();
  guest = null;
  peer?.close();
  peer = null;
  held.clear();
  dpadHeld.clear();
  sticks.move.x = 0; sticks.move.y = 0;
  sticks.cam.x = 0; sticks.cam.y = 0;
  void wakeLock?.release().catch(() => undefined);
  wakeLock = null;
  setStatus('Not connected.');
}

$('sameDeviceButton').addEventListener('click', () => {
  const code = normalizeRoomCode(($('roomInput') as HTMLInputElement).value);
  if (!code) { setStatus('Enter the 6-character room code from the game screen.', 'error'); return; }
  const transport = createBroadcastTransport(code);
  if (!transport) { setStatus('Same-device pairing is not available in this browser.', 'error'); return; }
  attachGuest(code, transport);
});
$('disconnectButton').addEventListener('click', disconnect);

$('answerButton').addEventListener('click', async () => {
  const offer = ($('offerInput') as HTMLTextAreaElement).value.trim();
  const decoded = decodeSessionCode(offer);
  if (!decoded || decoded.role !== 'offer') {
    setStatus('That is not a valid SL1 offer code for this game.', 'error');
    return;
  }
  setStatus('Making answer code…', 'waiting');
  peer?.close();
  peer = await createGuestAnswer(offer).catch(() => null);
  if (!peer) {
    setStatus('Could not create an answer (WebRTC unavailable — needs HTTPS/localhost).', 'error');
    return;
  }
  ($('roomInput') as HTMLInputElement).value = peer.room;
  $('answerBox').classList.remove('hidden');
  $('answerQr').innerHTML = qrSvg(peer.code, {
    label: 'Answer QR code for the host to scan', className: 'qr-code',
  }) || '<p class="note">Code too long for one QR — copy the text instead.</p>';
  ($('answerOutput') as HTMLTextAreaElement).value = peer.code;
  setStatus(`Show the answer QR/code to the host (room ${peer.room}), then wait…`, 'waiting');
  const answerPeer = peer;
  void answerPeer.transportReady.then((transport) => {
    if (peer === answerPeer) attachGuest(answerPeer.room, transport);
  });
});
$('copyAnswerButton').addEventListener('click', async () => {
  const text = ($('answerOutput') as HTMLTextAreaElement).value;
  try {
    await navigator.clipboard.writeText(text);
    setStatus('Answer code copied — paste it on the host screen.', 'waiting');
  } catch {
    ($('answerOutput') as HTMLTextAreaElement).select();
    setStatus('Copy failed — select the code and copy manually.', 'error');
  }
});

/* Optional QR scan of the host offer (BarcodeDetector where present). */
let scanStream: MediaStream | null = null;
$('scanButton').addEventListener('click', async () => {
  const Detector = (window as unknown as {
    BarcodeDetector?: new (options: { formats: string[] }) => {
      detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
    };
  }).BarcodeDetector;
  if (!Detector || !navigator.mediaDevices?.getUserMedia) {
    setStatus('QR scanning is not available here — paste the offer code instead.', 'error');
    return;
  }
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
    });
    const video = $('scanVideo') as HTMLVideoElement;
    video.srcObject = scanStream;
    video.classList.remove('hidden');
    await video.play();
    const detector = new Detector({ formats: ['qr_code'] });
    const deadline = Date.now() + 30000;
    const tick = async (): Promise<void> => {
      if (!scanStream) return;
      try {
        const codes = await detector.detect(video);
        const hit = codes.find((code) => decodeSessionCode(code.rawValue)?.role === 'offer');
        if (hit) {
          ($('offerInput') as HTMLTextAreaElement).value = hit.rawValue;
          stopScan();
          ($('answerButton') as HTMLButtonElement).click();
          return;
        }
      } catch { /* keep scanning */ }
      if (Date.now() < deadline) window.setTimeout(() => void tick(), 250);
      else { stopScan(); setStatus('No offer QR found — paste the code instead.', 'error'); }
    };
    void tick();
  } catch {
    setStatus('Camera unavailable — paste the offer code instead.', 'error');
  }
});
function stopScan(): void {
  scanStream?.getTracks().forEach((track) => track.stop());
  scanStream = null;
  $('scanVideo').classList.add('hidden');
}

/* Dual sticks: pointer capture, radial clamp, snap back on release. */
function bindStick(id: string, stick: typeof sticks.move): void {
  const el = $(id);
  const nub = el.querySelector('.nub') as HTMLElement;
  const update = (event: PointerEvent) => {
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (event.clientX - cx) / (rect.width / 2);
    let dy = (event.clientY - cy) / (rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    if (len < 0.12) { dx = 0; dy = 0; }
    stick.x = Math.round(dx * 1000) / 1000;
    stick.y = Math.round(dy * 1000) / 1000;
    nub.style.transform = `translate(calc(-50% + ${dx * rect.width * 0.28}px), calc(-50% + ${dy * rect.height * 0.28}px))`;
  };
  const release = (event: PointerEvent) => {
    if (stick.pointerId !== event.pointerId) return;
    stick.pointerId = null;
    stick.x = 0; stick.y = 0;
    nub.style.transform = 'translate(-50%,-50%)';
  };
  el.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    stick.pointerId = event.pointerId;
    el.setPointerCapture(event.pointerId);
    update(event);
  });
  el.addEventListener('pointermove', (event) => {
    if (stick.pointerId === event.pointerId) update(event);
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
}
bindStick('moveStick', sticks.move);
bindStick('camStick', sticks.cam);

/* Held action buttons. */
document.querySelectorAll<HTMLButtonElement>('[data-hold]').forEach((button) => {
  const name = button.dataset.hold as PadButton;
  const down = (event: PointerEvent) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.add(name);
    button.classList.add('is-down');
    if (!reducedMotion) vibratePhone(padSettings, 10);
    guest?.sendInput(currentInput());
  };
  const up = () => {
    held.delete(name);
    button.classList.remove('is-down');
    guest?.sendInput(currentInput());
  };
  button.addEventListener('pointerdown', down);
  button.addEventListener('pointerup', up);
  button.addEventListener('pointercancel', up);
  button.addEventListener('lostpointercapture', up);
});

window.addEventListener('pagehide', () => { stopScan(); disconnect(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && guest?.welcomed) {
    void requestWakeLock();
    guest.ping();
  }
});

if (room) {
  setStatus(`Room ${room} loaded from the QR link — tap Connect, or use the session code for a different device.`, 'waiting');
  ($('webrtcDetails') as HTMLDetailsElement).open = true;
}
