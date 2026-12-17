# Phone controller — dual stick / camera

Guest controller page (`controller.html`) for local co-op splitscreen: dual analogue sticks (move/camera) + held action buttons, peer-to-peer input only — no account, tokens, saves or unlocks. Disconnect pauses and holds the slot for rejoin.

## Layout descriptor, customization, GameSir passthrough (2026-12-17)

`PHONE_LAYOUT_DESCRIPTOR` (`src/game/phoneControllerLayout.ts`) is the phone pad's single source:
clusters/controls labelled to match the in-game touch layout (dual Move/Camera sticks, Jump/Attack/Cast/Dash/Block/Sprint/Interact/Pause),
movement kind with D-pad/joystick swap, and the physical-gamepad map.
Descriptor button ids are a subset of the existing pad protocol, so
Guild-hub and direct-pairing hosts need no change; touch-only buttons
outside the protocol are listed in the descriptor's `touchParity` notes
and are not sent.

The controller page's Customize section persists guest-local profiles
in the phone's localStorage: movement swap, side swap (left-handed),
sensitivity, deadzone, response curve (linear/soft/aggressive/s-curve),
vibration, motion tilt (off/tilt-move/tilt-camera, calibrated on first
reading; iOS permission requested on enable), button size/opacity and
invert camera Y. Analogue shaping never applies to a held D-pad
direction. Settings never reach accounts, saves, tokens or the host.

A gamepad connected to the phone — e.g. a GameSir over USB-C or
Bluetooth — passes through via the Gamepad API: press any pad button
so the browser exposes it, then sticks/D-pad/buttons merge into the
same snapshot as touch (stronger stick deflection wins). Standard
mapping is assumed (GameSir XInput/Android modes report it); the same
indices are the fallback for non-standard mapping. Left stick move, right stick camera, D-pad move; A Jump, B Dash, X/RT Attack, Y Cast, LB Block, RB/L3 Sprint, LT/R3 Interact. Movement can swap to a D-pad; camera stays a stick.
Not playtested with a real GameSir/phone yet.
