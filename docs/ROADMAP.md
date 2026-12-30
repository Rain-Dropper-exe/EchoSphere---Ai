# Discord Clone — Roadmap v5

Supersedes v4. Change: the local-only Terraform version is removed. Terraform now lives entirely in the
AWS phase, where it teaches real production skills. Optional EKS day added at the end of Phase 3.

Order of work: (1) build the app, (2) DevOps locally where it transfers 1:1 to production, (3) AWS with Terraform,
(4) agentic AI as addons.

---

## The rule for what runs locally

Practice locally ONLY what behaves the same in production:
- Docker, Compose, Jenkins, Ansible, k3s/Helm/Traefik, ArgoCD, Prometheus/Grafana/Loki, k6.
  (Kubernetes objects, Helm charts and ArgoCD behave the same on k3s and on EKS.)

Learn on real AWS ONLY what is cloud-specific:
- Terraform (VPC, IAM, EC2, S3, ECR, remote state and locking, modules, environments), IAM roles, security groups,
  managed services, billing guardrails.
- Terraform against Docker/Kubernetes providers locally teaches syntax but not production, so it is skipped.
- `terraform plan`, `validate`, `fmt` and security scanners cost nothing and run in Jenkins before any `apply`.
- AWS emulators (LocalStack needs a free Hobby account token now; Floci and LocalEmu are newer and need none) are
  optional for rehearsing S3/IAM syntax. They do not enforce real IAM or networking, so they are not a version.

---

## What DevOps to learn (what most companies use right now)

Tier 1: Linux + Git, Docker, CI with Jenkins, Kubernetes + Helm, GitOps with ArgoCD, Terraform, AWS core
(IAM, VPC, EC2, S3, ECR), Prometheus + Grafana + Loki.
Tier 2 (light): Ansible, Trivy image scanning, tfsec/checkov for Terraform, secrets handling.
Skipped: GitLab CI, service mesh, chaos tools, FinOps tooling, Elasticsearch, cosign.

## Deploy flow (final shape)

Terraform builds the cloud infra -> Ansible configures servers (installs k3s) -> Jenkins CI (test, build, scan,
push image, commit new tag to deploy repo) -> ArgoCD syncs the cluster.

---

## Free-first rules

- Phases 1 and 2 cost nothing (Docker Desktop/WSL2, Multipass VMs, k3s, Jenkins in Docker, GHCR, ArgoCD).
- Search uses Postgres full-text search.
- AWS starts only after Phase 2 works. New accounts get credits rather than a long free tier: set a budget alert
  first and run `terraform destroy` after each session.
- Gemini API free tier for the AI phase (check limits then).

---

## Extension design (so AI is an addon, not a rewrite)

- Bot/app accounts (`is_bot=true`, own token, scopes), same RBAC as humans.
- Versioned API under /api/v1.
- Domain event bus: every action emits an event (message.created, member.joined, reaction.added...).
- Outgoing webhooks + slash-command registry.
- Rule: core code never imports an app. Apps only use the public API/events.

---

## Swarm rules (put in AGENTS.md)

1. One version at a time, no work outside the version's scope.
2. Agent ownership: backend -> server/, frontend -> client/, devops -> infra/ + Jenkinsfile + ansible/ + terraform/ +
   deploy repo, reviewer -> read-only.
3. No dependency added or changed without listing it and asking.
4. Each version ends with EXPLAINED.md (every new file + concept in plain English + one "break it on purpose" exercise).
5. First appearance of any library, command or YAML field gets an inline comment.
6. Reviewer runs typecheck, lint, tests, docker build before a version is done.
7. Git tag each version.

---

# PHASE 1 — Build the app (free, local, Docker Compose)

