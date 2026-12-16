// Social proof stays EMPTY until real, publishable content is supplied (no invented clients, stats or testimonials).
// Fill these arrays and flip the matching flag in CONTENT_FLAGS (src/config.ts).

export interface Metric {
  value: number;
  suffix?: string;
  label: string;
}
export interface ClientLogo {
  name: string;
  src: string;
  width: number;
  height: number;
}
export interface Testimonial {
  quote: string;
  name: string;
  role: string;
  company: string;
}

export const METRICS: Metric[] = [];
export const CLIENT_LOGOS: ClientLogo[] = [];
export const TESTIMONIALS: Testimonial[] = [];
