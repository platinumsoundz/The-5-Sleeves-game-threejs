using System;
using System.Collections;
using UnityEngine;

namespace The5Sleeves
{
    /// <summary>
    /// Drop-in Unity 6 controller for the 3D Fighting Arena Mode:
    /// Light [J], Heavy [K], Unblockable Throw [U], Breaker Slam Launcher [X],
    /// EX Sleeve Special [L], 5-Sleeves Super Art [H], Hold [S] Guard, Hit-Stop & Combo Meter.
    /// </summary>
    public class ArenaFighterController : MonoBehaviour
    {
        [Header("Fighter Config")]
        public string fighterName = "Ajaye";
        public bool isPlayerOne = true;
        public ArenaFighterController opponent;
        public float moveSpeed = 7.5f;
        public float jumpVelocity = 10.5f;

        [Header("Vitals & Meter")]
        public float hp = 100f;
        public float maxHp = 100f;
        public float energy = 40f;
        public int comboCount = 0;

        [Header("Animator & Projectiles")]
        public Animator animator;
        public GameObject exProjectilePrefab;

        public Action<string> OnCallout;
        public Action<ArenaFighterController> OnDefeated;

        private float attackCooldown;
        private float verticalVelocity;
        private bool isBlocking;

        private void Awake()
        {
            if (animator == null) animator = GetComponentInChildren<Animator>();
        }

        private void Update()
        {
            if (attackCooldown > 0f) attackCooldown -= Time.deltaTime;
            HandleMovement();
            if (isPlayerOne) HandlePlayerOneMoves();
        }

        private void HandleMovement()
        {
            float moveX = isPlayerOne ? Input.GetAxisRaw("Horizontal") : 0f;
            isBlocking = isPlayerOne && Input.GetKey(KeyCode.S);

            if (!isBlocking && attackCooldown <= 0f)
            {
                transform.position += new Vector3(moveX * moveSpeed * Time.deltaTime, 0f, 0f);
            }

            if (isPlayerOne && (Input.GetKeyDown(KeyCode.W) || Input.GetKeyDown(KeyCode.Space)) && transform.position.y <= 0.05f)
            {
                verticalVelocity = jumpVelocity;
            }

            verticalVelocity += -25f * Time.deltaTime;
            Vector3 p = transform.position;
            p.y += verticalVelocity * Time.deltaTime;
            if (p.y < 0f)
            {
                p.y = 0f;
                verticalVelocity = 0f;
            }
            p.x = Mathf.Clamp(p.x, -12.5f, 12.5f);
            transform.position = p;

            if (opponent != null)
            {
                float dir = Mathf.Sign(opponent.transform.position.x - transform.position.x);
                if (Mathf.Abs(dir) > 0.01f)
                {
                    transform.rotation = Quaternion.LookRotation(new Vector3(dir, 0f, 0f));
                }
            }
        }

        private void HandlePlayerOneMoves()
        {
            if (Input.GetKeyDown(KeyCode.J)) PerformMove(FightMoveType.Light);
            if (Input.GetKeyDown(KeyCode.K)) PerformMove(FightMoveType.Heavy);
            if (Input.GetKeyDown(KeyCode.U)) PerformMove(FightMoveType.Throw);
            if (Input.GetKeyDown(KeyCode.X)) PerformMove(FightMoveType.BreakerSlam);
            if (Input.GetKeyDown(KeyCode.L)) PerformMove(FightMoveType.ExSpecial);
            if (Input.GetKeyDown(KeyCode.H) || Input.GetKeyDown(KeyCode.O)) PerformMove(FightMoveType.SuperArt);
        }

        public void PerformMove(FightMoveType move)
        {
            if (attackCooldown > 0f || opponent == null) return;

            if (move == FightMoveType.SuperArt)
            {
                if (energy < 100f) return;
                energy = 0f;
                attackCooldown = 0.65f;
                OnCallout?.Invoke("5-SLEEVES SUPER ART!");
                SpawnProjectiles(3, 16f);
                return;
            }

            if (move == FightMoveType.ExSpecial)
            {
                if (energy < 35f) return;
                energy -= 35f;
                attackCooldown = 0.42f;
                OnCallout?.Invoke("EX SLEEVE SPECIAL!");
                SpawnProjectiles(1, 20f);
                return;
            }

            float dist = Mathf.Abs(transform.position.x - opponent.transform.position.x);
            float heightDiff = Mathf.Abs(transform.position.y - opponent.transform.position.y);

            if (move == FightMoveType.Throw)
            {
                attackCooldown = 0.38f;
                if (dist <= 1.9f && heightDiff < 1.1f)
                {
                    OnCallout?.Invoke("THROW! GUARD BROKEN");
                    opponent.TakeArenaHit(15f, true, 5f, transform.forward.x * 7f);
                }
                return;
            }

            if (move == FightMoveType.BreakerSlam)
            {
                attackCooldown = 0.44f;
                if (dist <= 2.35f && heightDiff < 1.6f)
                {
                    OnCallout?.Invoke("BREAKER SLAM!");
                    opponent.TakeArenaHit(14f, true, 7.4f, transform.forward.x * 4f);
                }
                return;
            }

            bool heavy = move == FightMoveType.Heavy;
            attackCooldown = heavy ? 0.4f : 0.22f;
            float reach = heavy ? 2.45f : 2.05f;
            if (dist <= reach && heightDiff < 1.5f)
            {
                float dmg = heavy ? 16f : 8f;
                opponent.TakeArenaHit(dmg, false, heavy ? 2.2f : 0f, transform.forward.x * (heavy ? 7.5f : 4.2f));
            }
        }

        private void SpawnProjectiles(int count, float damage)
        {
            if (exProjectilePrefab == null)
            {
                if (Mathf.Abs(transform.position.x - opponent.transform.position.x) < 10f)
                {
                    opponent.TakeArenaHit(damage * count, false, 2f, transform.forward.x * 5f);
                }
                return;
            }

            for (int i = 0; i < count; i++)
            {
                Vector3 pos = transform.position + transform.forward * (0.9f + i * 0.85f) + Vector3.up * 1.15f;
                GameObject p = Instantiate(exProjectilePrefab, pos, transform.rotation);
                if (p.TryGetComponent<Rigidbody>(out var rb))
                {
                    rb.linearVelocity = transform.forward * (19f + i * 2f);
                }
                Destroy(p, 1.5f);
            }
        }

        public void TakeArenaHit(float damage, bool unblockable, float popUpY, float knockX)
        {
            float finalDamage = isBlocking && !unblockable ? Mathf.Max(2f, damage * 0.22f) : damage;
            hp = Mathf.Max(0f, hp - finalDamage);
            energy = Mathf.Min(100f, energy + 9f);
            if (opponent != null)
            {
                opponent.energy = Mathf.Min(100f, opponent.energy + 14f);
                opponent.comboCount++;
            }
            comboCount = 0;

            if (!isBlocking || unblockable)
            {
                verticalVelocity = Mathf.Max(verticalVelocity, popUpY);
                transform.position += new Vector3(knockX * 0.08f, 0f, 0f);
            }

            StartCoroutine(HitStopRoutine(0.045f));
            if (hp <= 0f) OnDefeated?.Invoke(this);
        }

        private IEnumerator HitStopRoutine(float duration)
        {
            Time.timeScale = 0.05f;
            yield return new WaitForSecondsRealtime(duration);
            Time.timeScale = 1f;
        }
    }
}
