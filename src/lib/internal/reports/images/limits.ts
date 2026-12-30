// Limits for the pictures of a report. They live HERE (not in the database) so they can be
// changed without a migration; the database only keeps a loose ceiling (bucket 5 MB).
export const IMAGE_LIMITS = {
  maxPerReport: 10,
  /** What a person may upload: it is compressed before being stored. */
  maxUploadBytes: 10 * 1024 * 1024,
  /** Pictures are scaled down to this width (never enlarged). Email is ~600 px, so 2x for sharp screens. */
  maxWidth: 1600,
  maxCaption: 500,
  maxAlt: 300,
} as const;
