// src/templates/meta.ts — static metadata for all 4 templates (UI + 4.6 matrix).

import type { TemplateMeta } from "./types";

export const TEMPLATE_META: Record<string, TemplateMeta> = {
  sketchbook: {
    id: "sketchbook",
    name: "Sketchbook",
    description: "A hardcover diary you flip through, with scrapbook spreads.",
    bestFor: "Designers, illustrators",
    previewStrategy: "reload",
    printable: false,
    shows: {
      about: true, now: false, projects: true, experience: true, education: false,
      skills: true, contact: true, custom: false, photo: true, resume: true, phone: false,
    },
  },
  minimal: {
    id: "minimal",
    name: "Minimal Developer",
    description: "Dark, two-column: sticky identity on the left, content on the right.",
    bestFor: "Developers",
    previewStrategy: "morph",
    printable: false,
    shows: {
      about: true, now: true, projects: true, experience: true, education: true,
      skills: true, contact: true, custom: true, photo: false, resume: true, phone: false,
    },
  },
  bento: {
    id: "bento",
    name: "Bento Grid",
    description: "Modular cards of different sizes; light and dark.",
    bestFor: "Designers and devs",
    previewStrategy: "morph",
    printable: false,
    shows: {
      about: true, now: true, projects: true, experience: true, education: false,
      skills: true, contact: true, custom: true, photo: true, resume: true, phone: false,
    },
  },
  editorial: {
    id: "editorial",
    name: "Editorial CV",
    description: "Big serif typography, black and white, print-ready.",
    bestFor: "CVs, academics",
    previewStrategy: "morph",
    printable: true,
    shows: {
      about: true, now: false, projects: true, experience: true, education: true,
      skills: true, contact: false, custom: true, photo: true, resume: false, phone: true,
    },
  },
};

export const TEMPLATE_ORDER = ["sketchbook", "minimal", "bento", "editorial"] as const;
