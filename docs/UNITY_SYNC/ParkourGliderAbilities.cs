using UnityEngine;

namespace SyrupPlayer
{
    /// <summary>
    /// Drop-in Unity 6 LTS extension for Assets/Code/ThirdPersonController/Scripts/Player/
    /// Mirrors the Web build's complete parkour suite:
    /// - Upward wall climbing (W/S against tall surfaces)
    /// - Sideways wall-running (left/right wall detection + wall jump)
    /// - High ledge hanging, horizontal A/D shimmy, Space/W mantle vault, Ctrl/S drop
    /// - Sprint Power Slide (Left Ctrl while moving) & low-obstacle auto-vault
    /// - Aero Double Jump & Rebind Energy Glider (mid-air Space or P)
    /// </summary>
    [RequireComponent(typeof(Rigidbody))]
    public class ParkourGliderAbilities : MonoBehaviour
    {
        [Header("Wall Climb, Wall Run & Ledge Hang")]
        public LayerMask climbableLayers = ~0;
        public float climbSpeed = 5.6f;
        public float frontCheckDistance = 0.85f;
        public float sideWallCheckDistance = 0.95f;
        public float wallRunSpeed = 9.8f;
        public float wallJumpForce = 7.2f;
        public float ledgeShimmySpeed = 3.0f;

        [Header("Jump, Double Jump & Auto-Vault")]
        public float jumpForce = 9.8f;
        public bool allowDoubleJump = false;
        public float autoVaultMaxHeight = 1.35f;

        [Header("Rebind Glider")]
        public float gliderFallSpeed = 2.7f;
        public float gliderForwardBoost = 1.18f;
        public GameObject gliderWingObject;

        [Header("Parkour Power Slide")]
        public float slideDuration = 0.52f;
        public float slideSpeed = 12.6f;

        [Header("Animator Parameter Names")]
        public string animIsClimbing = "IsClimbing";
        public string animIsWallRunning = "IsWallRunning";
        public string animIsLedgeHanging = "IsLedgeHanging";
        public string animIsGliding = "IsGliding";
        public string animIsSliding = "IsSliding";
        public string animWallSideFloat = "WallSide";
        public string animVaultTrigger = "Vault";

        private Rigidbody rb;
        private Animator animator;
        private float climbCooldown;
        private float wallRunCooldown;
        private float slideTimer;
        private bool airJumpUsed;

        public bool IsClimbing { get; private set; }
        public bool IsWallRunning { get; private set; }
        public int WallSide { get; private set; } // -1 Left, 0 None, 1 Right
        public bool IsLedgeHanging { get; private set; }
        public bool IsGliding { get; private set; }
        public bool IsSliding { get; private set; }

        private void Awake()
        {
            rb = GetComponent<Rigidbody>();
            animator = GetComponentInChildren<Animator>();
            if (gliderWingObject != null)
            {
                gliderWingObject.SetActive(false);
            }
        }

        private void Update()
        {
            if (climbCooldown > 0f) climbCooldown -= Time.deltaTime;
            if (wallRunCooldown > 0f) wallRunCooldown -= Time.deltaTime;
            if (slideTimer > 0f)
            {
                slideTimer -= Time.deltaTime;
                if (slideTimer <= 0f) IsSliding = false;
            }

            bool grounded = CheckGrounded();
            if (grounded && rb.linearVelocity.y <= 0.1f)
            {
                airJumpUsed = false;
                IsGliding = false;
            }

            HandleLedgeAndClimb(grounded);
            if (!IsClimbing && !IsLedgeHanging)
            {
                HandleSideWallRun(grounded);
                HandleAutoVault(grounded);
            }
            HandleGliderDoubleJumpAndSlide(grounded);
            SyncAnimator();
        }

        private bool CheckGrounded()
        {
            return Physics.Raycast(transform.position + Vector3.up * 0.12f, Vector3.down, 0.35f, climbableLayers);
        }

        private void HandleLedgeAndClimb(bool grounded)
        {
            if (IsLedgeHanging)
            {
                rb.useGravity = false;
                rb.linearVelocity = Vector3.zero;

                float horizontal = Input.GetAxisRaw("Horizontal");
                if (Mathf.Abs(horizontal) > 0.15f)
                {
                    transform.position += transform.right * (horizontal * ledgeShimmySpeed * Time.deltaTime);
                }

                if (Input.GetKeyDown(KeyCode.LeftControl) || Input.GetKeyDown(KeyCode.S))
                {
                    IsLedgeHanging = false;
                    IsClimbing = false;
                    rb.useGravity = true;
                    climbCooldown = 0.45f;
                    wallRunCooldown = 0.45f;
                    rb.AddForce(-transform.forward * 3.5f + Vector3.down * 2.5f, ForceMode.VelocityChange);
                }
                else if (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.W))
                {
                    IsLedgeHanging = false;
                    IsClimbing = false;
                    rb.useGravity = true;
                    climbCooldown = 0.35f;
                    transform.position += transform.forward * 0.72f + Vector3.up * 1.15f;
                    if (animator != null) animator.SetTrigger(animVaultTrigger);
                }
                return;
            }

            if (climbCooldown > 0f)
            {
                IsClimbing = false;
                return;
            }

