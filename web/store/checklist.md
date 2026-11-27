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
