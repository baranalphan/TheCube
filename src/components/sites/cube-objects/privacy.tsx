import Link from "next/link";
import { Article, Contact } from "./article";
import { dictionary, paths, type Lang } from "./i18n";

/** Draft: describes what the site does today. Have it checked before the site goes live. */
const TEXT = {
  en: [
    [
      "What we receive",
      "When you send a quote request, we receive what you write in the form: your name and email address, the piece and the quantity, and your phone number, city, country and notes if you add them. We also see which language you used.",
    ],
    [
      "What we use it for",
      "We use these details to answer your request. The site passes them to us by email through Resend, a mail delivery service, and keeps no copy.",
    ],
    [
      "IP address",
      "To stop automatic requests in large numbers, the server briefly holds the IP address a request came from in its working memory. It does not save it.",
    ],
    [
      "Cookies",
      "This site sets no cookies and uses no analytics or advertising. The typeface, pictures and 3D models come from our own address.",
    ],
    [
      "Your room",
      "“See it in your room” opens an app of your phone: Quick Look on Apple devices, Google Scene Viewer on Android. The camera picture stays with that app; we do not receive it.",
    ],
    ["Your rights", "You can ask us to show, correct or delete the details you sent. Write to us through the form on the about page."],
  ],
  tr: [
    [
      "Bize ulaşan bilgiler",
      "Teklif talebi gönderdiğinizde formda yazdıklarınız bize ulaşır: adınız, e-posta adresiniz, seçtiğiniz parça ve adet, eklediyseniz telefon numaranız, şehriniz, ülkeniz ve notlarınız. Siteyi hangi dilde kullandığınızı da görürüz.",
    ],
    [
      "Neden kullanıyoruz",
      "Bu bilgileri talebinizi yanıtlamak için kullanırız. Site onları e-posta gönderim hizmeti Resend aracılığıyla bize iletir ve bir kopyasını saklamaz.",
    ],
    [
      "IP adresi",
      "Çok sayıda otomatik talebi engellemek için sunucu, talebin geldiği IP adresini kısa süre çalışma belleğinde tutar. Kaydetmez.",
    ],
    [
      "Çerezler",
      "Bu site çerez kullanmaz; analiz veya reklam aracı içermez. Yazı tipi, görseller ve 3D modeller kendi adresimizden gelir.",
    ],
    [
      "Odanız",
      // English names in capitals, or the page would write them with a Turkish İ.
      "“Odanızda görün” düğmesi telefonunuzdaki bir uygulamayı açar: Apple cihazlarda QUICK LOOK, ANDROID'de GOOGLE SCENE VIEWER. Kamera görüntüsü o uygulamada kalır, bize ulaşmaz.",
    ],
    [
      "Haklarınız",
      "Gönderdiğiniz bilgileri görmeyi, düzeltmemizi veya silmemizi isteyebilirsiniz. Hakkında sayfasındaki formdan bize yazın.",
    ],
  ],
} satisfies Record<Lang, string[][]>;

export function Privacy({ lang }: { lang: Lang }) {
  const t = dictionary(lang);
  return (
    <Article lang={lang} title={t.privacy.title} path={paths.privacy}>
      {TEXT[lang].map(([title, text]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{text}</p>
        </section>
      ))}
      <Contact />
      <p className="co-article-end">
        <Link href={paths.about(lang)}>{t.about.title}</Link>
      </p>
    </Article>
  );
}
