# LPU Refill Finder

Complete editable export of source commit 5419b611e31dc6888a71153627a42716c69f3073.

## Start locally
Extract this ZIP and open the LPU-Refill-Finder folder in Codex, Antigravity or VS Code.
Install Node.js 22 or later, run `npm ci`, then run `npm start` and open http://localhost:8000.
You can also serve `dist` with a static server for map browsing. Use the Node server for Google Sign-In, reports and community verification.

The Android companion uses the same server for its public campus map and cooler data. Open the [portrait preview](http://localhost:8000/?app=android#home) or follow the [Android setup guide](android/README.md).

## Structure
- dist/index.html — editable page layout (dist is source, not generated build output)
- dist/style.css — responsive layout, light/dark themes
- dist/app.js — locations, selection, filters, markers, walking directions
- dist/routing.js and dist/walkways.json — route search and the walkable surface grid derived from the active 3D map
- dist/map.js — custom WebGL/Canvas renderer, GLB loading, camera and interaction
- dist/theme.js — animated sun/moon switch, saved preference
- dist/sidebar.js — location drawer, keyboard handling, scroll-gap fix
- dist/auth.js — shared Firebase Auth session, account dialog and authenticated API client
- server.cjs and firebase-auth.cjs — public site and data reads, protected write endpoints, Firebase Admin SDK
- firebase.json and firestore.rules — emulator configuration and Firestore access rules
- dist/locations.json — 16 sample locations
- dist/maps/LPU-Brick-Campus-lit.glb.gz — active losslessly compressed model
- public/maps/LPU-Brick-Campus-lit.glb — unpacked same model for Blender editing
- dist/hero-approved.png — approved Psyduck hero artwork
- dist/contour-texture.jpg — shared theme texture

The application is buildless HTML/CSS/JavaScript. It does not use React or Three.js. Serve dist as the website root. public is not automatically served; copy and compress edited model assets into dist/maps and update map.js if changing filenames.

## Status and limits
Latest UI: sidebar closed initially; fixed zoomed camera with auto-rotation initially off; drag, pinch, scroll and reset enabled; animated theme switch; approved image hero. Changes passed JavaScript syntax checks, but exact screenshot matching and mobile/browser QA remain outstanding.
The GLB includes baked lighting and the Canvas fallback simplifies brick materials. The 2D overview is an older render. Walking routes use the connected paths and paved approaches modeled in the 3D campus. The routes end at outdoor approaches for indoor coolers and display the floor information from the directory. Location verification labels come from the directory.

Use **Nearest cooler** or select a pin and choose **Walking directions**. Live GPS requires HTTPS or localhost and browser permission. GPS alignment is approximate. **Correct on map** lets you match a live fix to your position on a known walkway. You can plan a route without GPS by picking a map point or choosing a landmark. If there is no mapped connection, the app reports that instead of drawing a direct line.

After editing campus paths, synchronize both GLB files and run `python scripts/build-walkways.py` with NumPy and Pillow installed. The generator uses the connected outdoor network from the model's paving geometry and excludes building and obstacle footprints.

## Firebase setup

Use your existing Firebase project and web app if you have them. This export does not include a Firebase project binding. In Firebase Console, enable the Google sign-in provider, authorize the website's domain (and `localhost` for local testing), and provision the default Firestore database. Deploy `firestore.rules` with `firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`. For a shared database, merge these collection rules with its existing rules and check that no broader rule grants writes to these paths.

Set these environment variables on the Node server:

- `FIREBASE_PROJECT_ID` and `FIREBASE_WEB_API_KEY` from the Firebase web app configuration.
- `FIREBASE_AUTH_DOMAIN` if your web app uses a custom auth domain. The default is `PROJECT_ID.firebaseapp.com`.
- `FIREBASE_WEB_APP_ID` if specified in your web app configuration.

The browser uses the Firebase Web SDK from Google's CDN. The server uses Firebase Admin SDK with Application Default Credentials (ADC). Use the hosting runtime's service identity in production. For local access to a real project, use `gcloud auth application-default login` with suitable Firebase Authentication and Firestore permissions. Keep any credential files outside the repository and web root. The config endpoint returns only public web settings.

The first sign-in automatically provisions `users/{uid}` from the verified Google identity. Firestore rules permit users to read their own profile and reserve profile and verification writes for the backend. Community confirmations are stored once per account and cooler in `coolerVerifications/{coolerId}/votes/{uid}`. The published directory's verification labels are curated independently. Conditions and feedback continue to use the Node server's existing JSON storage.

The Caretaker tab is the reporting dashboard for students and administrators. Both can submit reports there or from a cooler on the map. Caretakers see Requests in place of Caretaker, and administrators can open both tabs. Requests lets staff review reports, accept pending requests, and resolve requests in progress. Reports about the same cooler and issue join its open request. Existing cooler-linked feedback is included in the queue. The request workflow and official cooler conditions are stored independently. The server checks the current Firestore role on every staff request. The Admin Dashboard shows a read-only campus overview.

In the student Caretaker tab, an active student with a positive trust score can vote once per incident. The first report counts as an approval, and other students see a voting notice. A trust score of 50 counts as one point, with vote weight capped at two points. Votes are grouped by cooler and issue type. An incident changes the displayed Caretaker condition after reaching three distinct approvals and three net points within a rolling hour. Disapprovals subtract their vote weight. Pending incidents expire when all votes age out. A confirmed condition remains visible until staff resolve its maintenance request.

### Local emulators

With Firebase CLI and Java 21 or later installed, run `firebase emulators:start --only auth,firestore --project demo-lpu-refill`. In another PowerShell window:

```powershell
$env:FIREBASE_PROJECT_ID = "demo-lpu-refill"
$env:FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099"
$env:FIRESTORE_EMULATOR_HOST = "127.0.0.1:8180"
npm start
```

Run `npm run seed:demo` in a third terminal to add **Demo Student**, **Demo Student 2–4**, **Demo Caretaker**, and **Demo Admin** to the local Google Sign-In picker. For a preview on another port, pass that port, for example `npm run seed:demo -- 8021`. Run the command again after resetting the emulators.

Open http://localhost:8000, choose **Sign In**, then **Continue with Google** and select a demo account. Sign out before switching roles. Demo Student can submit cooler reports under **Caretaker**. Demo Caretaker can work those reports under **Requests**. Demo Admin can access both tabs and the **Admin Dashboard**.

## Hosting

Run the Node server behind HTTPS for full functionality. Set `NODE_ENV=production` and use `HOST` and `PORT` as needed for your host (`HOST` defaults to `0.0.0.0` in production/Render). Optionally set `DATA_DIR` to point `accounts.json`, `feedback.json`, `conditions.json`, and `locations.json` at a writable persistent volume. Keep `.glb.gz` served as binary without automatic `Content-Encoding: gzip` because the map loader explicitly decompresses it with `DecompressionStream`. Modern browsers are required. There is no frontend build step.

### Deploying to Render

1. Push this repository to GitHub (`dist/maps/LPU-Brick-Campus-lit.glb.gz` and `public/maps/LPU-Brick-Campus-lit.glb` are tracked cleanly while large checkpoint backups and local state files are ignored).
2. In Render, choose **New -> Blueprint** (uses `render.yaml`) or **New -> Web Service** targeting your repository:
   - Build Command: `npm ci`
   - Start Command: `npm start`
   - Health Check Path: `/healthz`
   - Environment Variables: `NODE_ENV=production`, `HOST=0.0.0.0` (plus optional `FIREBASE_*` variables for Google Sign-In and optional `DATA_DIR` if using a persistent disk).

Initialize your own Git repository and set your remote before pushing.
