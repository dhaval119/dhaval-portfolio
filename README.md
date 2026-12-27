# Dhaval Soni — Interactive Canvas Portfolio

Interactive Figma-canvas-inspired portfolio for **Dhaval Soni** (UI/UX Designer, Android & Full-Stack Web Developer) with:
- Canvas zoom-in boot & side-by-side artboard pan transitions
- Interactive resizable portrait frame, global Figma hover inspector, SVG bezier process node graph, and giant letter spotlight footer
- Firebase (`dvdv-7d301`) visitor geo/device tracking, contact form click & enquiry logging, and email delivery logs
- Brevo transactional auto-reply & owner notification via Vercel Serverless Function (`/api/send-email`)
- Secure Admin Dashboard (`#/admin`) with live country bar charts, interactive monthly calendar, enquiry viewer, and email logs
- Full SEO (`JSON-LD`, `sitemap.xml`, `robots.txt`) + AI Search (`llms.txt`)

## Deploy to Vercel (via GitHub)

1. Push this folder to a GitHub repository (`.env.local` is gitignored so secrets stay safe).
2. Import the repo in **Vercel** (Framework Preset: **Other** / Static + Serverless `api/`).
3. Add these **Environment Variables** in Vercel Project Settings:
   - `BREVO_API_KEY` = your Brevo API key
   - `BREVO_SENDER_EMAIL` = `sonidhaval2468@gmail.com`
   - `BREVO_SENDER_NAME` = `Dhaval Soni`
   - `ADMIN_EMAIL` = `sonidhaval2468@gmail.com`
   - `ADMIN_PASSWORD` = your admin password
   - `ADMIN_SESSION_SECRET` = a long random string
4. Update **Firestore Rules** in Firebase Console (`dvdv-7d301`) so visitors can log visits/enquiries and the admin dashboard can read them:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /portfolio_visits/{id} { allow read, create: if true; }
       match /portfolio_events/{id} { allow read, create: if true; }
       match /portfolio_enquiries/{id} { allow read, create: if true; }
       match /portfolio_email_logs/{id} { allow read, create: if true; }
     }
   }
   ```
   *(For stricter security, lock `read` behind Firebase Auth or a server-side Admin SDK endpoint.)*
