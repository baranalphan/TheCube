import type { Metadata } from "next";
import { dictionary, LANGS, paths } from "@/components/sites/cube-objects/i18n";
import { Logo } from "@/components/sites/cube-objects/logo";
import { Shell } from "@/components/sites/cube-objects/shell";
import { SITE } from "@/components/sites/cube-objects/site";

export { viewport } from "@/components/sites/cube-objects/metadata";

export const metadata: Metadata = { title: `404 | ${SITE.name}` };

/** One page for every unknown address, in both languages since the address may not tell. */
export default function GlobalNotFound() {
  return (
    <Shell lang="en">
      <main className="co-root co-lost">
        <div className="co-logo">
          <Logo />
        </div>
        <h1>404</h1>
        {LANGS.map((lang) => (
          <div key={lang} lang={lang}>
            <p>{dictionary(lang).notFound}</p>
            {/* A plain link: each language is its own document. */}
            <a className="co-par" href={paths.home(lang)}>
              {dictionary(lang).all}
            </a>
          </div>
        ))}
      </main>
    </Shell>
  );
}
