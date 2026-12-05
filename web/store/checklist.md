# Before submitting (nothing is submitted without the owner's go-ahead)

Owner actions
- [ ] Apple Developer Program account (99 USD a year) and Google Play Console account (25 USD once).
- [ ] Final app id (now app.trivium.profiles) and app name check on both stores.
- [ ] A privacy contact address on the store pages.
- [ ] A hosted API URL set as NEXT_PUBLIC_API_URL at build time; that origin allowed in the service's CORS list together with capacitor://localhost and https://localhost.
- [ ] iOS: App Store Connect API key added to Codemagic, bundle id registered, distribution certificate and profile created (Codemagic can do this automatically).
- [ ] Android: upload keystore created (keep it safe; losing it blocks updates) and added to the CI secrets.
- [ ] Google Play: new personal accounts must run a closed test with a minimum number of testers for a minimum time before production. Check the current numbers on Google's help page when you start.

Already prepared
- [x] Icons and splash screens for both platforms (assets/ and the generated native folders)
- [x] Privacy policy page, privacy manifest, data safety and app privacy answers
- [x] Listing text and review notes
- [x] Build workflows: .github/workflows/android.yml, codemagic.yaml

## Release steps

Android (Google Play)
1. Create the Play Console account, then **Create app**: name Trivium, default language English, App, Free.
2. Complete the questions under Policy and App content using `store/privacy-declarations.md` and the privacy page address of the live site.
3. Store listing: text from `store/listing.md`, icon `assets/icon-only.png`, phone screenshots from `store/screenshots/iphone-6.1/` (any 16:9 to 9:16 phone screenshots work).
4. Testing, Closed testing: create a track, add testers by email, upload `trivium-release.aab`, start the test. Keep the required number of testers opted in for the required days (see Google's help page).
5. After the closed test, apply for production access in the console and upload the same or a newer build.
6. Keep `trivium-upload.jks` and its password safe. Leave Play App Signing on: Google holds the key that signs what users install, and a lost upload key can be reset.
7. Each later release needs a higher `versionCode` in `android/app/build.gradle`.

iPhone (App Store)
1. developer.apple.com, Certificates, Identifiers and Profiles, Identifiers, +: App ID, type App, description Trivium,
   explicit bundle id `app.trivium.profiles`, no extra capabilities.
2. App Store Connect, Apps, +, New App: iOS, name Trivium, English, that bundle id, SKU `trivium`.
3. App Store Connect, Users and Access, Integrations, App Store Connect API, +: access App Manager. Download the `.p8`
   file (offered once); note the Key ID and Issuer ID.
4. codemagic.io: sign up with GitHub, add the `ehis04/trivium` repository (it reads `codemagic.yaml`). Use a personal
   account, which has the free build minutes.
5. Codemagic, Team settings, Team integrations, Developer Portal, Connect: key name exactly `trivium`, Issuer ID, Key
   ID, the `.p8` file.
6. Team settings, codemagic.yaml settings, Code signing identities, iOS certificates, Generate certificate: type Apple
   Distribution, key `trivium`. Download it and its password (offered once), then add it with Choose a .p12 file.
7. developer.apple.com, Profiles, +: App Store Connect distribution, app id `app.trivium.profiles`, that certificate.
   Then in Codemagic, Code signing identities, iOS provisioning profiles, Fetch profiles.
8. Application settings, Environment variables: add `API_URL` (the data service address) in a group named `trivium`.
9. Start the `ios-testflight` workflow. The build is uploaded to TestFlight.
10. Install from TestFlight and check it. Then complete App Privacy (`store/privacy-declarations.md`), the listing and
    screenshots, choose the build and submit for review.
