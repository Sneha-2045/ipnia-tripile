# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/05f56559-dc00-495c-bcda-49aff7423d12

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/05f56559-dc00-495c-bcda-49aff7423d12) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/05f56559-dc00-495c-bcda-49aff7423d12) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/tips-tricks/custom-domain#step-by-step-guide)

## Global Careers job search (JSearch / RapidAPI)

Global Careers searches are proxied by the IPNIA backend through OpenWeb Ninja JSearch on RapidAPI. Configure these variables on the **Render backend** only:

```ini
JSEARCH_API_KEY=<RapidAPI key subscribed to JSearch>
JSEARCH_API_HOST=jsearch.p.rapidapi.com
JSEARCH_API_BASE_URL=https://jsearch.p.rapidapi.com
JSEARCH_MONTHLY_CREDIT_LIMIT=200
JSEARCH_BILLING_CYCLE_START_DAY=1
```

Set the monthly credit limit to the plan allowance you purchased (200 is the Basic-plan default) and set the cycle start day to match the RapidAPI subscription billing period. Results are cached in MongoDB; the shared credit guard counts pages requested across all users and backend instances. Search pagination uses JSearch cursors. Do not add `JSEARCH_API_KEY` to Vercel or any `VITE_*` variable. Vercel needs the existing `VITE_API_URL` pointing to the Render API; retain all other existing provider variables on the backend where their integrations already run. The backend `.env.example` is the source for local configuration.

JSearch provider documentation: [API docs](https://www.openwebninja.com/api/jsearch/docs) and [RapidAPI listing](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch).
