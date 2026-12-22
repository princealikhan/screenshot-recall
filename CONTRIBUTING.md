# Contributing

Thanks for helping. This is a small personal project, so small changes are the easiest to accept. For anything bigger than a fix, open an issue first, so you do not spend time on something that does not fit.

## Never share your screenshots by accident

Do not attach your own screenshots, or files from `data/`, to an issue or pull request. Make an invented image that shows the same problem. Before you commit, check that `git status` lists nothing from `_drop`, `_processed` or `data`.

## Set up

```sh
npm install
npm test
npm start
```

The tests use invented data, and do not call an AI or touch your library.

## Find your way around

[AGENTS.md](AGENTS.md) maps which file to edit for each kind of change, how to prove it worked, and the rules the project keeps. It is written for AI agents and people alike.

## Add an AI CLI

1. Copy `src/harnesses/claude.js` or `gemini.js`, and name it after the new CLI.
2. Export these four things:

   | Export | What it is |
   |---|---|
   | `command` | The program to run |
   | `insideEnv` | An environment variable that is set when a person is working inside that CLI |
   | `request({ prompt, image, model })` | Returns `{ args, stdin }`. `image` is a JPEG buffer, also saved as `image.jpg` in the folder where the command runs. It is missing for searches |
   | `reply(stdout)` | Returns the AI's text, or throws an error that says what went wrong |

3. Turn its tools off, or make it read-only. Text inside a screenshot must never be able to run anything.
4. List it in `src/harnesses/index.js`, and add its default model to `config.json`.
5. Analyze one invented image, and ask one question in the app. Say in the pull request that you did both.

A CLI that runs a vision model on the person's own computer would be especially useful.

## Change what the AI records, or how search works

Measure it before and after, because one good example proves little. AGENTS.md explains how to write recall checks and run `npm run check`. Put both scores in the pull request, but not the checks themselves if they describe your own images.

## Before you open a pull request

- `npm test` passes.
- New logic has a small test.
- You looked at changes to the app at desktop and phone width, in light and dark mode.
- You added no framework, build step or dependency. If you think one is needed, open an issue first.
- The README still matches what the tool does.

By contributing, you agree that your work is released under the [MIT License](LICENSE).
