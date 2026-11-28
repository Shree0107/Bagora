import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { button, container } from "@/components/ui/styles";
import { Crescent } from "@/components/story/Crescent";
import { StoryMotion } from "@/components/story/StoryMotion";
import { STORE_TAGLINE } from "@/lib/config";

const description =
  "YALUNE: genuine leather handbags imagined in Paris and crafted in India. The quiet beauty of individuality.";

export const metadata: Metadata = {
  title: { absolute: "Our Story — YALUNE" },
  description,
  alternates: { canonical: "/our-story" },
  openGraph: { title: "Our Story — YALUNE", description, type: "article" },
  twitter: { card: "summary_large_image", title: "Our Story — YALUNE", description },
};

// Owner-supplied copy (2026-11-28). Do not add facts, people, dates or awards.
const PROMISES = [
  "Genuine leather, always — and we'll tell you exactly what it is.",
  "Thoughtful design that lasts beyond seasons.",
  "Care in every detail, from the first stitch to the moment you open the box.",
];

const h2 = "font-display text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02]";
const lead = "font-display text-[clamp(1.6rem,3.6vw,2.4rem)] leading-[1.25]";

export default function OurStoryPage() {
  return (
    <StoryMotion>
      {/* ───────────── Hero ───────────── */}
      <section aria-labelledby="story-title" className="relative overflow-hidden bg-forest text-ivory">
        <div className={`${container} flex min-h-[78svh] flex-col items-center justify-center py-20 text-center sm:py-28`}>
          <Crescent draw className="moon-rise h-16 w-16 text-gilt sm:h-20 sm:w-20" />
          <h1
            id="story-title"
            className="sign mt-10 text-[clamp(3.25rem,14vw,8.5rem)] leading-none tracking-[0.3em] text-gilt [margin-right:-0.3em]"
          >
            YALUNE
          </h1>
          <p className="mt-8 font-display text-[clamp(1.5rem,4.5vw,2.5rem)] text-ivory italic">{STORE_TAGLINE}</p>
        </div>
        <div className="moulding h-[5px]" aria-hidden />
      </section>

      {/* ───────────── The name ───────────── */}
      <section aria-labelledby="name-title" className="bg-ivory">
        <div className={`${container} py-20 sm:py-28 lg:py-36`}>
          <div data-fade className="max-w-3xl">
            <h2 id="name-title" className={`${h2} text-espresso`}>
              The name
            </h2>
            <p className={`${lead} mt-8 text-espresso`}>YALUNE is born from two words, and two worlds.</p>
          </div>

          <div data-fade className="mt-14 grid items-start gap-10 sm:mt-20 lg:grid-cols-[1fr_auto_1fr] lg:gap-16">
            <dl>
              <dt className="font-display text-[clamp(2.6rem,7vw,4.5rem)] leading-none text-forest italic">&ldquo;Yaazh&rdquo;</dt>
              <dd className="mt-5 max-w-md text-[17px] leading-relaxed text-muted">
                — the ancient Tamil harp, whose music has carried the art and soul of Tamil craft for more than two thousand years.
              </dd>
            </dl>
            <Crescent className="hidden h-14 w-14 self-center text-gilt-ink lg:block" />
            <dl>
              <dt className="font-display text-[clamp(2.6rem,7vw,4.5rem)] leading-none text-forest italic">&ldquo;Lune&rdquo;</dt>
              <dd className="mt-5 max-w-md text-[17px] leading-relaxed text-muted">
                — the moon in French, quiet, graceful and timeless above the rooftops of Paris.
              </dd>
            </dl>
          </div>

          <div data-fade className="mt-16 max-w-3xl border-t border-line pt-10 sm:mt-24">
            <p className={`${lead} text-espresso`}>
              Together, they become Yalune: the harmony of Tamil craftsmanship and Parisian elegance.
            </p>
            <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
              Like music, it is felt more than seen. Like the moon, it stays beautiful beyond seasons and trends.
            </p>
          </div>
        </div>
      </section>

      {/* ───────────── The feeling ───────────── */}
      <section aria-labelledby="feeling-title" className="bg-forest text-ivory">
        <div className="moulding h-[5px]" aria-hidden />
        <div className={`${container} grid gap-12 py-20 sm:py-28 lg:grid-cols-12 lg:py-36`}>
          <div data-fade className="lg:col-span-6">
            <h2 id="feeling-title" className={`${h2} text-gilt`}>
              The feeling
            </h2>
            <p className={`${lead} mt-8 text-ivory`}>
              A Yalune bag is not made to shout. It is made to be <em className="text-gilt-pale">felt</em>.
            </p>
          </div>
          <div data-fade className="max-w-md space-y-5 self-end text-[17px] leading-relaxed text-sage lg:col-span-5 lg:col-start-8">
            <p>The soft weight of leather in your hand. The calm of knowing everything you need is close.</p>
            <p>The small, private smile when someone asks, &ldquo;Where is your bag from?&rdquo;</p>
            <p className="text-ivory">
              It goes with you to work, to dinner, to the moments you&apos;ll remember, and quietly becomes part of your story.
            </p>
          </div>
        </div>
      </section>

      {/* ───────────── Made for her ───────────── */}
      <section aria-labelledby="her-title" className="bg-ivory">
        <div className={`${container} grid gap-10 py-20 sm:py-28 lg:grid-cols-12 lg:py-36`}>
          <div data-fade className="lg:col-span-5">
            <h2 id="her-title" className={`${h2} text-espresso`}>
              Made for her, and only her
            </h2>
          </div>
          <div data-fade className="max-w-xl lg:col-span-6 lg:col-start-7">
            <p className="text-[18px] leading-relaxed text-muted">Every woman has her own way of walking through the world.</p>
            <p className="mt-5 text-[18px] leading-relaxed text-muted">
              Yalune is made for the woman who doesn&apos;t follow trends, but chooses what feels true to her.
            </p>
            <p className={`${lead} mt-10 border-l border-gilt pl-6 text-espresso italic`}>
              Elegant without effort. Strong without noise. Unmistakably herself.
            </p>
          </div>
        </div>
      </section>

      {/* ───────────── The craft ───────────── */}
      <section aria-labelledby="craft-title" className="bg-forest text-ivory">
        <div className="moulding h-[5px]" aria-hidden />
        <div className={`${container} grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-12 lg:gap-16 lg:py-36`}>
          <div data-fade className="lg:order-2 lg:col-span-5 lg:col-start-8">
            <div className="window-frame relative aspect-[4/5] overflow-hidden bg-forest-deep">
              <Image
                src="/products/city-leather-backpack-3.webp"
                alt="Close-up of pebbled leather and gold-tone zips"
                fill
                sizes="(min-width: 1024px) 38vw, 100vw"
                className="object-cover"
              />
            </div>
          </div>
          <div data-fade className="lg:order-1 lg:col-span-6">
            <h2 id="craft-title" className={`${h2} text-gilt`}>
              The craft
            </h2>
            <p className="mt-8 max-w-xl text-[18px] leading-relaxed text-ivory">
              Each Yalune bag is imagined in Paris and crafted in India by skilled leather artisans, with the same patience that once
              shaped the Yaazh.
            </p>
            <p className="mt-8 border-y border-gilt/40 py-5 font-display text-[clamp(1.35rem,3vw,1.75rem)] leading-snug text-gilt-pale italic">
              Cutting, stitching, finishing, inspecting — step by step, by hand.
            </p>
            <p className="mt-8 max-w-xl text-[17px] leading-relaxed text-sage">
              Genuine leather, chosen for its character. Details you notice only up close.
            </p>
            <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-ivory">Made slowly, so it can stay with you for years.</p>
          </div>
        </div>
      </section>

      {/* ───────────── Our promise ───────────── */}
      <section aria-labelledby="promise-title" className="bg-ivory">
        <div className={`${container} py-20 sm:py-28 lg:py-36`}>
          <h2 data-fade id="promise-title" className={`${h2} text-espresso`}>
            Our promise
          </h2>
          <ul className="mt-12 border-t border-gilt/60">
            {PROMISES.map((p) => (
              <li data-fade key={p} className="flex items-start gap-5 border-b border-gilt/60 py-8 sm:gap-8 sm:py-10">
                <Crescent className="mt-1 h-7 w-7 shrink-0 text-gilt-ink" />
                <p className="font-display text-[clamp(1.4rem,3.2vw,2.1rem)] leading-snug text-espresso">{p}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ───────────── Closing ───────────── */}
      <section aria-labelledby="closing-title" className="bg-forest text-ivory">
        <div className="moulding h-[5px]" aria-hidden />
        <div className={`${container} flex flex-col items-center py-24 text-center sm:py-32 lg:py-40`}>
          <div data-fade className="max-w-2xl">
            <p className={`${lead} text-ivory`}>
              Like the music of the Yaazh and the light of the moon, a Yalune bag doesn&apos;t need to be loud.
            </p>
            <p className="mt-6 text-[18px] leading-relaxed text-sage">It simply stays beautiful, and stays with you.</p>
          </div>
          <div data-fade className="mt-16 flex flex-col items-center">
            <Crescent halo className="h-24 w-24 text-gilt sm:h-28 sm:w-28" />
            <h2 id="closing-title" className="sign mt-8 text-[clamp(2.25rem,8vw,4rem)] leading-none tracking-[0.3em] text-gilt [margin-right:-0.3em]">
              YALUNE
            </h2>
            <p className="mt-5 font-display text-[clamp(1.3rem,3.5vw,1.9rem)] text-ivory italic">{STORE_TAGLINE}</p>
            <Link href="/shop" className={`${button.gilt} mt-12`}>
              Discover the collection
            </Link>
          </div>
        </div>
      </section>
    </StoryMotion>
  );
}
