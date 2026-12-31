// src/core/sample/sample.ts
// The sample document every new portfolio starts from (scope.md 4.8).
// This is the single source of truth; sample.md mirrors it for reference.

export const SAMPLE = `---
template: sketchbook
name: Alex Morgan
short_name: Alex
role: Product Designer & Front-end Developer
headline: I design and build calm, useful {word}.
location: Lisbon, Portugal
pronouns: they/them
availability: Open to freelance from March
email: hello@example.com
resume: /samples/cv.pdf
links:
  github: https://example.com/github
  linkedin: https://example.com/linkedin
  dribbble: https://example.com/dribbble
theme:
  mode: auto
site:
  description: Placeholder portfolio of Alex Morgan, a product designer who also writes front-end code.
footer:
  note: Placeholder footer note. Replace everything here with your own words.
sketchbook:
  cover_subtitle: a working journal
  cover_color: indigo
  band_color: vermilion
  rotating_words: [products, interfaces, tools, websites]
  about_doodles: [cup, sun]
  spreads:
    northwind-coffee-rebrand:
      layout: collage
      paper: dot
      tape: kraft
      date: March 2025
      highlight: more legible
      stickers:
        - { text: "2025", shape: circle, color: mustard }
      annotations:
        - { text: the sleeve that started it all, target: 0, arrow: curve-left }
    tandem-banking-app:
      layout: screens
      paper: grid
      note: setup 9 -> 4 min
bento:
  featured: [tandem-banking-app, quiet-docs]
editorial:
  paper: a4
  max_pages: 2
---

Placeholder intro. I'm a designer who also writes the front-end, usually in small teams. Currently independent, previously at a studio you might know.

## About

![Placeholder portrait of Alex Morgan](/samples/portrait.svg)

Placeholder bio. I move between product design, design systems and front-end code, and I care most about the small details that make software feel calm.

Before going independent I spent four years at [Studio Placeholder](https://example.com).

- Currently: Learning letterpress
- Reading: Placeholder book title
- Based in: Lisbon

## Now

Placeholder: building a small design-system kit for non-profits, and cycling to work every day.

## Projects

A handful of projects from the last few years.

### Tandem Banking App
year: 2025
role: Product designer
discipline: Product
tags: Mobile, Design system, Research
cover: ![Placeholder: three phone screens showing a shared budget](/samples/tandem-cover.svg)
link: [Case study](https://example.com)
Timeline: 12 weeks
Team: 3 designers, 6 engineers

Redesigning shared accounts for couples and housemates, cutting setup time in half.

Placeholder overview of the brief, the constraints and my role across research and UI.

![Placeholder: onboarding screen](/samples/tandem-1.svg)
![Placeholder: shared balance screen](/samples/tandem-2.svg)
![Placeholder: split payment screen](/samples/tandem-3.svg)

#### Outcomes
- Placeholder: setup time down from 9 to 4 minutes in testing.
- Placeholder: 32 components contributed to the design system.

### Northwind Coffee Rebrand
year: 2025
role: Brand designer (lead)
client: Northwind Coffee (placeholder)
discipline: Branding
tags: Identity, Packaging, Type
cover: ![Placeholder: coffee bag with a rounded serif wordmark on terracotta](/samples/northwind-cover.svg)
Timeline: 10 weeks

A warmer, more legible identity for a small-batch roaster, from wordmark to cup sleeves.

Placeholder paragraph. We started with [a week in the roastery](https://example.com) to see how the brand is really used.

![Placeholder: wordmark explorations on a grid](/samples/northwind-1.svg "Early wordmark explorations.")

> Placeholder quote: it finally looks like the coffee tastes.
> -- Owner, Northwind

### Quiet Docs
year: 2024
role: Designer and developer
discipline: Open source
tags: TypeScript, Static sites, Accessibility
cover: ![Placeholder: a documentation page with a calm sidebar](/samples/quietdocs-cover.svg)
link: [GitHub](https://example.com/github)
link: [Live demo](https://example.com)

A tiny documentation-site generator that turns a folder of Markdown into an accessible, fast site.

Placeholder: why I built it, the design decisions, and what 400 GitHub stars taught me about writing READMEs.

### Night Garden
year: 2023
role: Illustrator
discipline: Illustration
tags: Editorial illustration, Print
cover: ![Placeholder: moonlit leaves and moths in dark blue](/samples/nightgarden-cover.svg)

Twelve nocturnal botanical illustrations for a seasonal riso print run.

![Placeholder: moth on a fern](/samples/nightgarden-1.svg)
![Placeholder: night-blooming flower](/samples/nightgarden-2.svg)

## Experience

### Independent
role: Product designer & developer
dates: 2023 - present
location: Lisbon

Product and front-end work for small companies and cultural clients.

### Studio Placeholder
role: Senior Product Designer
dates: 2019-04 - 2023-01
location: London
link: https://example.com

- Led the design system used across six client products.
- Mentored two junior designers.

### Example Product Co.
role: Product Designer
dates: 2017-09 - 2019-03
location: Remote

## Education

### Placeholder School of Design
degree: BA Communication Design
dates: 2013 - 2016
location: Porto

## Skills

- Design: Product / UI, Design systems, Prototyping, Illustration
- Code: HTML, CSS, TypeScript, React
- Tools: Figma, Blender, Procreate

## Contact

### Let's make something.

Placeholder: I'm taking on a small number of projects for spring.

P.S. Open to freelance from March.
`;
