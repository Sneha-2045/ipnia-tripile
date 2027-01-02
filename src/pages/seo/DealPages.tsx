import { Navigate, useParams } from "react-router-dom";
import { SeoLinkGrid, SeoPageLayout } from "@/components/seo/SeoPageLayout";
import { getDealBySlug, seoDeals } from "@/data/seo/deals";
import { DealsMarketplace } from "@/components/deals/DealsMarketplace";

export function DealsIndexPage() {
  return <DealsMarketplace />;
}

export function DealDetailPage() {
  const { slug = "" } = useParams();
  const deal = getDealBySlug(slug);
  if (!deal) return <Navigate to="/deals" replace />;

  return (
    <SeoPageLayout
      title={deal.title}
      description={deal.description}
      path={`/deals/${deal.slug}`}
      keywords={`${deal.title}, IPNIA deals`}
      breadcrumbs={[
        { label: "Home", to: "/" },
        { label: "Deals", to: "/deals" },
        { label: deal.title },
      ]}
      headline={deal.headline}
      subhead={deal.description}
      primaryCta={{ label: deal.ctaLabel, to: deal.ctaPath }}
    >
      <section className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-6">
        <h2 className="text-xl font-semibold text-[#e2b552]">What you can do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-white/75">
          {deal.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </section>
      <div className="mt-6">
        <SeoLinkGrid
          title="Related"
          links={[
            ...deal.relatedPaths.map((r) => ({ label: r.label, to: r.path })),
            ...seoDeals
              .filter((d) => d.slug !== deal.slug && d.category === deal.category)
              .slice(0, 6)
              .map((d) => ({ label: d.title, to: `/deals/${d.slug}` })),
          ]}
        />
      </div>
    </SeoPageLayout>
  );
}
