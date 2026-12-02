# For Zoe — interactive birthday surprise

A small, cinematic, tap-through birthday world in 13 scenes:

1. **Gift tag**: torn kraft paper that rips open
2. **Before we met**: drag Baby Zoe and Baby Tina together
3. **Toast**: a framed photo of you two → drag a glass over to clink → “Happy birthday, my girl · cheers! 干杯！”
4. **Film roll**: pull/tap → frames come out one by one in story order (photos + videos), the empty frame last
5. **Travel map**: plane between your places → memory cards → Las Vegas · Red Rock “to be continued” → boarding pass → heart
6. **How well do you know me?**: Wavelength-style dial, 3 questions
7. **3 wishes**: scratch-off ticket
8. **Slot machine**: coupons
9. **The gift**: doorbell → box opens → PS5 rises out → P.S.
10. **A letter**: tap scraps → each adds a cake layer and a paragraph of the letter (Chinese) → strike the match
11. **Make a wish**: the “24” cake → blow out the candles → ↺ play it again

(The camera-sticker and bouldering scenes are still in `js/app.js` but not in the running order — add `camera` / `climb` back into `SCENES` to bring them back.)

## Personalise it

Everything lives in **`js/config.js`**: names, the age, every line of text, photos, places (lat/lon), coupons, and cake notes. Lines marked ✎ are placeholders for you to rewrite in your own voice.

Photos go in `photos/`, then you reference them, e.g. `{ src: "photos/first-climb.jpg", label: "first climb" }`.
An empty `src` shows a soft placeholder with the label.

Optional music: drop an mp3 into `audio/` and set `music: "audio/our-song.mp3"`.

## Preview locally

```bash
cd Birthday && python3 -m http.server 5178
```
Then open http://localhost:5178. Jump to any scene with `#0` … `#10` in the URL, or use ← / → keys.
After editing, bump the `?v=` numbers in `index.html` (or hard-refresh) so the browser doesn't serve cached files.

## Share it

It's a static site with no build step, so any static host works (e.g. Netlify Drop: drag the `Birthday` folder in).
Photos become public at whatever URL you choose, so use an unguessable link and don't push this folder to a public repo.
