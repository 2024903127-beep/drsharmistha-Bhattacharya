import { buildMeta, breadcrumbLd } from "@/lib/seo";
import { articles } from "@/lib/content";
import { JsonLd } from "@/components/site/JsonLd";
import { CtaBand } from "@/components/site/CtaBand";
import { BlogDirectory } from "@/components/site/BlogDirectory";

export const metadata = buildMeta({
  title: "Plastic Surgery Blogs & Patient Guides | Dr. Sharmistha",
  description:
    "Clinical blogs and international recovery guides by Dr. Sharmistha Bhattacharyya (MCh AIIMS New Delhi): gynecomastia, breast lift, brow lift, lower body lift, rhinoplasty, facelift, and travel safety.",
  path: "/blog",
  keywords: [
    "plastic surgery blog Gurgaon",
    "gynecomastia treatment Delhi NCR",
    "rhinoplasty guide Gurgaon",
    "facelift South Delhi",
    "international patients plastic surgery India",
    "Dr Sharmistha Bhattacharyya articles",
  ],
});

export default function Blog() {
  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: "Home", path: "/" },
          { name: "Blogs & Patient Guides", path: "/blog" },
        ])}
      />
      <section className="relative overflow-hidden bg-forest-deep text-ivory">
        <div className="gold-line w-full" />
        <div className="wrap py-14 md:py-20">
          <p className="lux-label text-gold/80">Doctor-Authored Library · {articles.length} Articles</p>
          <h1 className="h-display mt-3 text-4xl text-ivory md:text-6xl">
            Clinical blogs &amp; patient guides
          </h1>
          <p className="mt-5 max-w-2xl text-base md:text-lg text-ivory/75 leading-relaxed">
            Evidence-based clinical writing reviewed by Dr.&nbsp;Sharmistha Bhattacharyya (MCh, AIIMS New Delhi) for patients across Gurgaon, South Delhi, Faridabad, and international visitors travelling to Delhi NCR.
          </p>
        </div>
        <div className="gold-line w-full" />
      </section>

      <section className="wrap py-14 md:py-20">
        <BlogDirectory articles={articles} />
      </section>
      <CtaBand />
    </>
  );
}
