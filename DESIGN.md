---
name: YALUNE
description: The quiet beauty of individuality.
colors:
  forest: "#1f3a2e"
  forest-deep: "#16291f"
  forest-soft: "#2b4a3c"
  gilt: "#c9a96e"
  gilt-ink: "#7d6234"
  gilt-pale: "#e6d6b4"
  ivory: "#f5f1eb"
  ivory-deep: "#ece5da"
  plinth: "#e4dbcd"
  line: "#ddd3c4"
  espresso: "#3b2a20"
  muted: "#6e5f54"
  sage: "#b9c4bc"
  success: "#4f6b3a"
  danger: "#a3402b"
typography:
  display:
    fontFamily: "Cormorant Garamond, ui-serif, Georgia, serif"
    fontSize: "clamp(2.6rem, 11vw, 5.25rem)"
    fontWeight: 400
    lineHeight: 0.98
    letterSpacing: "0em"
  headline:
    fontFamily: "Cormorant Garamond, ui-serif, Georgia, serif"
    fontSize: "clamp(2.2rem, 4.5vw, 3.5rem)"
    fontWeight: 400
    lineHeight: 1.08
    letterSpacing: "0em"
  title:
    fontFamily: "Cormorant Garamond, ui-serif, Georgia, serif"
    fontSize: "23px"
    fontWeight: 500
    lineHeight: 1.375
  sign:
    fontFamily: "Cormorant Garamond, ui-serif, Georgia, serif"
    fontSize: "22px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.32em"
  body:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0.01em"
  label:
    fontFamily: "Jost, ui-sans-serif, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.24em"
rounded:
  none: "0px"
spacing:
  gutter-sm: "16px"
  gutter-md: "24px"
  gutter-lg: "40px"
  section-sm: "80px"
  section-md: "112px"
  section-lg: "144px"
components:
  button-primary:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.ivory}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.forest-deep}"
    textColor: "{colors.gilt-pale}"
  button-gilt:
    backgroundColor: "transparent"
    textColor: "{colors.ivory}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-gilt-hover:
    backgroundColor: "{colors.gilt}"
    textColor: "{colors.forest-deep}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.espresso}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-secondary-hover:
    textColor: "{colors.forest}"
  button-dark:
    backgroundColor: "{colors.espresso}"
    textColor: "{colors.ivory}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-dark-hover:
    backgroundColor: "{colors.forest}"
  input:
    backgroundColor: "rgb(255 255 255 / 0.6)"
    textColor: "{colors.espresso}"
    rounded: "{rounded.none}"
    padding: "12px 16px"
    height: "48px"
  status-badge:
    backgroundColor: "transparent"
    textColor: "{colors.gilt-ink}"
    rounded: "{rounded.none}"
    padding: "4px 10px"
---

# Design System: YALUNE

## Overview

**Creative North Star: "Rue Vitrine"**

The storefront is its own boutique front on a Paris street. A forest-painted façade carries the sign, the shop window and the footer; gilt is the lettering and the mouldings on that paint; behind the glass is an ivory interior where the bags sit on deeper-ivory plinths in fixed 4:5 frames. The visitor stops at the window, reads the sign and steps inside. Every surface belongs to one of those three materials: painted joinery, gilt, or ivory shelving.

Density is unhurried. Sections breathe on 80 to 144px of vertical rhythm, headlines are set large in Cormorant Garamond, and the Jost voice underneath is the shop assistant: small, plain, helpful. Signage (the wordmark, the craft step names, the closing on Our Story) is Cormorant capitals with very wide tracking. Nothing is rounded, nothing floats, and the only gradient on the storefront is the window light falling across the hero photograph.

Motion is authored, rare and reveal-only. Home has one scrubbed "stepping inside" moment as the window scrolls away; Our Story has a thin gilt crescent that rises and draws itself once, with its blocks fading up as they enter. Everything is visible without JavaScript and at rest under reduced motion.

**Key Characteristics:**
- Three materials only: forest façade, gilt lettering and hairlines, ivory interior.
- Square everything: plaques, fields, swatches, badges, frames (0px radius).
- Flat surfaces; depth is drawn with gilt mouldings and window joinery, not shadow.
- Bags always sit in 4:5 frames on ivory-deep.
- Large Cormorant headlines with no label above them; Jost for everything functional.
- One authored motion per page, reduced-motion safe.

