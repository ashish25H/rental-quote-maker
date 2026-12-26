# Rental Quote Maker

A small web app for solo party-rental operators. Turn a customer request into editable rental items, choose quote or invoice, and print the finished document or save it as a PDF from the browser.

## Run on localhost

1. Use Node.js 22.12 or newer and run `npm ci`.
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` using a free-tier key from [Google AI Studio](https://aistudio.google.com/api-keys). The key stays on the server. Manual line-item entry also works without a key.
3. Run `npm run dev` and open [localhost:5173](http://localhost:5173). The Vite dev server runs the same extraction handler that Netlify deploys.

Run `npm run build` to build the static frontend into `dist/`.

## Demo

1. Click **Use example**, then **Extract with AI**. The request lists 30 folding chairs at 4 each, 3 tables, and delivery at 40.
2. Replace the sample request with `25 for tables` and click **Extract with AI** again. The existing table row should show 3 at 25 each and the document total should be `235.00`.
3. Choose **Quote** or **Invoice** and add a customer or reference if you like. When the document is ready, **Print quote** or **Print invoice** appears below the total and readiness message.

Use a sample request or omit personal details when trying extraction. The pasted request is sent to Gemini. The document details entered separately stay in the browser.

## Deploy

The included `netlify.toml` sets the build command, publish directory, functions directory, and Node version. For a Git-connected project that supports Functions-scoped variables, set `GEMINI_API_KEY` as a production Functions secret in Netlify.

The hackathon demo uses a manual production deployment with a deploy-only secret. With the Netlify CLI signed in and linked to the project, set `GEMINI_API_KEY` in your terminal session and run:

```sh
npm ci
npm run build
netlify deploy --prod --no-build --skip-functions-cache --secret-env "GEMINI_API_KEY=$GEMINI_API_KEY"
```

Open the live URL and repeat the demo to verify the production integration after each deployment.
