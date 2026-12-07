# Cook Better Co. phone apps (App Store + Google Play)

The website and the apps are **one codebase**. These apps are thin native shells that open
the live site (`https://cookbetterco.vercel.app`) full screen. That means:

- Change the website, and the apps change too. No app update needed for new recipes, fixes or design changes.
- Accounts, saved recipes, the weekly meal plan, rewards and the Kroger connection are the same everywhere.
- On phones the site already switches to the app layout (bottom tabs: Home, Recipes, Plan, Grocery, You).

You only need to rebuild and resubmit the apps when you change something in this `mobile/` folder
(the icon, the app name, the website address, or a native feature).

## What's in here

| Path | What it is |
| --- | --- |
| `capacitor.config.json` | App name, app ID (`com.cookbetterco.app`), and the website the app opens. |
| `ios/` | The Xcode project for the App Store. |
| `android/` | The Android Studio project for Google Play. |
| `assets/` | The source icon and splash screen. Run `npm run icons` after changing them. |
| `www/offline.html` | The screen people see if the app opens with no internet. |

## One-time setup

You'll need:

1. **Apple Developer Program**: $99 a year, at https://developer.apple.com/programs/enroll/. Enrolling as a business needs a D-U-N-S number (free, can take a few days).
2. **Google Play Console**: a one-time $25, at https://play.google.com/console/signup.
3. **A Mac with Xcode** (free from the Mac App Store) to build the iPhone app. Apple only allows iPhone apps to be built on a Mac.
4. **Android Studio** (free, Mac or Windows) to build the Android app.
5. **Node.js 24 or newer**, from https://nodejs.org.

Then, in a terminal inside this `mobile/` folder:

```bash
npm install
npx cap sync
```

## Build and test

**iPhone:** `npx cap open ios` opens Xcode. Pick your team under *Signing & Capabilities*, plug in an iPhone (or pick a simulator) and press ▶.

**Android:** `npx cap open android` opens Android Studio. Press ▶ to run it on a phone or emulator.

Things to check on a real phone before submitting:

- Sign in, sign out, create an account.
- Connect Kroger, and make sure you land back in the app signed in to Kroger.
- Add groceries to the Kroger cart.
- Plan a few meals on the website, then open the Plan tab in the app. They should match.
- Start guided cooking and let a timer run.
- Turn on airplane mode and open the app. You should see the "You're offline" screen.

## Submitting to the stores

**App Store (iPhone):**
1. In Xcode: *Product → Archive*, then *Distribute App → App Store Connect*.
2. In https://appstoreconnect.apple.com: create the app, add screenshots (6.7" and 6.5" iPhone), a description, a privacy policy URL, and fill in the privacy "nutrition label" (account email and name, purchase history from Kroger orders).
3. Submit for review. Apple usually replies within a day or two.

**Google Play (Android):**
1. In Android Studio: *Build → Generate Signed App Bundle*. Create an upload key and **back it up somewhere safe**. You can't update the app without it.
2. In the Play Console: create the app, upload the `.aab`, add screenshots, a description, the privacy policy URL and the Data safety form.
3. New personal developer accounts must run a closed test with at least 12 testers for 14 days before the app can go public. Business (organization) accounts don't have this rule.

### A heads-up about Apple review

Apple sometimes rejects apps that are "just a website" (guideline 4.2). This app has a real app layout,
guided cooking with timers, a weekly planner and works with your Kroger account, which helps. If Apple pushes back,
the usual fix is adding one or two native features, such as push notifications ("time to start dinner")
or a home-screen widget for tonight's meal. Both can be added here without touching the website.

## Changing things later

- **Different website address** (for example `https://cookbetterco.com`): change `server.url` in `capacitor.config.json` and the "Try again" link in `www/offline.html`, then `npx cap sync` and resubmit. Use the same address as the `KROGER_REDIRECT_URI` setting on Vercel, so Kroger sign-in returns to the app's own address.
- **New icon or splash screen:** replace the files in `assets/`, then run `npm run icons` and `npx cap sync`.
- **App ID** (`com.cookbetterco.app`): pick it before your first upload. It can't change once the app is in a store.
