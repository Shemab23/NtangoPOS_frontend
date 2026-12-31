# NtangoPOS — Home page image prompts

Every picture on the public home page is a **large image with copy and buttons
laid over it**. The shipped files are SVG placeholders drawn for the layout
(`public/images/home/hero-placeholder.svg`, `contact-placeholder.svg`). When
the final images are generated or photographed:

1. Save them in `public/images/home/` using the file names below.
2. Update the `src` (and `alt`) in `src/data/home.ts`:
   - `homeHero.image` → `/images/home/hero-counter.jpg`
   - `homeContact.image` → `/images/home/contact-shopfront.jpg`
3. Nothing else changes; overlay buttons use `.overlay-glass` (light glass) and
   the dark gradient scrims in `home-hero.tsx` / `home-contact.tsx`, so keep
   the left third of each picture calm and uncluttered.

## Shared art direction

- **Place:** a real Rwandan neighbourhood shop — Kigali or a growing town.
  Android tablet or phone on the counter, not a legacy till.
- **People:** one or two shopkeepers or customers, relaxed and natural, at
  medium distance (not tight portraits). Prefer showing hands and posture over
  frontal faces; skin tones range across Rwandan complexions.
- **Palette (keep total colour small):** warm plaster / cream walls and
  surfaces, deep enamel green `#0f5c3a` for the shop's fittings, soft amber
  `#e08a1e`–`#f6d29f` for sunlight and small accents, charcoal ink `#141917`
  for shadows. Avoid neon, heavy teal, candy red and purple.
- **Light:** soft natural daylight or golden-hour sun with gentle shadows. No
  harsh HDR, no heavy lens flare, no night scenes for the hero.
- **Finish:** modern editorial product photography, 35–50 mm look, shallow but
  readable depth of field, crisp detail on the tablet and goods, subtle grain.
- **Safety strips for overlays:**
  - hero: keep the **left ~45%** visually simple (wall, shadow, out-of-focus
    shop interior) because white headline copy and two buttons sit there.
    Keep the right side richest (counter, tablet, shopkeeper).
  - contact: keep the **left ~50%** calm and slightly dark; the shopfront's
    sign and door belong on the right half.
- **Avoid:** any readable brand names or third-party logos, legible text on
  screens (screens can glow with simple green/cream blocks), currency symbols
  other than RWF, watermarks, distorted hands, motor scooters crossing the
  frame, and over-saturated "stock photo" smiles to camera.

## 1. Hero — `hero-counter.jpg`

- **Layout slot:** `/` hero, full-bleed background (1600 × 1000, 16:10; a
  wider 1920 × 1080 crop must also work since the section is `min-h` driven).
- **Suggested file:** `public/images/home/hero-counter.jpg`
- **Data field:** `homeHero.image` in `src/data/home.ts`.

**Prompt**

> Editorial photograph inside a small, well-kept Rwandan neighbourhood shop in
> Kigali, late morning. A Black Rwandan woman shopkeeper in her thirties,
> wearing a cream shirt and a deep enamel-green apron, stands behind a tidy
> counter and taps a rugged Android tablet mounted on a simple stand; the
> tablet screen glows with abstract green and cream sale blocks (no readable
> text). Next to it sit a small white receipt printer and a woven basket of
> tomatoes and leafy greens. Behind her, cream plaster walls and wooden
> shelves hold neatly stacked flour sacks, cooking oil bottles, soap bars and
> milk cartons in muted green, amber and cream packaging. Warm daylight
> enters from a window on the right showing soft green hills. The left half of
> the frame is a calm, darker plaster wall and out-of-focus shelf, leaving
> clean negative space for white overlay text. 35 mm lens, f/2.8, natural
> light, warm plaster (#f3ede1), deep green (#0f5c3a), soft amber (#e08a1e),
> charcoal shadows. No readable text, no brand logos, no watermark. 16:10,
> high resolution.

**Negative prompt / do not include:** neon colours, dark night lighting, a
computer monitor or cash register, close-up face staring at camera, messy
clutter, readable signage, distorted fingers, extra limbs.

## 2. Contact / Get Set Up — `contact-shopfront.jpg`

- **Layout slot:** `#contact` section, full-bleed background of a tall panel
  (1400 × 900, 14:9, subject on the right half).
- **Suggested file:** `public/images/home/contact-shopfront.jpg`
- **Data field:** `homeContact.image` in `src/data/home.ts`.

**Prompt**

> Editorial photograph of a small neighbourhood shopfront in Kigali, Rwanda,
> at golden hour. A single-storey shop with cream plaster walls, a deep
> enamel-green timber awning with narrow cream stripes, and a plain deep-green
> signboard with no readable lettering. A warm-lit window on the right shows
> shelves of flour sacks, cooking oil, soap and produce; a green door stands
> open with a soft interior glow. Terracotta pots with leafy plants flank the
> entrance, and a small chalkboard A-frame with abstract chalk lines sits on
> the pavement. A street lamp glows faintly on the left. Rolling green hills
> and a low amber sun sit behind the roofline. The left half of the frame is
> mostly shaded street and wall, slightly darker, leaving calm space for white
> overlay copy and three translucent buttons. 35 mm lens, f/4, warm golden-hour
> light, cream plaster (#f3ede1), deep green (#0f5c3a), amber (#e08a1e,
> #f6d29f), charcoal (#141917). No readable text, no brand logos, no
> watermark. 14:9, high resolution.

**Negative prompt / do not include:** busy crowds, cars blocking the entrance,
modern glass office towers, neon signage, readable shop names, English text
covered in typos, night scene.

## 3. Optional — "How to get started" step band

The three steps currently sit on a deep enamel-900 band with icon seals and no
photo. If a picture is wanted later, use it as a thin full-width band behind
the heading only (keep the three step cards on a solid tint).

- **Suggested file:** `public/images/home/steps-band.jpg` (2000 × 700, 20:7)
- **Data field:** add to `homeSteps` in `src/data/home.ts` when wiring.

**Prompt**

> Wide cinematic photograph of a shopkeeper's hands in a Rwandan shop: on the
> left, a smartphone lying on a wooden counter with a glowing chat screen
> (abstract green and cream bubbles, no readable text); on the right, the same
> counter with a tablet showing an abstract grid of product tiles. Warm cream
> plaster background, deep enamel-green cloth, small amber details, soft
> morning light from the left. Shallow depth of field, calm composition with
> the middle third slightly darker for a heading overlay. 20:7 crop, 35 mm
> lens, natural light, no readable text, no logos.

## 4. Optional — partner directory banner

`/partners` and the home "Partner shops" band currently use a calm tinted
panel with monogram seals from live data (no photo needed). A generic banner
can be added later:

- **Suggested file:** `public/images/home/partners-banner.jpg` (2000 × 700, 20:7)

**Prompt**

> Wide editorial photograph of a bright, tidy Rwandan mini-market aisle:
> wooden shelves stocked with flour, rice sacks, cooking oil, soap and fresh
> produce in cream, green and amber packaging, soft daylight from the left,
> no people in focus, no readable text or logos. The left third is calm and
> slightly darker for overlay copy. 35 mm lens, f/4, natural light, warm
> plaster walls, deep green accents. 20:7 crop.

## After swapping

- Keep `alt` text truthful to what the final photo shows (update the `alt`
  strings in `src/data/home.ts` if the subject changes).
- Check contrast: run the page at 360 px, 768 px and 1440 px wide; overlay text
  must stay readable and buttons must keep a visible edge over the image.
- If an image fails to load, the section still shows its copy on the plaster
  background (no broken layout) — that is the offline fallback variant.