## Colors

A restrained three-material palette: deep forest paint, champagne gilt, and warm ivory, with espresso for reading.

### Primary
- **Façade Forest** (#1f3a2e): the painted ground of the header fascia, the window surround, full-width bands (craft, "The feeling") and the footer; also the filled primary plaque and active filter marks on ivory.
- **Joinery Forest** (#16291f): the window frame's mullion border, hover state of the primary plaque, the darkest stop of the window light, and the overlay scrim behind the filter sheet (at 50%).
- **Lit Forest** (#2b4a3c): the lit centre of the window glass on desktop (radial window light). Reserved for that light; not a general surface.

### Secondary
- **Champagne Gilt** (#c9a96e): lettering and hairlines on forest only: the wordmark, signage, mouldings, the window bead, footer column heads, the crescent motif, gilt plaque frames, the cart count chip.
- **Gilt Ink** (#7d6234): the gilt tone when it must be read on ivory: arrows, list markers in help pages, the small crescents on ivory, "Photo coming soon", the shipped badge, review stars, and the focus ring everywhere.
- **Pale Gilt** (#e6d6b4): soft lettering on forest (hero subline, sill shelf names, hover state of façade links and icons) and the text-selection highlight.

### Neutral
- **Interior Ivory** (#f5f1eb): the page ground and every interior section; the lettering colour on forest plaques.
- **Plinth Ivory** (#ece5da): the ground of every product and category frame, image placeholders, the signature-piece band and the newsletter band.
- **Plinth Stone** (#e4dbcd): defined as the deeper plinth step; reserved, not currently used by any surface.
- **Shelf Line** (#ddd3c4): hairline dividers, field borders, toolbar rules, accordion rules.
- **Espresso** (#3b2a20): primary reading text and headlines on ivory; the dark plaque.
- **Muted Umber** (#6e5f54): secondary text on ivory (descriptions, counts, colour names), 5.4:1 on ivory.
- **Sage** (#b9c4bc): secondary text and resting icon colour on forest, 6.9:1 on forest.
- **Olive Success** (#4f6b3a) and **Brick Danger** (#a3402b): order status and form errors only.

Legacy alias tokens `cream`, `sand`, `tan`, `cognac`, `cognac-dark` and `saddle` are mapped onto ivory, line, gilt, forest, forest-deep and espresso for older admin and auth screens. They are aliases, not brand colours; new surfaces use the names above.

### Named Rules
**The Gilt Ink Rule.** Champagne gilt is never small text on ivory (2:1). When gilt must be read on an ivory ground, use Gilt Ink (5.1:1).

**The Lettering, Not Fill Rule.** Gilt is lettering, hairlines and frames. It becomes a fill only as a hover response on a gilt plaque or as the tiny cart count chip; it is never a surface behind body text.

**The Three Materials Rule.** A surface is forest paint, gilt detail or ivory interior. Forest bands are bounded by gilt mouldings top and bottom.

## Typography

**Display Font:** Cormorant Garamond (with ui-serif, Georgia)
**Body Font:** Jost (with ui-sans-serif, system-ui)

**Character:** A high-contrast Garamond for the sign and the headlines, softened by italics for the brand line; a calm geometric sans that does the work of a shop assistant underneath.

### Hierarchy
- **Display** (400, clamp(2.6rem, 11vw, 5.25rem), 0.98): the italic brand line lettered on the shop window, and the Our Story hero wordmark in signage capitals.
- **Headline** (400, clamp(2.2rem, 4.5vw, 3.5rem) up to clamp(2.4rem, 6vw, 4.75rem) for feature statements, 1.02 to 1.08, balanced): every section heading; an italic phrase in forest or gilt may carry the emphasis.
- **Title** (500, 21 to 26px, snug): product names on cards, category names, the mobile menu shelves (40px, 400).
- **Sign** (500, uppercase, 0.32em tracking; wordmark 0.34em): the YALUNE wordmark, craft step names, signage moments on forest. Trailing tracking is cancelled with a matching negative right margin so it centres.
- **Body** (400, 15 to 17px, 1.65, 0.01em): descriptions and service copy; reading columns cap at 68ch (help and legal pages at 16.5px / 1.75).
- **Label** (500, 11px, 0.24em, uppercase): plaque labels, navigation, filter legends, badges (10px), form labels (0.2em).

Prices use tabular lining numerals.

### Named Rules
**The Heading Carries Itself Rule.** Storefront sections never put a tracked label or eyebrow above a heading; the heading stands alone. (A legacy eyebrow style survives for admin and auth screens only.)

**The Signage Rule.** Wide-tracked Cormorant capitals are reserved for signage: the wordmark and short names lettered on forest. Running text is never set in signage.

## Layout

A 1280px container (max-w-7xl) with gutters of 16px on phones, 24px from 640px and 40px from 1024px; help and legal pages use a 68ch reading column. Desktop compositions sit on a 12-column grid with deliberate asymmetry: a headline across six columns, its supporting copy in five columns starting at column eight, aligned to the bottom.

Vertical rhythm is 80px sections on phones, 112px from 640px and 144px for feature sections on large screens. Product grids are two columns on phones and three (shop) or four (home rows) on desktop, with generous row gaps (48 to 64px); the home best-sellers row becomes a snap-scrolling strip at 72vw per card on phones.

The header is a sticky forest fascia between two 5px gilt mouldings: 80px tall on phones and 104px on desktop at the top of the page, compressing to 56px / 64px after 32px of scroll with the wordmark scaling down. The home window takes the first viewport: a 4:5 photograph on phones with the lettering on the lower glass, a split display on desktop (lettering left, photograph right). The shop places a 220px sticky filter rail beside the grid on desktop and a bottom sheet on phones. Product pages split seven columns of gallery to five of sticky details.

## Elevation & Depth

The system is flat. Depth is drawn, not cast: gilt mouldings (a 1px gilt border with a finer inset line at 45% gilt) bound every forest band and the fascia, and the shop window is a 10px forest-deep joinery border with a 1px gilt bead and inset dark and gilt rings. Overlays (mobile menu, filter sheet, photo viewer) are full or edge-anchored panels on a forest-deep scrim, not lifted cards.

### Shadow Vocabulary
- **Floating chat** (`box-shadow: 0 8px 24px -8px rgb(22 41 31 / 0.55)`): the fixed WhatsApp button only, so it reads above content it overlaps.

### Named Rules
**The Drawn Depth Rule.** Surfaces carry no drop shadows. Separation comes from a gilt moulding, a joinery frame, a shelf line or a change of material. The floating chat button is the single exception.

## Shapes

Every edge is square (0px radius): plaques, fields, selects, colour swatches, badges, the cart chip, image frames and the floating chat button. Borders are 1px hairlines in shelf line on ivory or gilt on forest. Product imagery is always clipped to 4:5; the Instagram grid is the one square crop. The recurring silhouette is the thin crescent moon, a single non-scaling gilt hairline, used on Our Story as a motif (on forest in gilt, on ivory in gilt ink).

## Components

### Buttons
Glass-door plaques: square, a 1px frame, small tracked capitals.
- **Shape:** square (0px), minimum 48px tall, 14px 28px padding; a small variant is 40px tall at 10px label.
- **Primary:** forest fill and frame with ivory lettering; on hover the fill deepens to joinery forest and the lettering turns pale gilt.
- **Gilt (on forest):** transparent with a gilt frame and ivory lettering; on hover it fills gilt with forest-deep lettering. This is the window's call to action.
- **Secondary:** transparent with a 30% espresso frame; on hover frame and lettering turn forest.
- **Dark / Danger:** espresso fill turning forest on hover; danger is a 40% brick frame that fills brick on hover.
- **Transitions:** background, colour and border over 300ms ease-out; disabled plaques sit at 50% opacity.
- **Text link:** forest text with a gilt hairline underline offset 4px; on hover the text and underline both go to forest.

### Chips
- **Colour chips:** square 40px-tall chips with a 1px shelf-line frame, a 14px square swatch and the colour name; hover turns the frame forest. Out-of-stock swatches carry an ivory diagonal strike.
- **Status badge:** square 1px-framed label at 10px tracked capitals, coloured per state (pending muted on line, confirmed forest, paid success, shipped gilt ink on gilt, delivered forest fill, cancelled brick).

### Cards / Containers
- **Product card:** a 4:5 frame on plinth ivory with no border or shadow; the second photograph fades in over 700ms on hover and the image eases to 1.04 scale over 1200ms. Name in Cormorant title below, price in tabular body, up to four square swatches. A "Back soon" plate sits top-left when sold out.
- **Category shelf:** the same 4:5 frame, then the name and a gilt-ink arrow over a shelf line that turns forest on hover.
- **Placeholder:** plinth ivory with a gilt Y and "Photo coming soon" in gilt ink; never a broken frame.

### Inputs / Fields
- **Style:** square, 1px shelf-line border, 60% white fill over ivory, 48px tall, 15px espresso text, muted placeholder.
- **Focus:** border turns forest and the fill goes solid white; keyboard focus elsewhere is a 2px gilt-ink outline offset 3px.
- **Labels:** 11px tracked capitals in espresso above the field.

### Navigation
- **Fascia:** the sign is centred in gilt between two mouldings; Shop and Our story sit left as 11px tracked labels in sage, account and bag icons right, all turning pale gilt on hover. The cart count is a square gilt chip with forest-deep numerals.
- **Mobile menu:** a full-screen forest panel: the wordmark in signage, a moulding, the shelves as 40px Cormorant links, service links as tracked labels on gilt hairlines at the foot. Opens with a 400ms drop-in.
- **Sill:** under the home window, the four shelves run as tracked pale-gilt labels on a moulding, divided by 30% gilt hairlines.

### Shop Window (signature)
The home hero: a 10px joinery frame with a gilt bead around a lit photograph. On phones the window light darkens the lower glass so the italic brand line, the pale-gilt subline and the gilt plaque are lettered over the photo; on desktop the left panes carry the lettering under a radial window light. The lettering settles in on load (1100ms, 110ms stagger). On scroll the window eases outward to 1.035 and dims to 72% while the ivory interior rises 56px into place, scrubbed to scroll, used once.

### Moulding Band (signature)
Forest bands (craft steps, Our Story chapters, footer) open and close with a 5px gilt moulding. Inside, grids of steps are divided by 1px gilt hairlines at 30% rather than cards.

### Crescent (signature, Our Story)
A thin crescent drawn as one non-scaling hairline. In the hero it rises 28px over 2600ms while its line draws over 3200ms, once; elsewhere it is static, optionally with a faint full-moon halo at the closing.

## Do's and Don'ts

### Do:
- **Do** set every plaque, field, swatch, badge and frame square (0px radius).
- **Do** use Gilt Ink (#7d6234) whenever a gilt tone must be read on ivory; keep Champagne Gilt (#c9a96e) for lettering and hairlines on forest.
- **Do** bound every full-width forest band with a 5px gilt moulding top and bottom.
- **Do** put every bag in a 4:5 frame on Plinth Ivory (#ece5da).
- **Do** let a section heading stand alone, large in Cormorant, with its copy beside or below it.
- **Do** keep motion reveal-only and once: ease-out-quint (cubic-bezier(0.22, 1, 0.36, 1)) or power3.out over about 1.1 to 1.2s, slower (2.6 to 3.2s) only for the Our Story crescent, gated on prefers-reduced-motion with content visible by default.
- **Do** use the secondary text tone of the ground: Muted Umber on ivory, Sage on forest.

### Don't:
- **Don't** use rounded corners or pill buttons anywhere on the storefront.
- **Don't** set Champagne Gilt as small text on ivory.
- **Don't** put a tracked label or eyebrow above a storefront heading.
- **Don't** add drop shadows to cards, panels or sheets; the floating chat button is the only shadowed element.
- **Don't** use gradients except the window light across the hero photograph.
- **Don't** fill a surface with gilt behind text; gilt fills only on a gilt plaque's hover and the cart count chip.
- **Don't** add a second scroll-driven moment to a page that already has one.
- **Don't** use the legacy alias names (cream, sand, tan, cognac, cognac-dark, saddle) on new storefront surfaces.
