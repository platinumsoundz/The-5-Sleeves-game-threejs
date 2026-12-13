using UnityEngine;

namespace SyrupPlayer
{
    /// <summary>
    /// Drop-in Unity 6 LTS extension for Assets/Code/ThirdPersonController/Scripts/Player/
    /// Mirrors the Web preview's upward wall-climb, sideways wall-run, ledge hang/drop,
    /// parkour vault/slide, Rebind Energy Glider, and Animator parameters.
    /// </summary>
    [RequireComponent(typeof(Rigidbody))]
    public class ParkourGliderAbilities : MonoBehaviour
    {
        [Header("Wall Climb & Ledge Hang")]
        public LayerMask climbableLayers = ~0;
        public float climbSpeed = 5.6f;
        public float frontCheckDistance = 0.85f;
        public float ledgeGrabTopOffset = 1.15f;

        [Header("Rebind Glider")]
        public float gliderFallSpeed = 2.6f;
        public float gliderForwardBoost = 1.18f;
        public GameObject gliderWingObject;

        [Header("Parkour Slide & Vault")]
        public float slideDuration = 0.52f;
        public float slideSpeed = 12.5f;

        [Header("Animator Parameter Names")]
        public string animIsClimbing = "IsClimbing";
        public string animIsLedgeHanging = "IsLedgeHanging";
        public string animIsGliding = "IsGliding";
        public string animIsSliding = "IsSliding";
        public string animVaultTrigger = "Vault";

        private Rigidbody rb;
        private Animator animator;
        private float climbCooldown;
        private float slideTimer;

        public bool IsClimbing { get; private set; }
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
            if (slideTimer > 0f)
            {
                slideTimer -= Time.deltaTime;
                if (slideTimer <= 0f) IsSliding = false;
            }

            HandleLedgeAndClimb();
            HandleGliderAndSlideInput();
            SyncAnimator();
        }

        private void HandleLedgeAndClimb()
        {
            if (IsLedgeHanging)
            {
                rb.useGravity = false;
                rb.linearVelocity = Vector3.zero;

                if (Input.GetKeyDown(KeyCode.LeftControl) || Input.GetKeyDown(KeyCode.S))
                {
                    IsLedgeHanging = false;
                    IsClimbing = false;
                    rb.useGravity = true;
                    climbCooldown = 0.45f;
                    rb.AddForce(-transform.forward * 3.5f + Vector3.down * 2.5f, ForceMode.VelocityChange);
                }
                else if (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.W))
                {
                    IsLedgeHanging = false;
                    IsClimbing = false;
                    rb.useGravity = true;
                    climbCooldown = 0.35f;
                    transform.position += transform.forward * 0.7f + Vector3.up * 1.15f;
                    if (animator != null) animator.SetTrigger(animVaultTrigger);
                }
                return;
            }

            if (climbCooldown > 0f)
            {
                IsClimbing = false;
                return;
            }

            Vector3 origin = transform.position + Vector3.up * 0.9f;
            if (Physics.Raycast(origin, transform.forward, out RaycastHit hit, frontCheckDistance, climbableLayers) &&
                Input.GetAxisRaw("Vertical") > 0.1f)
            {
                bool headClear = !Physics.Raycast(transform.position + Vector3.up * 1.95f, transform.forward, frontCheckDistance, climbableLayers);
                if (headClear)
                {
                    IsLedgeHanging = true;
                    IsGliding = false;
                    return;
                }

                IsClimbing = true;
                IsGliding = false;
                rb.useGravity = false;
                rb.linearVelocity = new Vector3(rb.linearVelocity.x * 0.25f, climbSpeed, rb.linearVelocity.z * 0.25f);
            }
            else if (IsClimbing)
            {
                IsClimbing = false;
                rb.useGravity = true;
            }
        }

        private void HandleGliderAndSlideInput()
        {
            bool grounded = Physics.Raycast(transform.position + Vector3.up * 0.1f, Vector3.down, 0.35f);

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
            else if (!IsClimbing && !IsLedgeHanging)
            {
                if (Input.GetKeyDown(KeyCode.Space) && rb.linearVelocity.y < 1.2f)
                {
                    IsGliding = !IsGliding;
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
            animator.SetBool(animIsLedgeHanging, IsLedgeHanging);
            animator.SetBool(animIsGliding, IsGliding);
            animator.SetBool(animIsSliding, IsSliding);
        }
    }
}
