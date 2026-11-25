# Deploying Trivium

Web app: Vercel (free, static). API: Google Cloud Run (free allowance, scales to zero, kept warm by a scheduled request).
The Ask spend counter lives in Firestore so the $1 monthly limit holds across restarts.

Steps (after `gcloud auth login` and `npx vercel login`):

```bash
export PROJECT_ID=your-project-id
BILLING_ACCOUNT=XXXXXX-XXXXXX-XXXXXX ./deploy/gcp-setup.sh        # once
./deploy/set-anthropic-key.sh                                      # optional; paste the key when asked
./deploy/deploy-api.sh                                             # prints the API address
cd ../trivium-web && API_URL=<that address> ./deploy/deploy-web.sh # prints the web address
cd ../trivium && WEB_ORIGIN=<web address> ./deploy/deploy-api.sh  # lets the web app call the API
ALERT_EMAIL=you@example.com ./deploy/monitoring.sh
```

`deploy/bundle` is a copy of the exported public bundle made at deploy time and is not committed.
