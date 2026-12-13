# n8n-nodes-twitterapi

Official [n8n](https://n8n.io/) community node and AI Agent tool for **[TwitterAPI.io](https://twitterapi.io)** — real-time X (Twitter) advanced tweet search, user profiles, timelines, followers, followings, replies, and trending topics with `<200ms` average latency and no X developer app required.

- **Website**: [https://twitterapi.io](https://twitterapi.io)
- **API Documentation**: [https://docs.twitterapi.io](https://docs.twitterapi.io)
- **n8n AI Agent Ready**: Supports `usableAsTool: true` for n8n v1.60+ AI Agent workflows

---

## Installation

### Option 1: Install via n8n UI (Recommended)

1. Open your n8n instance and navigate to **Settings -> Community Nodes**.
2. Click **Install a community node**.
3. Enter `n8n-nodes-twitterapi` in **npm Package Name**.
4. Acknowledge the community node prompt and click **Install**.

### Option 2: Manual / Docker Self-Hosted Installation

```bash
cd ~/.n8n/nodes
npm install n8n-nodes-twitterapi
```

Restart n8n after manual installation so the node and credentials register.

---

## Authentication

1. Sign in at **[https://twitterapi.io](https://twitterapi.io)** and copy your API key from the dashboard.
2. In n8n, create a new **TwitterAPI.io API** credential and paste your key.
3. Click **Save** — n8n automatically verifies connectivity against `https://api.twitterapi.io` using the `X-API-Key` header.

Full authentication details: [https://docs.twitterapi.io/authentication](https://docs.twitterapi.io/authentication)

---

## Using TwitterAPI.io as an n8n AI Agent Tool

`n8n-nodes-twitterapi` sets `usableAsTool: true` out of the box. In n8n **v1.60+**:

1. Add an **AI Agent** node to your canvas.
2. Click the **+** handle on the **Tool** port and search for **TwitterAPI.io**.
3. Select the resource and operation you want the agent to call (for example, **Tweet -> Advanced Search** or **User -> Get Profile by Username**).
4. Set dynamic inputs to **Defined automatically by the model** (or use `$fromAI('query', 'X search query')`) so your LLM agent can look up real-time X posts, accounts, and trends autonomously.

---

## Supported Resources & Operations

| Resource | Operation | Endpoint | Parameters |
| :--- | :--- | :--- | :--- |
| **Tweet** | **Advanced Search** | `GET /twitter/tweet/advanced_search` | `query` (required), `queryType` (`Latest` \| `Top`), `cursor` (optional) |
| **Tweet** | **Get Tweets by IDs** | `GET /twitter/tweets` | `tweet_ids` (comma-separated IDs or status URLs, up to 50) |
| **Tweet** | **Get Tweet Replies** | `GET /twitter/tweet/replies` | `tweetId` (tweet ID or status URL), `cursor` (optional) |
| **User** | **Get Profile by Username** | `GET /twitter/user/info` | `userName` (screen name without `@`, or profile URL) |
| **User** | **Get User Last Tweets** | `GET /twitter/user/last_tweets` | `userName`, `includeReplies` (`false` default), `cursor` (optional) |
| **User** | **Get Followers** | `GET /twitter/user/followers` | `userName`, `cursor` (optional) |
| **User** | **Get Followings** | `GET /twitter/user/followings` | `userName`, `cursor` (optional) |
| **Trend** | **Get Trends** | `GET /twitter/trends` | `woeid` (Where On Earth ID, default `1` Worldwide) |

### Developer-Friendly Input Normalization

- **Handles**: Leading `@` characters and full profile URLs (`https://x.com/elonmusk`) are normalized to clean `userName` values automatically.
- **Tweet IDs**: Full status links (`https://x.com/user/status/1846987139428634858`) are automatically parsed into numeric tweet IDs in both `Get Tweets by IDs` and `Get Tweet Replies`.
- **Error Handling**: Supports n8n's per-item **Continue On Fail** mode while preserving `pairedItem` lineage across batch items.

---

## Cursor Pagination Example

List endpoints (`Advanced Search`, `Get Tweet Replies`, `Get User Last Tweets`, `Get Followers`, and `Get Followings`) return cursor fields in the JSON output:

```json
{
  "tweets": [
    {
      "id": "1846987139428634858",
      "text": "Example post..."
    }
  ],
  "has_next_page": true,
  "next_cursor": "DAACCgACF_example_cursor_token"
}
```

To paginate across multiple pages in n8n:

1. Leave **Cursor** empty on the initial request (or bind it to `={{ $json.next_cursor || "" }}` inside a loop).
2. Connect an **IF** node checking `={{ $json.has_next_page === true && Boolean($json.next_cursor) }}`.
3. Route the **true** branch back into the **TwitterAPI.io** node (with a **Limit** or page counter safeguard) until `has_next_page` becomes `false`.

See [https://docs.twitterapi.io/pagination](https://docs.twitterapi.io/pagination) for detailed pagination best practices.

---

## Development

```bash
npm install
npm run build
npm test
```

---

## License

[MIT](./LICENSE) — Copyright (c) 2026 [TwitterAPI.io](https://twitterapi.io)
