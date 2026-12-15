import * as THREE from 'three';

export interface PlatformBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isWallRun?: boolean;
  /**
   * False for scenery that must block without becoming a climbable
   * wall (mountain/volcano cones, trees, palisade stakes): the
   * player is pushed out, never glued up an invisible AABB face.
   * Omitted = climbable, as parkour walls/platforms/buildings are.
   */
  climbable?: boolean;
}

export interface ControllerInput {
  moveX: number; // Horizontal axis (-1..1)
  moveZ: number; // Vertical axis (-1..1)
  jumpPressed: boolean;
  dropPressed?: boolean;
  slidePressed?: boolean;
  glideTogglePressed?: boolean;
  sprint: boolean;
  /** Analogue stick magnitude 0..1 (touch joystick); keyboard omits = 1. */
  moveMagnitude?: number;
}

/**
 * TypeScript port + parkour extension of Unity's SyrupPlayer namespace:
 * - Assets/Code/ThirdPersonController/Scripts/Player/Player.cs
 * - Assets/Code/ThirdPersonController/Scripts/Player/RigidbodyController.cs
 * - Assets/Code/ThirdPersonController/Scripts/Player/WallRunning.cs
 */
export class ThirdPersonPlayerController {
  public position = new THREE.Vector3(0, 0, 16);
  public velocity = new THREE.Vector3();
  public yaw = Math.PI;
  public cameraYaw = Math.PI;
  public cameraPitch = 0.24;
  public cameraDistance = 6.2;
  public cameraSensitivity = 1.0;

  // Player.cs serialized fields
  public movementSpeed = 5.5;
  public sprintSpeed = 8.8;
  public jumpHeight = 2.5;
  public gravity = -19.62;
  public groundDistance = 0.5;
  public landingDistance = 1.0;
  public turnSmoothing = 0.1;
  /**
   * Mount/vehicle traversal (mounts.ts): while true the rider stays
   * grounded — no jump, glide, slide, climb, ledge-hang, wall-run or
   * auto-vault — and horizontal velocity damps toward the desired
   * velocity at `accelDamp` lambda (the mount's handling) instead of
   * snapping. On foot accelDamp is 0 and movement is exactly as before.
   */
  public traversalMode = false;
  public accelDamp = 0;
  public coyoteTime = 0.25;
  public jumpBufferTime = 0.25;
  public allowDoubleJump = false;

  // WallRunning / Parkour flags
  public wallCheckDistance = 0.95;
  public gluedToWall = false;
  public wallLeft = false;
  public wallRight = false;
  public wallSide: -1 | 0 | 1 = 0;

  // Extended Parkour States
  public isClimbing = false;
  public isLedgeHanging = false;
  public isGliding = false;
  public isSliding = false;
  public vaultTimer = 0;

  // Animator parity flags
  public isGrounded = true;
  public isLanding = false;
  public isWalking = false;

  private coyoteTimeCounter = 0;
  private jumpBufferCounter = 0;
  private wallRunCooldown = 0;
  private climbCooldown = 0;
  private stepTimer = 0;
  private airJumpUsed = false;
  private dashTimer = 0;
  private dashVelX = 0;
  private dashVelZ = 0;
  private slideTimer = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private activeLedgeBox: PlatformBox | null = null;

  public onStep?: () => void;
  public onJump?: () => void;
  public onLand?: () => void;
  public onParkourEvent?: (kind: 'climb' | 'hang' | 'drop' | 'mantle' | 'glide' | 'slide' | 'vault') => void;

  public triggerDash(dirX: number, dirZ: number, speed = 20, duration = 0.18): void {
    const len = Math.hypot(dirX, dirZ) || 1;
    this.dashVelX = (dirX / len) * speed;
    this.dashVelZ = (dirZ / len) * speed;
    this.dashTimer = duration;
    this.isGliding = false;
    this.isClimbing = false;
    this.isLedgeHanging = false;
  }