V0  Reset: archive old repo (don't delete), new repo, AGENTS.md.
V1  Skeleton: monorepo, Express health route, React+Vite, Prisma, Postgres, Redis, Compose, lint/format.
V2  Auth: register/login/refresh/logout, JWT in memory + refresh token in Redis (HttpOnly cookie), Google/GitHub OAuth.
V3  Servers, channels, messages, RBAC, invites, indexes, soft deletes, cursor pagination, Attachment table.
    EXTENSION POINTS: /api/v1, bot accounts + scoped tokens.
V4  Real-time: Socket.IO, presence, typing, Redis adapter, graceful shutdown. EXTENSION POINT: domain event bus.
V5  Files + queues: MinIO presigned uploads, BullMQ + worker, mention notifications.
    EXTENSION POINTS: outgoing webhooks, slash-command registry.
V6  Social: DMs, friends/block, reactions, threads, GIFs (Tenor), Postgres full-text search.
V7  Voice/video/screen share: mediasoup SFU service, signaling, mute/deafen, active status.

# PHASE 2 — DevOps, local (only what transfers to production)

V8  CI with Jenkins: Jenkins in Docker, multi-stage Dockerfiles, Jenkinsfile (lint, typecheck, test, build,
    Trivy scan, push to GHCR). Health/readiness/liveness endpoints, rate limiting.
V9  Ansible: Multipass VMs, roles for base setup + Docker, deploy the Compose stack to a VM.
    Lesson: how deploys worked before Kubernetes.
V10 k3s: Ansible installs k3s, Helm charts (server, client, worker, mediasoup), Traefik ingress, HPA,
    self-signed TLS locally, safe DB migrations. Deploy with Helm by hand first.
    (mediasoup needs UDP ports: hostNetwork or NodePort range.)
V11 GitOps with ArgoCD: deploy repo with Helm values per environment, Jenkins commits the new image tag,
    ArgoCD syncs. Exercises: change git and watch the cluster follow, edit by hand and watch drift get undone,
    roll back by reverting a commit.
V12 Observability + load: Prometheus, Grafana, Loki, useful alerts, k6 load test, break-things exercises
    (kill a pod, kill Redis, watch recovery).

# PHASE 3 — AWS with Terraform (only after Phase 2 works)

V13 AWS foundation: new account, MFA, no root keys, budget alerts first, IAM user/roles, first Terraform project
    with remote state in S3 (with locking), `terraform plan` workflow. Start with S3 + IAM (cheap, safe).
V14 Network and compute with Terraform: VPC (public/private subnets), security groups, EC2, ECR, S3 for uploads.
    Reusable modules + separate dev/prod configs. Jenkins gets Terraform stages: fmt, validate, tfsec/checkov,
    plan on PR, apply only after approval.
V15 Deploy: Ansible installs k3s on the EC2, ArgoCD (same as V11) syncs the app, Jenkins pushes images to ECR.
    RDS optional (costs more). Always destroy after sessions.
V16 AWS hardening: secrets in SSM Parameter Store, IAM least privilege, backups, domain + real TLS via cert-manager,
    basic CloudWatch.
V17 (optional) EKS day: Terraform the EKS cluster, point ArgoCD at it, deploy the same Helm charts, then destroy
    the same day. Control plane is billed hourly, so a short session costs little (check current pricing first).
    You learn managed Kubernetes, IAM roles for service accounts and load balancers, which companies actually run.

# PHASE 4 — Agentic AI as addons (last)

V18 Agent runtime: separate "apps" service. MCP server wrapping the public API with per-tool scopes. Agent = bot
    account subscribed to events. Gemini behind a provider-swappable LLM gateway, per-server token budgets.
V19 Agent apps (each independent, like Discord apps): catch-up summaries, /ask assistant with tool calling,
    moderation agent proposing actions that an admin approves, semantic search with pgvector (embeddings API only),
    per-server agent memory.
V20 Agent ops: trace LLM and tool calls (OpenTelemetry), evals in Jenkins on every PR, prompt-injection defense
    (chat text is untrusted input; least-privilege tools; approval for destructive actions), cost dashboards.

---

## Removed
Local-only Terraform, data lake, ETL pipelines, MLOps/model training, Elasticsearch, GitLab CI, OpenTofu.
