# Bamboo

Bamboo is a simple web and image search experience for curious minds. No search
API key or paid subscription is required. Open linked sources to check facts,
context, and image licensing.

## Panda summaries

Click the thinking panda button next to the search box to open a small window
above the first result. The `/api/panda` function asks Mistral AI for its
fastest available model and asks it to "give a short but long summary,
efficiency written for somebody searching about" your query, then shows the
reply in the window.

## Deploy on Vercel

1. Import this repository into Vercel.
2. Add an `AI_API_SECRET` environment variable containing your
   [Mistral AI](https://mistral.ai) API key (required for panda summaries only).
3. Deploy.

The static site is served from the repository root and `/api/search` is a Vercel
serverless function. Search requests are made from the function, so upstream
endpoints are not exposed to the browser.

For local development, use the [Vercel CLI](https://vercel.com/docs/cli) with
`vercel dev`. Run the dependency-free API checks with `npm test` on Node.js 20 or
later.