  public reset(x: number, y: number, z: number, yaw = Math.PI): void {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.cameraYaw = yaw;
    this.cameraPitch = 0.24;
    this.isGrounded = true;
    this.isLanding = false;
    this.isWalking = false;
    this.gluedToWall = false;
    this.isClimbing = false;
    this.isLedgeHanging = false;
    this.isGliding = false;
    this.isSliding = false;
    this.vaultTimer = 0;
    this.wallLeft = false;
    this.wallRight = false;
    this.wallSide = 0;
    this.coyoteTimeCounter = 0;
    this.jumpBufferCounter = 0;
    this.activeLedgeBox = null;
  }

  public update(
    dt: number,
    input: ControllerInput,
    groundHeightAt: (x: number, z: number) => number,
    colliders: PlatformBox[],
    worldRadius = 56,
  ): void {
    const safeDt = Math.min(dt, 0.05);
    if (this.wallRunCooldown > 0) this.wallRunCooldown -= safeDt;
    if (this.climbCooldown > 0) this.climbCooldown -= safeDt;
    if (this.dashTimer > 0) this.dashTimer -= safeDt;
    if (this.vaultTimer > 0) this.vaultTimer -= safeDt;

    if (input.jumpPressed) {
      this.jumpBufferCounter = this.jumpBufferTime;
    } else {
      this.jumpBufferCounter -= safeDt;
    }

    const len = Math.hypot(input.moveX, input.moveZ);
    const hasMove = len >= 0.1;
    this.isWalking = hasMove;
    const normX = hasMove ? input.moveX / len : 0;
    const normZ = hasMove ? input.moveZ / len : 0;

    // Camera-relative vectors
    const forwardX = -Math.sin(this.cameraYaw);
    const forwardZ = -Math.cos(this.cameraYaw);
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);

    const worldMoveX = rightX * normX + forwardX * normZ;
    const worldMoveZ = rightZ * normX + forwardZ * normZ;

    // Ledge Hang state: hold position cleanly at high edge; Mantle up [Space/W] or Drop [Ctrl/S]
    if (this.isLedgeHanging && this.activeLedgeBox) {
      this.velocity.set(0, 0, 0);
      if (input.dropPressed || input.moveZ < -0.5) {
        // Drop down cleanly from ledge
        this.isLedgeHanging = false;
        this.isClimbing = false;
        this.climbCooldown = 0.45;
        this.wallRunCooldown = 0.45;
        const backX = -Math.sin(this.yaw);
        const backZ = -Math.cos(this.yaw);
        this.position.x += backX * 0.45;
        this.position.z += backZ * 0.45;
        this.velocity.set(backX * 2.5, -2.5, backZ * 2.5);
        this.activeLedgeBox = null;
        this.jumpBufferCounter = 0;
        this.onParkourEvent?.('drop');
      } else if (input.jumpPressed || input.moveZ > 0.5) {
        // Mantle / Vault onto top of platform!
        const box = this.activeLedgeBox;
        const fx = Math.sin(this.yaw);
        const fz = Math.cos(this.yaw);
        this.position.y = box.maxY + 0.06;
        this.position.x = THREE.MathUtils.clamp(this.position.x + fx * 0.72, box.minX + 0.25, box.maxX - 0.25);
        this.position.z = THREE.MathUtils.clamp(this.position.z + fz * 0.72, box.minZ + 0.25, box.maxZ - 0.25);
        this.velocity.set(fx * 2.5, 1.5, fz * 2.5);
        this.isLedgeHanging = false;
        this.isClimbing = false;
        this.vaultTimer = 0.34;
        this.climbCooldown = 0.3;
        this.activeLedgeBox = null;
        this.jumpBufferCounter = 0;
        this.onParkourEvent?.('mantle');
      } else {
        // Shimmy horizontally along ledge with A / D
        const sideMove = normX;
        if (Math.abs(sideMove) > 0.15) {
          const charRightX = Math.cos(this.yaw);
          const charRightZ = -Math.sin(this.yaw);
          this.position.x = THREE.MathUtils.clamp(
            this.position.x + charRightX * sideMove * 3.0 * safeDt,
            this.activeLedgeBox.minX - 0.46,
            this.activeLedgeBox.maxX + 0.46,
          );
          this.position.z = THREE.MathUtils.clamp(
            this.position.z + charRightZ * sideMove * 3.0 * safeDt,
            this.activeLedgeBox.minZ - 0.46,
            this.activeLedgeBox.maxZ + 0.46,
          );
        }
      }
      return;
    }

