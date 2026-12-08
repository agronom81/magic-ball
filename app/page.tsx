import { BallApp } from "./ball/ball-app";
import { siteDescription, siteName, siteUrl } from "./site";

export default function Page() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: siteName,
    alternateName: "Куля 60",
    description: siteDescription,
    url: siteUrl,
    inLanguage: ["en", "uk"],
    applicationCategory: "EntertainmentApplication",
    offers: { "@type": "Offer", price: 0 },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <BallApp />
    </>
  );
}
