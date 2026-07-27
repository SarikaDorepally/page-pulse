# Deploying Page Pulse (do this yourself — needs your accounts)

This is the part I can't do for you: pushing to your own GitHub and
deploying under your own account is what proves the submission is yours.
It only takes about 10 minutes.

## 1. Push to GitHub

```bash
cd page-pulse
git init
git add .
git commit -m "Page Pulse: URL audit tool"
```

Create a **public** repo on GitHub (github.com/new), then:

```bash
git remote add origin https://github.com/<your-username>/page-pulse.git
git branch -M main
git push -u origin main
```

## 2. Deploy free — Render.com (recommended, simplest)

1. Go to render.com → sign up/log in (GitHub login is fastest).
2. Click **New +** → **Web Service**.
3. Connect your `page-pulse` GitHub repo.
4. Render should auto-detect the `render.yaml` in this repo and pre-fill:
   - Build command: `npm install`
   - Start command: `npm start`
5. Click **Create Web Service**. First deploy takes ~2 minutes.
6. You'll get a URL like `https://page-pulse-xxxx.onrender.com` — that's
   your live link.

Note: Render's free tier spins down after inactivity, so the first request
after a while sleeping can take 20–30 seconds to wake up. That's normal —
mention it in your Loom if it happens during the demo.

## 3. Alternative: Railway.app

1. railway.app → New Project → Deploy from GitHub repo → pick `page-pulse`.
2. Railway auto-detects Node and runs `npm install && npm start`.
3. Under **Settings → Networking**, click **Generate Domain** to get a
   public URL.

## 4. Alternative: Vercel (works, but needs one small tweak)

Vercel is built around serverless functions, not a long-running Express
server, so plain `vercel deploy` on this repo as-is won't route requests
to `src/server.js`. Render or Railway are the path of least resistance for
this project since it's a normal Express app. If you specifically want
Vercel, say so and I'll restructure the entrypoint for it.

## 5. After deploying

1. Confirm the footer shows: *"Built for Digital Heroes Training Task"*
   linking to digitalheroesco.com — it's already in `public/index.html`,
   just verify it renders on the live URL.
2. Add the live URL to the top of `README.md` and to your submission.
3. Record your Loom against the **live URL**, not localhost, so it's
   verifiable.
