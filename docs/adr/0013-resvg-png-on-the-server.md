---
title: resvg draws PNGs on the server, with its own fonts
tags: [adr]
date: 2026-12-27
status: accepted
---

# resvg draws PNGs on the server, with its own fonts

Agents see images as PNG, not SVG, and the server has no browser to rasterize with. We chose **resvg** (`@resvg/resvg-js`, MPL-2.0): a renderer made for SVG, about 4 MB, native code with builds for the platforms of our Docker image, drawing off the main thread. sharp is better maintained but brings over 18 MB and takes its fonts from the system; a headless browser is far heavier than the rest of the server.

The server ships its fonts (`server/fonts/`, about 1 MB, SIL Open Font License) and never reads the machine's: the Docker image has none, and an image is the same everywhere. Roboto draws the text, being in the app's font list and close to the widths the model estimates; Inter draws what Roboto lacks, such as arrows and check marks.

> [!warning] What this costs
>
> - Emoji and scripts other than Latin, Greek and Cyrillic show as empty boxes in these PNGs; the agent is told so. The app's own PNG export uses the browser's fonts and is not concerned.
> - resvg-js has had no stable release since 2.6.2. It only reads SVG this server wrote, so a flaw in it is hard to reach; `server/src/png.ts` is the only file that knows it, should it need replacing.
> - Encoding a PNG runs on the main thread: about 0.1 s for the largest, during which the sync waits.
