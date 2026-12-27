# FirstCommit

A free, responsive GitHub issue discovery app for finding recently updated, unassigned beginner-friendly open-source issues. It uses the public GitHub REST API directly from the browser; there is no backend, database, paid API, or mock issue data.

## Features

- Searches open issues with no assignee, beginner labels, update recency, and an optional low-comment filter.
- Filters by programming language and issue labels.
- Matches a public GitHub profile using recent repositories, primary languages, and starred repository topics.
- Ranks issue cards by language/topic/star overlap.
- Caches API responses in memory and `localStorage` for 12 minutes.
- Optional personal GitHub token stored only in the current browser's `localStorage`.
- Dark/light theme, responsive cards, loading skeletons, saved issues, and rate-limit messaging.

## Requirements

- Node.js 20.9 or later
- npm

## Run locally

```bash
git clone <your-fork-url>
cd firstcommit
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Type checking and production build:

```bash
npm run typecheck
npm run build
```

The production build creates the static site in `out/`.

## Deployment: Cloudflare Workers (static assets)

FirstCommit is deployed as a static Next.js export on **Cloudflare Workers** using a manual upload. No GitHub integration, backend server, or environment variables are required.

### Build locally

```bash
npm install
npm run build
```

Next.js writes the static site to `out/`. Upload the **contents** of this folder using the Cloudflare dashboard's Workers & Pages direct-upload flow.

### Live hostname

The intended public hostname format is:

```text
https://firstcommit.<your-account-subdomain>.workers.dev
```

The account subdomain is deliberately not hard-coded here because it is configurable in Cloudflare and should not expose a personal name. After changing the account subdomain and renaming the Worker to `firstcommit`, use the exact hostname shown in Cloudflare's dashboard.

### Set a non-personal Cloudflare hostname

1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) and go to **Workers & Pages**.
2. In the Workers & Pages overview, find **Your subdomain** / **Account details** and choose **Change**.
3. Choose an available, neutral account subdomain (for example, `firstcommit-lab` or `firstcommit-project`) and confirm the change. This changes the `workers.dev` subdomain for the account, so other Workers in the same account are affected too. The old account-subdomain URLs stop routing.
4. Open the FirstCommit Worker and go to **Settings → General**. Rename the Worker to `firstcommit` if it has not already been renamed.
5. Wait for Cloudflare to activate the new route, then copy the exact URL shown in the dashboard.

Cloudflare's official guide: [Configure a workers.dev subdomain](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/).

### Other static hosts

Because this project uses `output: "export"` and all GitHub requests run in the browser, the `out/` folder can also be hosted on [Netlify](https://www.netlify.com/) or [GitHub Pages](https://pages.github.com/) using their static-site deployment workflows.

## GitHub API token (optional)

Unauthenticated GitHub API limits are shared by IP and are relatively low. For higher limits, open **API settings** in the app and paste a personal access token. Use a token with no repository permissions; FirstCommit only reads public information.

- The token is saved in `localStorage` on that browser.
- Requests go directly from the browser to `api.github.com` with the token.
- FirstCommit has no application server and does not transmit the token to a FirstCommit endpoint.
- Anyone with access to the browser profile can potentially access browser storage. Do not save a token on a shared or untrusted device.
- Remove the token from API settings to delete the local copy. You can also revoke it in GitHub settings.

## Notes and limitations

- GitHub Search API allows at most 1,000 results per search and has a stricter rate limit than core REST endpoints. The app requests up to 50 issues per search and caches responses for 12 minutes.
- Repository metadata is fetched for up to 30 distinct repositories per result set to obtain stars and primary language. Metadata failures do not prevent issue cards from rendering.
- The GitHub Search API treats multiple `label:` qualifiers as an AND condition. Selecting multiple labels therefore narrows results to issues carrying all selected labels. Clear labels and select one when the result set is too narrow.
- The profile matcher uses primary-language frequency across the user's 30 most recently updated public repositories. It uses topics included in public repository and starred-repository responses when available. This is a lightweight heuristic, not an analysis of source code.
- A GitHub issue is not actually claimed by clicking the button. The button opens the issue on GitHub; follow the project's contribution instructions and comment on the issue if the maintainers request it.
- This project does not make any claim that an issue is guaranteed to be beginner-friendly, unclaimed at the moment you open it, or still available. Re-check the issue on GitHub before investing time.

## Privacy

No FirstCommit backend receives user profiles, tokens, or search history. Profile names and public repository data are requested directly from GitHub. Local preferences, saved issue IDs, cached API responses, and the optional token are kept in browser `localStorage`.
