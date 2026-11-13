# Turn on visitor analytics (free, no cookies, no code change)

Do this on the personal laptop, before posting, so you can see which platform brings players.

1. Sign in at https://dash.cloudflare.com.
2. Go to **Workers & Pages** and open the project **kursikushti**.
3. Open the **Metrics** tab (on some accounts it is under **Analytics**) and click **Enable** for **Web Analytics**. Cloudflare adds its small, cookie-free script for Pages projects automatically, so no code change is needed.
4. Redeploy if Cloudflare asks: upload the same `site/` contents again, or wait for the next deployment.
5. Check after an hour. The dashboard shows visits, top pages, countries, and the "referrer", meaning which site sent each visitor (linkedin.com, t.co for X, reddit.com, news.ycombinator.com and so on).

The wording in Cloudflare's dashboard changes from time to time. If these labels don't match, search the Cloudflare docs for "Web Analytics Pages".

## Optional: track each post separately
Add a tag to the link in each post, for example:
- LinkedIn: https://kursikushti.pages.dev/?src=linkedin
- X: https://kursikushti.pages.dev/?src=x
- Reddit: https://kursikushti.pages.dev/?src=reddit-webgames

The game ignores the tag, and Web Analytics shows each tagged address as its own page. Plain links work too; the referrer usually tells you enough.
