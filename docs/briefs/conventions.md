# Cross-path conventions for the order service

The Spring Boot and DevOps paths ship the same service. Lessons were written in parallel, so these conventions settle the differences. Reviewers: bring the files in your set into line with them, and say in your report what you changed. Where a lesson deliberately differs (for example to demonstrate a mistake), it must say so.

## The application
- Spring Boot 4.2 on Java 25, Maven wrapper, group `com.example`, artifact `orders`, base package `com.example.orders`.
- Listens on port **8080**.
- Actuator is on the classpath in every lesson from `spring-production/actuator-and-observability` onward and in every DevOps lesson. Health probes are served on the main port at **`/actuator/health/liveness`** and **`/actuator/health/readiness`**. Do not use `/livez` or `/readyz`.
- Graceful shutdown is enabled; the default Kubernetes termination grace period of 30 seconds is assumed unless a lesson changes it and says why.

## The image
- Name and tag: **`orders:1.0.0`** for the first build. Later versions in the same lesson are `orders:1.0.1`, `orders:1.1.0` and so on (semantic versions, never `orders:1`, `orders:2` or `orders:1.0`). A deliberately broken release used to show a failed rollout is `orders:2.0.0` unless the lesson needs something else and says so.
- In a registry the full name is `ghcr.io/<owner>/orders` (GitHub Container Registry) with the commit SHA as an additional tag; promotion and deploys reference the **digest**.
- Base image `eclipse-temurin:25-jre` (or its Alpine or distroless variant where a lesson is comparing bases).
- Runs as the numeric non-root user **`10001:10001`** (`USER 10001:10001`), so Kubernetes `runAsNonRoot` can verify it without a named user.
- `ENTRYPOINT` in exec form.

## Kubernetes
- One local cluster for the Kubernetes track: a three-node kind cluster created in `kubernetes/kubernetes-architecture`; lessons clean up their own namespace, not the cluster. Lessons in other tracks that need a cluster say "a local kind cluster" and link to that lesson.
- Labels: `app: orders`. Container port name `http`, port 8080. Service port 80 to target port `http`.
- Image loaded with `kind load docker-image orders:1.0.0`.

## CI/CD
- GitHub Actions; every third-party action pinned to a full commit SHA with the version in a comment.
- Workflow files: `.github/workflows/ci.yml` for build and test, `.github/workflows/deploy.yml` for delivery, unless a lesson needs another and names it.

## Data
- Local Postgres is `postgres:18` where Flyway is involved (Flyway 12.11 has not verified 19, and the lessons say so) and may be `postgres:19` elsewhere; Redis is `redis:8`.
