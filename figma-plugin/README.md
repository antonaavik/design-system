# Send to Code

Figma plugin that sends the variables of the Design-System file to GitHub as a pull request, with the token files and the CSS made from them. It uses no AI.

## Set up (each person, once)

1. In the project folder: `npm ci`, then `npm run build:plugin`.
2. In the Figma desktop app, open the Design-System file. Choose **Plugins → Development → Import plugin from manifest…** and pick `figma-plugin/manifest.json`.
3. Run **Send to Code** and paste a GitHub token. Create it as a fine-grained token for this repository only, with read and write access to **Contents** and **Pull requests**, and an expiry date.

The first run adds a **Send to Code** button to the file. From then on, find it in the properties panel on the right when nothing is selected.

After pulling changes to `variables/` or `figma-plugin/`, run `npm run build:plugin` again.

## Plugin ID

`manifest.json` has a made-up ID. To get a real one, create a new plugin in the Figma desktop app and copy the `id` from the manifest it makes. Do this before the team starts using the plugin: saved GitHub tokens belong to the ID, so everyone has to enter theirs again after it changes.

## How it works

- `src/variables/flow.mjs`: read → check the rules → compare with GitHub → review → send
- `src/variables/pull-request.mjs`: the PR for variables. It adds commits to an open `figma/variables-…` PR, or opens a new one. It never force-pushes or writes to the main branch.
- `src/shared/github-api.mjs`: calls GitHub and explains errors, for any feature
- `config.json`: the repository and Figma file it works with
- `../variables/`: rules, token files, CSS and change list, shared with the `figma-variables` skill and the Tokens check on GitHub