    // Power Slide activation while sprinting on ground (never mounted)
    if (
      !this.traversalMode &&
      input.slidePressed &&
      this.isGrounded &&
      !this.isSliding &&
      (hasMove || Math.hypot(this.velocity.x, this.velocity.z) > 2.5)
    ) {
      this.isSliding = true;
      this.slideTimer = 0.52;
      const sx = hasMove ? worldMoveX : Math.sin(this.yaw);
      const sz = hasMove ? worldMoveZ : Math.cos(this.yaw);
      const sLen = Math.hypot(sx, sz) || 1;
      this.slideDirX = sx / sLen;
      this.slideDirZ = sz / sLen;
      this.onParkourEvent?.('slide');
    }
    if (this.slideTimer > 0) {
      this.slideTimer -= safeDt;
      if (this.slideTimer <= 0 || !this.isGrounded) {
        this.isSliding = false;
      }
    }

    // Check nearby walls for Sideways Wall-Run OR Upward Wall-Climb / Ledge Hang
    this.wallLeft = false;
    this.wallRight = false;
    this.gluedToWall = false;
    this.isClimbing = false;
    this.wallSide = 0;
    let wallForwardX = worldMoveX;
    let wallForwardZ = worldMoveZ;

    if (input.dropPressed && !this.isGrounded) {
      this.climbCooldown = 0.42;
      this.wallRunCooldown = 0.42;
      this.isGliding = false;
    }

    if (!this.traversalMode && this.climbCooldown <= 0 && hasMove) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const probeX = this.position.x + fx * 0.72;
      const probeZ = this.position.z + fz * 0.72;

