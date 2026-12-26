import type { Season, View } from '@shurfa/core';

/** Every language must fill in all of these, or the build fails. */
export interface Texts {
  readonly brand: string;
  readonly intro: string;
  readonly rooms: string;
  readonly upTo: string;
  readonly sun: string;
  readonly morning: string;
  readonly evening: string;
  readonly free: string;
  readonly none: string;
  readonly list: string;
  readonly flat: string;
  readonly area: string;
  readonly squareMetres: string;
  readonly price: string;
  readonly back: string;
  readonly balcony: string;
  readonly view: string;
  readonly views: Readonly<Record<View, string>>;
  readonly noSun: string;
  readonly stand: string;
  readonly leave: string;
  /** Next to a dark window and on its page. */
  readonly sold: string;
  readonly reserve: string;
  readonly name: string;
  readonly confirm: string;
  readonly sending: string;
  /** Placeholder: {until}. */
  readonly reserved: string;
  readonly release: string;
  readonly taken: string;
  readonly failed: string;
  readonly demo: string;
  readonly plan: string;
  readonly play: string;
  readonly time: string;
  readonly season: string;
  readonly seasons: Readonly<Record<Season, string>>;
  /** Read aloud instead of the 3D view. */
  readonly scene: string;
  readonly noWebgl: string;
  readonly language: string;
}
