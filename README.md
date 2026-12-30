# The First Sip

An interactive concept site: open the can, pour the glass, take the sip. Made by Jacob Onyinyechi Joy.

![A cold, wet Coca-Cola can beside the word Thirsty?](cover.jpg)

**[Open the live site](https://first-sip-jacobjoy.netlify.app)**

## What you do

- **Scroll to pour.** The glass fills over ice as you scroll down, and empties again as you scroll up.
- **Open the can.** One button gives you the hiss, the spray and the start of the pour. Sound only plays if you ask for it.
- **Stir the bubbles.** Near the end you are inside the drink, and the bubbles move away from the mouse.

## How it is made

- **One continuous picture.** Three photos and two pour clips, all on black, are joined by one moving camera. There is no 3D model.
- **140 pour frames** (70 on a phone). A tiny version of the pour loads first for slow connections. Only the frames near your scroll position are kept ready, so the page stays light on a phone.
- **Plain HTML, CSS and JavaScript.** No framework. I set the direction and built it with AI tools.
- **Checked at 28 points of the scroll.** On computer and phone sizes, and with reduced motion, for readable text and errors.

## Things to know

- This is a concept, not a real campaign. It is not affiliated with or endorsed by The Coca-Cola Company, which owns the Coca-Cola trademarks.
- The photos and clips are free-licence, from Unsplash and Pixabay.
- The phone checks used a phone-sized browser window, not a range of real phones.

![The glass being filled over ice](pour.jpg)

## Files

- `site/` is the whole website. No build step.
- `lab/` holds the preview server (`node lab/serve.mjs`) and the checks. The checks need Google Chrome, FFmpeg and `npm install` in `lab/`.

## Where things came from

- Can photos: Unsplash (Unsplash License). Pour footage: TPMotion on Pixabay (Pixabay Content License), https://pixabay.com/videos/id-80136/ and https://pixabay.com/videos/id-79908/
- Can opening: "Soda can - Open" by Khrinx, CC0. Ice: "Ice Cubes Glass Shake 05" by Glitchedtones, CC0. The fizz is made by the page's own code.
- Lettering: Bricolage Grotesque (SIL Open Font License).
- These licences cover the photos, not the Coca-Cola trademark shown in them, so please do not reuse them as a real campaign.
