# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Founders, owners and leaders of growing small and mid-sized companies in Latin America (Argentina first) and the United States. Their operation still runs on Excel files and informal processes that were the right call early on but no longer hold up as the company grows. They come to the site to judge whether Devias is the partner to order that operation and build a custom system for it.

## Product Purpose

devias.ar is Devias' marketing site. It makes the cost of operational chaos visible, explains how Devias works, and turns that recognition into a contact request. There are two paths: the home diagnostic contact form, and a request for the paid Go/No-Go program.

Success is a qualified lead: a decision-maker who sees their own company in the problem and asks to talk.

## Positioning

"Business first, code second." Devias doesn't sell development hours; it solves business problems. It understands and orders the operation first (diagnosis with data, solution designed together with the client's team), and only then builds the system the operation needs to keep growing.

## Operating Context

- Bilingual site: Spanish (default, `/es/`) and English (`/en/`), with all copy in `src/i18n/*.json`.
- Routes: home (`/[lang]/`), Go/No-Go landing (`/[lang]/go-no-go`) and case-study pages (`/[lang]/projects/[slug]`).
- Go/No-Go program: an intensive month (S1 Immersion, S2 Diagnosis with data, S3 Solution design, S4 Decision). It delivers a prioritized roadmap, an investment and time estimate, and an honest recommendation. Its cost is credited to the project if the client goes ahead.
- Contact forms post to `/api/contact` and `/api/go-no-go`, which store leads in Supabase and send email through Resend.

## Capabilities and Constraints

- Astro 7 site with Tailwind 4, deployed on Vercel. It is static except for `/api/*` routes. The canonical host is `www.devias.ar`.
- Brand fonts (Univia Pro, Roboto, Roboto Mono) are self-hosted from `src/assets/fonts`.
- `prefers-reduced-motion` gates View Transitions; animations must respect it.

## Brand Commitments

- Name: Devias. Taglines in use: "Business first / Code second" and "Humanizing digital products — Since 2007".
- Voice: direct, second person, Rioplatense Spanish (vos: "Quiero escalar sin fricción", "decidí con claridad"). It names the client's pain plainly and doesn't hype.
- Honesty is part of the offer: "Si la respuesta es No-Go, te lo decimos. Preferimos perder un proyecto antes que una relación."
- Logos live in `public/logos/`.
- Offices: Miami, FL (Devias LLC) and Río Cuarto, Córdoba, Argentina.

## Evidence on Hand

- Three case studies in `src/data/projects.ts`: Bucked Up (e-commerce, United States), Hexagon Multivista (BIM, multinational) and Reef Check. The Bucked Up and Reef Check copy is marked provisional in the code.
- Team photography (dithered) in `public/images/team/`.
- There are no approved testimonials, client metrics, client-logo walls or press. Future work must not invent any of them.

## Product Principles

1. Name the business pain before the technology. Every surface talks about operations, margin and control before it talks about code.
2. Honesty over closing. Recommendations, estimates and No-Go answers are part of the product, not fine print.
3. Speak to the decision-maker: short, concrete, in their own words (the Excel only two people understand, the team putting out fires).
4. One clear next step per surface. Each one leads to a conversation, not a menu of options.
5. Spanish and English are equal. Every piece of copy exists in both locales.
