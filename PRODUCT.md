# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Plain HTML, CSS and JavaScript with a small Node server. No framework, build step or database. JSON files only.

## Users
People who take screenshots constantly (tools, movies, website design, anything) and can never find them again. They come back at their computer with a vague memory of something they saw.

## Product Purpose
Turn a folder of screenshots into something you can recall from. Success: you type whatever you half remember and the right image comes back.

## Positioning
The AI CLI you already use reads the images. The record is detailed enough that the image itself can be deleted.

## Operating Context
Drop images in a folder, run one npm command, open the local app. Most images are tall phone screenshots, often of short videos, mixed with small crops and some wide ones.

## Capabilities and Constraints
- Works with Claude Code and Gemini CLI. Others can be added.
- One category per image plus free tags. Categories grow from the images, with no preset topics.
- Facts added by the AI are always shown apart from what was visible.
- Originals are kept or moved out, by setting. A preview always stays.
- The app can change an image's category and rename or merge categories. It can delete one image at a time, after asking. No uploads or accounts.
- Runs locally. Images and searches sent to an AI go to that CLI's provider, and the app must say so.

## Brand Commitments
Name: screenshot-recall. Open source, MIT.

## Product Principles
- Recall first: a messy description must work as well as exact words.
- No assumed topics: it has to fit anyone's screenshots.
- The images lead.
- Never blur what was seen with what the AI added.

## Accessibility & Inclusion
Keyboard use, visible focus, light and dark mode, phone-sized windows.
