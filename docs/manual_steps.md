# Steps that need a person

| Step | What to do | Then |
|---|---|---|
| Remaining 2022 tracking files | 21 of 64 are present. Download the other 43 from the provider's shared folder into `<data_root>/pff_wc2022/FIFA World Cup 2022/Tracking Data/` | Run `trivium senior-check` to rebuild and re-test the running and shape proxies |
| Coach or analyst review | Follow `docs/coach_review.md` | Record answers and pick the changes |
| Real phone check | Open the live site on your own phone: home, a team page, the matchup lab, offline use | Note anything slow, cut off or hard to tap |
| Custom domain (costs money) | Buy a domain and add it in the Vercel project | Set `NEXT_PUBLIC_SITE_URL` and the API's allowed web origin, then redeploy |
| App stores (costs money) | Apple Developer Program and Google Play Console accounts | Follow `web/store/checklist.md` |