      for (const box of colliders) {
        if (box.climbable === false) continue;
        if (box.maxY - box.minY < 1.5) continue;
        if (this.position.y + 0.2 < box.minY || this.position.y > box.maxY - 0.25) continue;

        const touchingFront =
          probeX + 0.3 >= box.minX &&
          probeX - 0.3 <= box.maxX &&
          probeZ + 0.3 >= box.minZ &&
          probeZ - 0.3 <= box.maxZ;

        if (touchingFront && (input.moveZ > 0.25 || !this.isGrounded)) {
          const distBelowTop = box.maxY - this.position.y;
          if (distBelowTop >= 0.35 && distBelowTop <= 1.2 && this.position.y > 1.0) {
            // Grab high ledge!
            this.isLedgeHanging = true;
            this.isGliding = false;
            this.activeLedgeBox = box;
            this.position.y = box.maxY - 1.05;
            this.velocity.set(0, 0, 0);
            this.onParkourEvent?.('hang');
            return;
          }
          // Climb straight up the wall!
          if (!this.isClimbing) this.onParkourEvent?.('climb');
          this.isClimbing = true;
          this.isGliding = false;
          this.isGrounded = false;
          this.velocity.y = input.moveZ >= 0 ? 5.6 : -4.0;
          break;
        }
      }
    }

    // Sideways Wall-Running when airborne parallel to a wall (never mounted)
    if (!this.traversalMode && !this.isGrounded && !this.isClimbing && hasMove && this.wallRunCooldown <= 0) {
      const charRightX = Math.cos(this.yaw);
      const charRightZ = -Math.sin(this.yaw);
      for (const box of colliders) {
        if (box.climbable === false) continue;
        if (!box.isWallRun && box.maxY - box.minY < 2.2) continue;
        if (this.position.y + 0.5 < box.minY || this.position.y > box.maxY) continue;

        const rx = this.position.x + charRightX * this.wallCheckDistance;
        const rz = this.position.z + charRightZ * this.wallCheckDistance;
        const lx = this.position.x - charRightX * this.wallCheckDistance;
        const lz = this.position.z - charRightZ * this.wallCheckDistance;

        const hitRight = rx >= box.minX && rx <= box.maxX && rz >= box.minZ && rz <= box.maxZ;
        const hitLeft = lx >= box.minX && lx <= box.maxX && lz >= box.minZ && lz <= box.maxZ;

        if (hitRight || hitLeft) {
          this.wallRight = hitRight;
          this.wallLeft = hitLeft;
          this.gluedToWall = true;
          this.isGliding = false;
          this.wallSide = hitRight ? 1 : -1;
          this.velocity.y = Math.max(this.velocity.y, 0.35);

          const wallDx = box.maxX - box.minX;
          const wallDz = box.maxZ - box.minZ;
          if (wallDz >= wallDx) {
            wallForwardX = 0;
            wallForwardZ = worldMoveZ >= 0 ? 1 : -1;
          } else {
            wallForwardX = worldMoveX >= 0 ? 1 : -1;
            wallForwardZ = 0;
          }
          break;
        }
      }
    }

    const magnitude = typeof input.moveMagnitude === 'number' && Number.isFinite(input.moveMagnitude)
      ? Math.min(1, Math.max(0.35, input.moveMagnitude))
      : 1;
    const activeSpeed = this.isGliding
      ? this.sprintSpeed * 1.18
      : this.gluedToWall
        ? this.sprintSpeed * 1.15
        : input.sprint
          ? this.sprintSpeed
          : this.movementSpeed * magnitude;

    if (this.dashTimer > 0) {
      this.velocity.x = this.dashVelX;
      this.velocity.z = this.dashVelZ;
    } else if (this.isSliding) {
      this.velocity.x = this.slideDirX * 12.6;
      this.velocity.z = this.slideDirZ * 12.6;
    } else if (this.isClimbing) {
      const charRightX = Math.cos(this.yaw);
      const charRightZ = -Math.sin(this.yaw);
      this.velocity.x = charRightX * normX * 2.8;
      this.velocity.z = charRightZ * normX * 2.8;
    } else if (hasMove) {
      const moveX = this.gluedToWall ? wallForwardX : worldMoveX;
      const moveZ = this.gluedToWall ? wallForwardZ : worldMoveZ;
      if (this.accelDamp > 0) {
        // Mount handling: heavy mounts drift into turns and take longer
        // to reach cruise/boost speed; nimble ones settle almost at once.
        this.velocity.x = THREE.MathUtils.damp(this.velocity.x, moveX * activeSpeed, this.accelDamp, safeDt);
        this.velocity.z = THREE.MathUtils.damp(this.velocity.z, moveZ * activeSpeed, this.accelDamp, safeDt);
      } else {
        this.velocity.x = moveX * activeSpeed;
        this.velocity.z = moveZ * activeSpeed;
      }

      const targetAngle = Math.atan2(moveX, moveZ);
      let diff = targetAngle - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, safeDt / this.turnSmoothing);
    } else {
      // Mounted braking uses the same handling lambda (heavy = long stop).
      const stopDamp = this.accelDamp > 0 ? this.accelDamp : this.isGliding ? 3 : 14;
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, stopDamp, safeDt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, stopDamp, safeDt);
    }

    // Coyote time, Jump, Wall-Jump, Double Jump & Glider Toggle
    const wasGrounded = this.isGrounded;
    if (this.isGrounded && this.velocity.y <= 0) {
      this.coyoteTimeCounter = this.coyoteTime;
      this.airJumpUsed = false;
      this.isGliding = false;
    } else {
      this.coyoteTimeCounter -= safeDt;
    }

    if (!this.traversalMode && input.glideTogglePressed && !this.isGrounded && !this.isClimbing && !this.gluedToWall) {
      this.isGliding = !this.isGliding;
      if (this.isGliding) {
        this.velocity.y = Math.max(this.velocity.y, -1.6);
        this.onParkourEvent?.('glide');
      }
    }

    if (this.traversalMode) {
      // Mounted: Space does nothing (dismount with [,] / the HUD button).
      this.jumpBufferCounter = 0;
      this.isGliding = false;
    } else if (this.jumpBufferCounter > 0) {
      if (this.coyoteTimeCounter > 0 || this.gluedToWall || this.isClimbing) {
        this.velocity.y = Math.sqrt(this.jumpHeight * -2 * this.gravity);
        if (this.gluedToWall) {
          const charRightX = Math.cos(this.yaw);
          const charRightZ = -Math.sin(this.yaw);
          this.velocity.x += -this.wallSide * charRightX * 5.6;
          this.velocity.z += -this.wallSide * charRightZ * 5.6;
          this.gluedToWall = false;
          this.wallRunCooldown = 0.28;
        } else if (this.isClimbing) {
          const backX = -Math.sin(this.yaw);
          const backZ = -Math.cos(this.yaw);
          this.velocity.x += backX * 4.8;
          this.velocity.z += backZ * 4.8;
          this.isClimbing = false;
          this.climbCooldown = 0.35;
        }
        this.isGrounded = false;
        this.isSliding = false;
        this.coyoteTimeCounter = 0;
        this.jumpBufferCounter = 0;
        this.onJump?.();
      } else if (this.allowDoubleJump && !this.airJumpUsed && input.jumpPressed) {
        this.airJumpUsed = true;
        this.isGliding = false;
        this.velocity.y = Math.sqrt(this.jumpHeight * 0.9 * -2 * this.gravity);
        this.jumpBufferCounter = 0;
        this.onJump?.();
      } else if (input.jumpPressed && !this.isGrounded && this.velocity.y < 1.5) {
        // Spacebar in mid-air after jumping/falling deploys or folds Rebind Glider!
        this.isGliding = !this.isGliding;
        this.jumpBufferCounter = 0;
        if (this.isGliding) {
          this.velocity.y = Math.max(this.velocity.y, -1.4);
          this.onParkourEvent?.('glide');
        }
      }
    }

    if (!this.gluedToWall && !this.isClimbing) {
      this.velocity.y += this.gravity * safeDt;
      if (this.isGliding) {
        this.velocity.y = Math.max(this.velocity.y, -2.7);
      }
    } else if (this.gluedToWall) {
      this.velocity.y = 0;
    }

    // Horizontal integration in substeps of at most ~0.3 units, so a
    // dash (20 u/s) or slide can never tunnel through a thin wall
    // (interior walls are 0.4 thick) in one long frame. Each substep
    // resolves against every collider; two passes settle corners
    // where pushing out of one box would enter its neighbour.
    const playerRadius = 0.42;
    const horizDist = Math.hypot(this.velocity.x, this.velocity.z) * safeDt;
    const subSteps = Math.max(1, Math.min(6, Math.ceil(horizDist / 0.3)));
    const stepDt = safeDt / subSteps;
    let floorY = groundHeightAt(this.position.x, this.position.z);

    for (let step = 0; step < subSteps; step++) {
      let resolvedX = this.position.x + this.velocity.x * stepDt;
      let resolvedZ = this.position.z + this.velocity.z * stepDt;

      for (let pass = 0; pass < 2; pass++) {
        for (const box of colliders) {
          const withinXZ =
            resolvedX + playerRadius > box.minX &&
            resolvedX - playerRadius < box.maxX &&
            resolvedZ + playerRadius > box.minZ &&
            resolvedZ - playerRadius < box.maxZ;
          if (!withinXZ) continue;

          if (this.position.y >= box.maxY - 0.35 && this.velocity.y <= 0) {
            // Standing on (or stepping onto) this box's top.
            continue;
          }
          if (
            wasGrounded &&
            box.maxY - this.position.y <= 0.45 &&
            box.maxY > this.position.y &&
            this.velocity.y <= 0
          ) {
            // Step-up: plaza/bridge/deck lips are walked onto, not
            // treated as walls that need a sprint-vault.
            this.position.y = box.maxY;
            continue;
          }
          if (
            box.maxY - this.position.y <= 1.35 &&
            box.maxY - this.position.y > 0.45 &&
            hasMove &&
            input.sprint &&
            !this.traversalMode &&
            !this.isClimbing
          ) {
            // Automatic low-obstacle Parkour Vault!
            this.position.y = box.maxY + 0.05;
            this.velocity.y = 2.6;
            this.vaultTimer = 0.32;
            this.onParkourEvent?.('vault');
            continue;
          }
          if (this.position.y + 1.5 > box.minY && this.position.y < box.maxY - 0.35) {
            const penLeft = Math.abs(resolvedX + playerRadius - box.minX);
            const penRight = Math.abs(box.maxX - (resolvedX - playerRadius));
            const penFront = Math.abs(resolvedZ + playerRadius - box.minZ);
            const penBack = Math.abs(box.maxZ - (resolvedZ - playerRadius));
            const minPen = Math.min(penLeft, penRight, penFront, penBack);

            if (minPen === penLeft) resolvedX = box.minX - playerRadius;
            else if (minPen === penRight) resolvedX = box.maxX + playerRadius;
            else if (minPen === penFront) resolvedZ = box.minZ - playerRadius;
            else resolvedZ = box.maxZ + playerRadius;
          }
        }
      }

      const distFromCenter = Math.hypot(resolvedX, resolvedZ);
      if (distFromCenter > worldRadius) {
        const scale = worldRadius / distFromCenter;
        resolvedX *= scale;
        resolvedZ *= scale;
      }
      this.position.x = resolvedX;
      this.position.z = resolvedZ;
    }

    // Floor at the final, resolved position (not the pre-push one):
    // terrain, or the top of any box the player now stands over.
    floorY = groundHeightAt(this.position.x, this.position.z);
    for (const box of colliders) {
      if (
        this.position.x + playerRadius > box.minX &&
        this.position.x - playerRadius < box.maxX &&
        this.position.z + playerRadius > box.minZ &&
        this.position.z - playerRadius < box.maxZ &&
        this.position.y >= box.maxY - 0.45 &&
        this.velocity.y <= 0
      ) {
        floorY = Math.max(floorY, box.maxY);
      }
    }

    this.position.y += this.velocity.y * safeDt;

    // Step-down snap: walking downhill (graded roads, pads) stays
    // grounded instead of repeatedly falling and re-landing.
    if (
      wasGrounded &&
      this.velocity.y <= 0 &&
      this.position.y > floorY &&
      this.position.y - floorY <= 0.55
    ) {
      this.position.y = floorY;
    }

    if (this.position.y <= floorY) {
      this.position.y = floorY;
      if (!wasGrounded && this.velocity.y < -3.5) {
        this.onLand?.();
      }
      this.velocity.y = 0;
      this.isGrounded = true;
      this.isLanding = false;
      this.isClimbing = false;
      this.isGliding = false;
    } else {
      this.isGrounded = false;
      this.isLanding = this.position.y - floorY <= this.landingDistance && this.velocity.y < 0;
    }

    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if ((this.isGrounded || this.gluedToWall) && horizSpeed > 1.2 && !this.isSliding) {
      this.stepTimer -= safeDt * (horizSpeed / 5.5);
      if (this.stepTimer <= 0) {
        this.stepTimer = 0.36;
        this.onStep?.();
      }
    }
  }
}
