# Visual checks

```
Screenshots written to docs/screenshots/

## Typography after (first screen, 1440px)
  family Instrument Serif: 2
  family Inter Variable: 57
  size 112px: 30
  size 13px: 22
  size 17px: 7
  weight 400: 25
  weight 600: 34
## Typography after (all pages)
  family Instrument Serif: 2
  family Inter Variable: 741
  size 10.8333px: 5
  size 112px: 30
  size 13px: 408
  size 17px: 273
  size 19.89px: 4
  size 40px: 23
  weight 400: 477
  weight 600: 266

## Grid 1440px: 12 columns, 24px gap, left margin 72px
  on a column line: logo @72px, headline @72px, sentence @72px, button @72px, card fan column @842px, section heading @72px, footer text @72px
  off the grid: none
  characters per line in long paragraphs: 61, 32, 33, 33, 32, 62, 63, 64, 62, 60, 61, 45, 49, 45, 59, 63 (limit 65)

## Grid 390px: 4 columns, 16px gap, left margin 20px
  on a column line: logo @20px, headline @20px, sentence @20px, button @20px, card fan column @20px, section heading @20px, footer text @20px
  off the grid: none
  characters per line in long paragraphs: 43, 37, 38, 38, 37, 57, 45, 46, 44, 43, 43, 37, 40, 37, 36, 58 (limit 65)

## Colours and contrast
  Text on background: #15162b on #f6f6fb = 16.50:1 pass (needs 4.5:1)
  Soft text on background: #555872 on #f6f6fb = 6.44:1 pass (needs 4.5:1)
  Button text on accent: #ffffff on #5650e4 = 5.73:1 pass (needs 4.5:1)
  Accent on background (active marks): #5650e4 on #f6f6fb = 5.32:1 pass (needs 3:1)
  Line on background (non-text): #d9dae8 on #f6f6fb = 1.29:1 pass (needs 1:1)
  Hero text on dark: #f1f2fa on #0d0e1a = 17.19:1 pass (needs 4.5:1)
  Hero soft text on dark: #a4a7c2 on #0d0e1a = 8.12:1 pass (needs 4.5:1)
  Button on dark background: #5650e4 on #0d0e1a = 3.35:1 pass (needs 3:1)
  Focus ring on dark: #8f8cff on #0d0e1a = 6.73:1 pass (needs 3:1)

## Contrast during the dark-to-light scroll (text colour vs the background at that moment, whenever the text is visible)
  hero text (softest colour) lowest: 8.12:1
  next section text (softest colour) lowest: 6.44:1

## Headline reveal: everything finished by 1195ms; aria-label "Plan your degree around what you love.", 28 split letters hidden from screen readers
## Keyboard: focus on "Universities", ring = rgb(246, 246, 251) 0px 0px 0px 2px, rgb(86, 80, 228) 0px 0px
## Press: transform while held = matrix(0.97, 0, 0, 0.97, 0, 0) (0.97 = matrix(0.97, 0, 0, 0.97, ...))
## Frame rate while scrolling (this laptop, headless Chrome): 60 fps
## JavaScript off: headline still shows "Plan your degree around what you love."
## Touch: tapping the main button opened #/planner
## Reduced motion: headline opacity at once = 1, card layer transform after scroll = none, rules shown as a list of 5
```
