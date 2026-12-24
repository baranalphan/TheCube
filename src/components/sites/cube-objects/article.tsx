/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { ReactNode } from "react";
import { dictionary, otherLang, paths, type Lang } from "./i18n";
import { CONTACT, SITE } from "./site";

interface ArticleProps {
  lang: Lang;
  title: string;
  /** Address of this page in a language. */
  path(lang: Lang): string;
  children: ReactNode;
}

/** A page to read, in the frame of the showroom. */
export function Article({ lang, title, path, children }: ArticleProps) {
  const t = dictionary(lang);
  const other = otherLang(lang);
  return (
    <div className="co-root co-page">
      <header className="co-head">
        <Link className="co-logo" href={paths.home(lang)} aria-label={t.allLabel}>
          <img src={SITE.logo} alt="" width={900} height={86} />
        </Link>
        <nav className="co-head-side">
          {/* A plain link: each language is its own document. */}
          <a className="co-par" href={path(other)} hrefLang={other} lang={other} aria-label={t.otherLang}>
            {other.toUpperCase()}
          </a>
          <Link className="co-par" href={paths.home(lang)}>
            {t.all}
          </Link>
        </nav>
      </header>
      <main className="co-article">
        <h1>{title}</h1>
        {children}
      </main>
    </div>
  );
}

/** Contact details from site.ts; nothing while they are empty. */
export function Contact() {
  const { email, phone, address } = CONTACT;
  if (!email && !phone && !address) return null;
  return (
    <address>
      {email && <a href={`mailto:${email}`}>{email}</a>}
      {phone && <a href={`tel:${phone.replace(/[^+\d]/g, "")}`}>{phone}</a>}
      {address && <span>{address}</span>}
    </address>
  );
}
