# Deploying the Apache CouchDB Interactive Demo

This application is a **100% static frontend** (zero live backend required). Every CouchDB simulation runs deterministically in the browser so nothing can crash mid-lecture, and chapters use hash routing (`#scene-1`..`#scene-9`) so static hosting never returns 404s.

---

## Option 1: AWS Amplify (GitHub Auto-Deploy — Recommended)

1. Push this repository to GitHub (or GitLab / Bitbucket).
2. Open the **AWS Amplify Console** → click **Create new app** → choose your Git provider.
3. Select your repository and branch (e.g., `main`).
4. Amplify automatically detects `amplify.yml` in the repository root, which runs:
   - `npm ci`
   - `npm run test` (Vitest simulation suite)
   - `npm run typecheck`
   - `npm run build` → deploys `dist/`
5. Click **Save and deploy**. Once finished, open the provided `https://<branch>.<app-id>.amplifyapp.com` URL.

---

## Option 2: AWS Amplify (Zero-Git Drag-and-Drop Zip)

Ideal when you want a live classroom URL in 60 seconds without connecting Git:

```bash
npm ci
npm run build
cd dist && zip -r ../couchdb-demo-dist.zip . && cd ..
```

1. Open **AWS Amplify Console** → **Create new app** → **Deploy without Git**.
2. Drag and drop `couchdb-demo-dist.zip` into the upload box.
3. Click **Save and deploy** to receive an instant HTTPS URL.

---

## Option 3: Local Docker & Docker Compose

Run the exact production Nginx container on your laptop (great as an offline classroom backup!):

```bash
# Default port 8080 (override with PORT=3000 docker compose up -d --build)
docker compose up -d --build

# Verify health and homepage
curl -fsS http://localhost:8080/health
open http://localhost:8080/#scene-1

# Stop and clean up
docker compose down
```

---

## Option 4: AWS EC2 (Single Container on Port 80)

1. Launch an Amazon Linux 2023 or Ubuntu EC2 instance (e.g. `t3.micro`) with inbound Security Group rules allowing **TCP 80** (HTTP) and **TCP 22** (SSH).
2. SSH into the instance, install Docker, and clone or copy this project:

```bash
sudo yum install -y docker git   # or apt-get install -y docker.io git
sudo systemctl enable --now docker
sudo usermod -aG docker $USER
# Log out and back in, then:
cd couchdb
docker build -t couchdb-interactive-demo .
docker run -d --name couchdb-demo --restart unless-stopped -p 80:80 couchdb-interactive-demo
```

3. Verify locally on the instance:

```bash
curl -fsS http://127.0.0.1/health
```

---

## Option 5: AWS App Runner (Serverless Container via Amazon ECR)

1. Create an ECR repository and push the built Docker image:

```bash
AWS_REGION=us-east-1
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
REPO_URI="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/couchdb-interactive-demo"

aws ecr create-repository --repository-name couchdb-interactive-demo --region $AWS_REGION
aws ecr get-login-password --region $AWS_REGION | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

docker build -t couchdb-interactive-demo .
docker tag couchdb-interactive-demo:latest "${REPO_URI}:latest"
docker push "${REPO_URI}:latest"
```

2. Open **AWS App Runner Console** → **Create service**:
   - **Source:** Container registry → Amazon ECR → select `couchdb-interactive-demo:latest`.
   - **Port:** `80`
   - **Health check protocol:** HTTP, path: `/health`
   - **CPU / Memory:** `0.25 vCPU` / `0.5 GB` (plenty for static Nginx).
3. Click **Create & deploy** — App Runner provisions automatic HTTPS and zero-downtime scaling.
