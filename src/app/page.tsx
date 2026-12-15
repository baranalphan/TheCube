import { SITE } from "@/components/sites/mechacorp/icons";
import { Showroom } from "@/components/sites/mechacorp/home";

const ORGANIZATION = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: SITE.name,
  description: `${SITE.collection}: furniture folded from brushed stainless steel.`,
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION) }} />
      <Showroom />
    </>
  );
}
