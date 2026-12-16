# Skipper Studio — go-live guide

AI catalogue photoshoots for garment brands: garment photo → on-model images, marketplace photo packs and reels.
Customers sign up, get free trial credits, and buy more by UPI. You add their credits from the Admin screen.

---

## Go live in about 30 minutes

You need three accounts. Do the steps in this order.

### 1. fal.ai: the AI engine (10 min)
1. Sign up at **fal.ai** and open **Billing**. Add credit; **$20** is enough for about 450 images or 90 reels.
2. Open **API keys** and create a key. Copy it somewhere safe. This is your `FAL_KEY`.

### 2. GitHub: where the code lives (5 min)
1. Sign up at **github.com** and click **New repository**. Name it `skipper-studio` and make it **Private**.
2. Click **uploading an existing file**, then drag in **everything inside this folder** (not the folder itself). Click **Commit**.

### 3. Vercel: hosting and database (15 min)
1. Sign up at **vercel.com** with your GitHub account. Click **Add New → Project** and pick `skipper-studio`.
2. Before clicking Deploy, open **Environment Variables** and add:
   | Name | Value |
   |---|---|
   | `FAL_KEY` | the key from step 1 |
   | `AUTH_SECRET` | any 40 random letters and numbers |
   | `ADMIN_EMAILS` | your email (the one you will sign up with) |
   | `NEXT_PUBLIC_WHATSAPP` | your WhatsApp number with country code, digits only, e.g. `919800000000` |
   | `NEXT_PUBLIC_UPI_ID` | your UPI ID |
3. Click **Deploy**. The first deploy will show a database error until the next step is done. That's expected.
4. Open the project → **Storage** → **Create Database** → **Neon (Postgres)** → **Connect to project**. This adds `DATABASE_URL` for you.
5. Open **Deployments** → the latest one → **⋯ → Redeploy**.
6. Open your site, **sign up with your admin email**, and you'll see **Admin** in the menu.

**Selling commercially:** Vercel's free (Hobby) plan is for non-commercial use. Move to **Pro (about $20/month)** before you take paying customers.

**Your own domain:** Vercel → Project → **Settings → Domains** → add e.g. `studio.skipperbrands.com` and follow the DNS steps shown.

---

## Daily operation
- **Customer pays by UPI** → they send the screenshot on WhatsApp → open **Admin**, search their email or phone, enter the credits and the UPI reference, then click **Add**.
- **Failed generations refund automatically.** Jobs stuck for over 20 minutes are refunded too.
- **Images are stored by fal.ai.** Ask customers to download what they want to keep.

## Pricing and costs (edit in `lib/config.ts`)
| Action | Customer pays | Your AI cost (approx.) |
|---|---|---|
| 1 photoshoot image | 1 credit (≈ ₹10 on Starter) | $0.04 ≈ ₹3.5 |
| Marketplace pack (4 images) | 4 credits | ≈ ₹14 |
| Image edit | 1 credit | $0.04 ≈ ₹3.50 |
| 5 s reel | 5 credits | $0.21 ≈ ₹18 |
| 10 s reel | 9 credits | $0.42 ≈ ₹36 |
| 20 s reel (two 10 s clips, joined) | 20 credits | $0.84 ≈ ₹74 |

Plans: Starter ₹999 = 100 credits, Growth ₹2,499 = 300 credits. To change prices, credit costs, models, poses or scenes, edit `lib/config.ts`. After any change, commit it on GitHub and Vercel redeploys automatically.

## Before you sell: quality check (do this first)
1. Run 10–15 real SKUs (Colin trunks and vests, Just Joey tees) through every tool.
2. Check logo and waistband text, colour accuracy and fabric texture. If something is consistently off, tighten the wording in `lib/ai.ts` (`FIDELITY`, `QUALITY`, `categoryLine`).
3. fal.ai's safety filter can occasionally block innerwear images. Those jobs fail and are refunded. If it happens often on a SKU, try a different pose or a 3/4 angle.

## How the AI pipeline works (Scalio-style, tuned for garments)
Every photo runs through five steps:
1. **Garment analysis.** On upload, a vision model (Gemini 3 Flash via fal) reads the garment: type, colours, fabric, print, the **exact logo and waistband text**, seams and trims. The customer sees this as "What we'll protect" and can correct it.
2. **Category prompt set.** Each category has its own styling rules (`CATEGORY_RULES` in `lib/config.ts`). For example, men's innerwear is cropped neck to thigh like Myntra listings, and track pants are full body with a plain tee.
3. **Prompt assembly.** Garment spec, exact text, pose, scene, brand profile and (optionally) AI-enhanced direction are combined into one prompt (`lib/ai.ts`).
4. **Saved brand models.** The customer creates a model once. Their portrait is sent as a second reference image, so the same face appears on every SKU.
5. **Quality check and free retry.** Each result is compared with the real garment and scored 1–10 for colour, design, text and anatomy. Anything below 7 is regenerated once at no extra cost. Every image shows its score.

Extra AI cost per image for steps 1 and 5 is well under ₹1. Retries cost about ₹3.5 each and come out of your margin.

Optional settings: `QA_MIN_SCORE` (default 7) sets how strict the check is. `FAL_LLM` changes the vision model (default `google/gemini-3-flash-preview`), and `FAL_LLM_FALLBACK` sets the backup used if it is unavailable (default `google/gemini-2.5-flash-lite`). If garment analysis fails, check the Vercel logs for "vision model … failed". `DEMO_QA=fail` tests the retry flow in demo mode.

## What's in the app
- Landing page with pricing and a WhatsApp buy button
- Sign up / log in (email and password), with free trial credits
- Brand profile, added to every prompt
- **Fashion Photoshoot:** up to 4 photos of one garment, several poses at once, model, scene, size, 1–4 images per pose
- **Marketplace Pack:** front / back / side / close-up on white, 3:4 or 1:1
- **Reels:** 5 s, 10 s or 20 s from any image, 4 motion styles. For 20 s, the AI writes two matching 10 s shots and the app joins them; add a second photo to cut to another view halfway
- **Extra direction by voice:** speak in English on the photoshoot and reel pages (browser speech recognition, no cost; Chrome, Edge, Safari)
- **Brand models:** create once (3 credits), reuse the same face everywhere
- **Garment check panel:** AI-read details the customer can correct before generating
- **Plain styling:** only the product carries its print; the rest of the outfit stays plain (e.g. a plain white bra with a printed panty). Set by "What are you selling?"
- **Edit chat on every image:** type or speak a change (1 credit); the original is kept
- **Memory:** customers save rules after an edit or on the Brand page; admins can turn common corrections into rules for everyone
- **Quality score on every image**, with an automatic free retry
- **My Library:** every result, downloadable; one tap to make a reel from an image
- **Admin:** sign-ups, paying customers, credits sold, manual top-up
- Safeguard: child models are blocked for innerwear categories

## Not included yet (next sprint)
Online payments (Razorpay, needs KYC), password reset by email, permanent file storage (Vercel Blob), Instagram auto-posting, team accounts.

## Run on your own computer (optional)
Needs Node.js 20+. In this folder run `npm install` and then `npm run dev`, and open http://localhost:3000. With no `FAL_KEY` it runs in demo mode with a local database.