            float vertical = Input.GetAxisRaw("Vertical");
            Vector3 chestOrigin = transform.position + Vector3.up * 0.9f;
            if (Physics.Raycast(chestOrigin, transform.forward, out RaycastHit _, frontCheckDistance, climbableLayers) &&
                (vertical > 0.2f || !grounded))
            {
                bool headClear = !Physics.Raycast(transform.position + Vector3.up * 1.95f, transform.forward, frontCheckDistance, climbableLayers);
                if (headClear && transform.position.y > 0.9f)
                {
                    IsLedgeHanging = true;
                    IsWallRunning = false;
                    IsGliding = false;
                    return;
                }

                IsClimbing = true;
                IsWallRunning = false;
                IsGliding = false;
                rb.useGravity = false;
                float climbDir = vertical >= 0f ? climbSpeed : -4.0f;
                float strafe = Input.GetAxisRaw("Horizontal") * 2.8f;
                rb.linearVelocity = transform.right * strafe + Vector3.up * climbDir;

                if (Input.GetKeyDown(KeyCode.Space))
                {
                    IsClimbing = false;
                    climbCooldown = 0.35f;
                    rb.useGravity = true;
                    rb.linearVelocity = -transform.forward * 4.8f + Vector3.up * jumpForce;
                }
            }
            else if (IsClimbing)
            {
                IsClimbing = false;
                rb.useGravity = true;
            }
        }

        private void HandleSideWallRun(bool grounded)
        {
            if (grounded || wallRunCooldown > 0f || Input.GetAxisRaw("Vertical") < 0.1f)
            {
                if (IsWallRunning)
                {
                    IsWallRunning = false;
                    WallSide = 0;
                    rb.useGravity = true;
                }
                return;
            }

            bool hitRight = Physics.Raycast(transform.position + Vector3.up * 0.9f, transform.right, out RaycastHit rightHit, sideWallCheckDistance, climbableLayers);
            bool hitLeft = !hitRight && Physics.Raycast(transform.position + Vector3.up * 0.9f, -transform.right, out RaycastHit leftHit, sideWallCheckDistance, climbableLayers);

            if (hitRight || hitLeft)
            {
                IsWallRunning = true;
                IsGliding = false;
                WallSide = hitRight ? 1 : -1;
                rb.useGravity = false;

                Vector3 wallNormal = hitRight ? rightHit.normal : leftHit.normal;
                Vector3 wallForward = Vector3.Cross(wallNormal, Vector3.up);
                if (Vector3.Dot(wallForward, transform.forward) < 0f) wallForward = -wallForward;

                rb.linearVelocity = wallForward.normalized * wallRunSpeed;

                if (Input.GetKeyDown(KeyCode.Space))
                {
                    IsWallRunning = false;
                    WallSide = 0;
                    wallRunCooldown = 0.3f;
                    rb.useGravity = true;
                    rb.linearVelocity = wallNormal * wallJumpForce + Vector3.up * jumpForce;
                }
            }
            else if (IsWallRunning)
            {
                IsWallRunning = false;
                WallSide = 0;
                rb.useGravity = true;
            }
        }

        private void HandleAutoVault(bool grounded)
        {
            if (!grounded || !Input.GetKey(KeyCode.LeftShift) || Input.GetAxisRaw("Vertical") < 0.25f) return;

            Vector3 shinOrigin = transform.position + Vector3.up * 0.4f;
            Vector3 topOrigin = transform.position + Vector3.up * (autoVaultMaxHeight + 0.1f);
            if (Physics.Raycast(shinOrigin, transform.forward, 0.75f, climbableLayers) &&
                !Physics.Raycast(topOrigin, transform.forward, 0.85f, climbableLayers))
            {
                transform.position += Vector3.up * autoVaultMaxHeight + transform.forward * 0.55f;
                rb.linearVelocity = new Vector3(rb.linearVelocity.x, 2.5f, rb.linearVelocity.z);
                if (animator != null) animator.SetTrigger(animVaultTrigger);
            }
        }

        private void HandleGliderDoubleJumpAndSlide(bool grounded)
        {
            if (grounded)
            {
                IsGliding = false;
                if (Input.GetKeyDown(KeyCode.LeftControl) && Input.GetAxisRaw("Vertical") > 0.1f && !IsSliding)
                {
                    IsSliding = true;
                    slideTimer = slideDuration;
                    rb.AddForce(transform.forward * slideSpeed, ForceMode.VelocityChange);
                }
            }
            else if (!IsClimbing && !IsLedgeHanging && !IsWallRunning)
            {
                if (Input.GetKeyDown(KeyCode.P))
                {
                    IsGliding = !IsGliding;
                }
                else if (Input.GetKeyDown(KeyCode.Space))
                {
                    if (allowDoubleJump && !airJumpUsed)
                    {
                        airJumpUsed = true;
                        IsGliding = false;
                        rb.linearVelocity = new Vector3(rb.linearVelocity.x, jumpForce * 0.92f, rb.linearVelocity.z);
                    }
                    else if (rb.linearVelocity.y < 1.2f)
                    {
                        IsGliding = !IsGliding;
                    }
                }

                if (Input.GetKeyDown(KeyCode.LeftControl) && IsGliding)
                {
                    IsGliding = false;
                }
            }

            if (IsGliding && rb.linearVelocity.y < -gliderFallSpeed)
            {
                Vector3 vel = rb.linearVelocity;
                vel.y = -gliderFallSpeed;
                vel += transform.forward * (gliderForwardBoost * Time.deltaTime * 4f);
                rb.linearVelocity = vel;
            }

            if (gliderWingObject != null && gliderWingObject.activeSelf != IsGliding)
            {
                gliderWingObject.SetActive(IsGliding);
            }
        }

        private void SyncAnimator()
        {
            if (animator == null) return;
            animator.SetBool(animIsClimbing, IsClimbing);
            animator.SetBool(animIsWallRunning, IsWallRunning);
            animator.SetBool(animIsLedgeHanging, IsLedgeHanging);
            animator.SetBool(animIsGliding, IsGliding);
            animator.SetBool(animIsSliding, IsSliding);
            animator.SetFloat(animWallSideFloat, WallSide);
        }
    }
}
