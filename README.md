<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo-light.svg" alt="Screenshot Recall" width="429">
  </picture>
</h1>

You take screenshots to remember things, then never find them again. Put them in a folder, let the AI CLI you already use describe them, and find them by typing whatever you half remember.

![Searching a made-up library for "that orange cake with no flour, it was on a blue plate". The best match is shown large, with the matching words marked in yellow.](docs/screenshot.png)

*The library in this picture is invented.*

- **Search with a vague memory.** What it was for, how it looked, who was talking. Exact words are not needed.
- **Use the AI you have.** Works with Claude Code and Gemini CLI, with whatever sign-in they already use.
- **Own your data.** Plain JSON files. No database, account or build step.
- **Save anything.** There are no preset topics. Categories grow out of your images.

> [!IMPORTANT]
> The app and its files stay on your computer, but **the AI does not run there**. Each image you analyze is sent to the provider behind the CLI you choose, Anthropic or Google. Take out anything you do not want to send. See [Privacy](#privacy).

## Get started

You need:

- [Node.js](https://nodejs.org) 20.9 or newer
- [Claude Code](https://code.claude.com/docs) or [Gemini CLI](https://github.com/google-gemini/gemini-cli), installed and signed in

1. Download or clone this repository, and open a terminal in its folder.
2. Install it:

   ```sh
   npm install
   ```

3. Make a folder named `_drop` inside it, and put some images there.
4. Analyze the first 10. Use `gemini` instead of `claude` if that is what you have:

   ```sh
   npm run analyze claude 10
   ```

5. Start the app, then open <http://localhost:4321>:

   ```sh
   npm start
   ```

If you like the results, run `npm run analyze claude` for the rest. Expect about 10 to 20 seconds per image. It counts toward your CLI's usage limits or bill.

## Find something

- **Type.** Results change as you type, using a search on your own computer. It copes with typos and word endings, and marks what matched in yellow.
- **Press Enter** for a vaguer memory. Your AI reads its notes on every image and says why each result fits. This takes a few seconds or more, and counts toward your usage.

Press `/` to jump to the search box. Use the left and right arrow keys to move between open images.

Open an image to see its details, copy its text, change its category or delete it. Select a category to rename it or merge it into another.

## Analyze

```sh
npm run analyze                         # everything new
npm run analyze gemini                  # choose the AI CLI
npm run analyze claude 10               # only the next 10
npm run analyze -- "IMG 1.png" b.jpg    # only these files
npm run analyze claude redo             # analyze again, after changing the instructions
```

- Images are analyzed one at a time. Stop with Ctrl+C at any point, and run it again to continue.
- Finished images are skipped, even if you rename them.
- `redo` works on images still in `_drop`, and keeps any category you changed yourself.
- PNG, JPEG, WebP, GIF, AVIF and TIFF work. HEIC does not, so export those as JPEG first.

What the AI looks for is written in plain English in [`prompts/analyze.md`](prompts/analyze.md). Edit it to suit you.

## Settings

Edit `config.json`:

| Setting | Meaning |
|---|---|
| `harness` | The AI CLI to use when you do not name one: `claude` or `gemini`. If you run the command from inside one of them, that one is used |
| `models` | A model name for each CLI. Empty uses the CLI's own default |
| `originals` | `keep` leaves images in `_drop`. `delete` moves each one to `_processed` after its analysis is saved, and you empty that folder yourself |

With `delete`, images that failed or that the AI was unsure about stay in `_drop`. A preview is always kept. Turning it on also moves images you analyzed earlier.

If port 4321 is busy, choose another. On macOS and Linux, that is `PORT=4322 npm start`.

## Privacy

- **Analyzing** sends each image to the provider of the CLI you choose.
- **Pressing Enter in the search box** sends your words and the saved notes, not the images.
- **Typing, browsing and editing** send nothing. The app only answers to your own machine.
- The AI is asked to mask passwords, codes and card numbers in its notes. It can miss some, and the previews still show them.
- Git ignores `_drop`, `_processed` and `data`, so your images and notes are not committed by accident.

## Your data

Each image has one file in `data/items/` and one preview in `data/previews/`. Back up `data/` to keep your library.

Facts the AI added from its own knowledge are stored under `ai_added`, apart from what was visible. They may be wrong.

Deleting an image in the app removes the original, its preview and its notes from your computer, and cannot be undone. If `_drop` also holds an identical copy, the next analyze run adds it back.

## Limits

- Built and used on macOS. Linux and Windows have not been tried by hand yet.
- There is no fully local AI option yet.
- Asking the AI covers up to 600 images at once. In a larger library, the closest 600 by word search are used.

## Contribute

Bug reports, fixes and support for more AI CLIs are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). This is a personal project, so replies may be slow.

## License

[MIT](LICENSE). The bundled font, Schibsted Grotesk, is under the [SIL Open Font License](public/FONT-LICENSE.txt).
