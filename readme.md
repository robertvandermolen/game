# Game

Sports analytics game project.

Temporary landing page: https://robertvandermolen.github.io/game/

The Git remote is `https://github.com/robertvandermolen/game.git`, so this
project's Pages base path is `/game/`. The landing page declares that base
and loads assets relative to it. Only `site/` is published.

Every push to `main` runs `.github/workflows/pages.yml` to deploy to GitHub
Pages. You can also run it manually from the repository's Actions tab.

Pages is enabled with GitHub Actions as the publishing source. Hosting for
this private repository is included in the owner's existing GitHub Pro plan;
no plan upgrade or additional hosting service is needed. The workflow uses a
standard Ubuntu runner for Pages and retains its small deployment artifact
for one day.

If setup needs to be repeated:

1. For hosting on GitHub Free, the repository must be public. Private-repository
   Pages requires an eligible paid GitHub plan.
2. In this repository's **Settings → Pages → Build and deployment**, select
   **GitHub Actions** as the source. No custom domain is needed.
3. After enabling Pages, open **Actions → Deploy to GitHub Pages → Run workflow**
   on `main` if a deployment has not already started.

This is a project site. The workflow does not modify the separate
`robertvandermolen.github.io` repository or its Pages settings. If that personal
site has a custom domain, GitHub may redirect this project's URL to the same
domain under `/game/`; the deployment's environment link shows the active URL.

The simulation has not been started. When adding it later, keep asset paths
relative to `/game/`. Client-side routing should use hash routes (for example,
`/game/#/team`) unless a separate Pages-compatible routing strategy is added;
GitHub Pages does not provide application server rewrites.
