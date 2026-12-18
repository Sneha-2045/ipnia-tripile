import { Link } from "react-router-dom";
import { getDestinationBySlug, seoDestinations } from "@/data/seo/destinations";
import { seoRoutes } from "@/data/seo/routes";

type FooterLink = { label: string; href: string };

const aboutLinks: FooterLink[] = [
  { label: "About Us", href: "/about" },
  { label: "Our Journey", href: "/about" },
  { label: "Our Mission", href: "/about" },
  { label: "Our Vision", href: "/about" },
  { label: "Careers", href: "/careers" },
  { label: "Contact Us", href: "/contact" },
  { label: "Our Travel Ecosystem", href: "/travel-ecosystem" },
  { label: "Why Choose IPNIA", href: "/about" },
];

const quickLinks: FooterLink[] = [
  { label: "Flights", href: "/flights/search" },
  { label: "Hotels", href: "/hotels/search" },
  { label: "Deals", href: "/deals" },
  { label: "Forex", href: "/forex" },
  { label: "Business Travel", href: "/business-travel" },
  { label: "Education Travel", href: "/education-travel" },
  { label: "Experience Travel", href: "/experience-travel" },
  { label: "Pilgrim Travel", href: "/pilgrim-travel" },
];

const siteLinks: FooterLink[] = [
  { label: "Customer Support", href: "/contact" },
  { label: "Payment Security", href: "/terms-and-conditions" },
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Cookie Policy", href: "/cookie-policy" },
  { label: "Terms and Conditions", href: "/terms-and-conditions" },
  { label: "User Agreement", href: "/terms-and-conditions" },
  { label: "Cancellation Policy", href: "/refund-policy" },
  { label: "Refund Policy", href: "/refund-policy" },
];

const importantLinks: FooterLink[] = [
  { label: "Popular Destinations", href: "/destinations" },
  { label: "Domestic Flights", href: "/deals/domestic-flights" },
  { label: "International Flights", href: "/deals/international-flights" },
  { label: "Popular Hotels", href: "/hotels/destinations" },
  { label: "Travel Deals", href: "/deals" },
  { label: "Travel Experiences", href: "/experience-travel" },
  { label: "International Travel", href: "/deals/international-flights" },
  { label: "Forex Services", href: "/forex" },
];

const corporateLinks: FooterLink[] = [
  { label: "Business Travel", href: "/business-travel" },
  { label: "Corporate Travel Solutions", href: "/business-travel" },
  { label: "Corporate Travel Management", href: "/business-travel" },
  { label: "Corporate Flight Booking", href: "/flights/search" },
  { label: "Corporate Hotel Booking", href: "/hotels/search" },
  { label: "Business Travel Assistance", href: "/contact" },
];

const productLinks: FooterLink[] = [
  { label: "Flight Booking", href: "/flights/search" },
  { label: "Hotel Booking", href: "/hotels/search" },
  { label: "Forex Services", href: "/forex" },
  { label: "Business Travel", href: "/business-travel" },
  { label: "Education Travel", href: "/education-travel" },
  { label: "Experience Travel", href: "/experience-travel" },
  { label: "Pilgrim Travel", href: "/pilgrim-travel" },
];

const domesticRoutes = seoRoutes.filter((route) => {
  const origin = getDestinationBySlug(route.fromSlug);
  const destination = getDestinationBySlug(route.toSlug);
  return origin?.countrySlug === "india" && destination?.countrySlug === "india";
});

const internationalRoutes = seoRoutes.filter((route) => {
  const origin = getDestinationBySlug(route.fromSlug);
  const destination = getDestinationBySlug(route.toSlug);
  return origin && destination && origin.countrySlug !== destination.countrySlug;
});

const flightRouteLinks: FooterLink[] = [...domesticRoutes, ...internationalRoutes].map((route) => {
  const origin = getDestinationBySlug(route.fromSlug);
  const destination = getDestinationBySlug(route.toSlug);
  return {
    label: `${origin?.name || route.fromSlug} to ${destination?.name || route.toSlug}`,
    href: `/flights/from/${route.fromSlug}/to/${route.toSlug}`,
  };
});

const popularHotelNames = new Set([
  "New Delhi", "Mumbai", "Bangalore", "Hyderabad", "Chennai", "Kolkata", "Goa",
  "Dubai", "Singapore", "Bangkok", "London", "New York",
]);

const hotelDestinationLinks: FooterLink[] = seoDestinations
  .filter((destination) => popularHotelNames.has(destination.name))
  .map((destination) => ({
    label: destination.name,
    href: `/hotels/${destination.slug}`,
  }));

function LinkDirectory({ title, links, className = "" }: { title: string; links: FooterLink[]; className?: string }) {
  return (
    <section className={`home-info-directory ${className}`} aria-labelledby={`home-info-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}>
      <h3 id={`home-info-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} className="home-info-title">{title}</h3>
      <ul className="home-info-links">
        {links.map((link, index) => (
          <li key={`${link.label}-${link.href}`}>
            <Link to={link.href}>{link.label}</Link>{index < links.length - 1 ? ", " : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomeInformationFooter() {
  return (
    <section className="home-info-footer" aria-labelledby="home-info-heading">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 md:py-16 lg:px-8">
        <header className="mb-8 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#9a6d0b]">IPNIA travel directory</p>
          <h2 id="home-info-heading" className="mt-2 font-heading text-3xl font-bold text-[#17324d] md:text-4xl">Explore IPNIA</h2>
          <p className="mt-3 text-sm leading-relaxed text-[#586d82]">
            Find the right IPNIA page for flight and hotel booking, travel support, company information and our existing travel services.
          </p>
        </header>

        <nav aria-label="IPNIA information and travel links" className="home-info-grid">
          <LinkDirectory title="About IPNIA" links={aboutLinks} />
          <LinkDirectory title="Quick Links" links={quickLinks} />
          <LinkDirectory title="About the Site" links={siteLinks} />
          <LinkDirectory title="Important Links" links={importantLinks} />
          <LinkDirectory title="Corporate Travel" links={corporateLinks} />
          <LinkDirectory title="Product Offerings" links={productLinks} />
          <LinkDirectory title="Popular Flight Routes" links={flightRouteLinks} className="md:col-span-2" />
          <LinkDirectory title="Popular Hotel Destinations" links={hotelDestinationLinks} className="md:col-span-2" />
        </nav>

        <article className="home-info-copy">
          <h2 className="font-heading text-2xl font-bold text-[#17324d] md:text-3xl">Travel planning and services with IPNIA</h2>
          <p>
            IPNIA is a travel platform from Ipnia Services Pvt Ltd, bringing flight and hotel search together with dedicated travel services. Travelers can search flight offers and hotel destinations through the existing IPNIA booking flows, then explore additional support based on the purpose of their trip.
          </p>
          <p>
            IPNIA Business Travel supports China business tours, Canton Fair visits, factory visits, supplier verification, product sourcing and business delegations. Education Travel presents learning journeys and immersion programs, while Experience Travel covers curated travel experiences across interests such as culture, food, adventure and nature.
          </p>
          <p>
            Pilgrim Travel helps travelers explore faith journeys and sacred destinations. IPNIA Forex offers guidance on travel money, foreign currency and forex cards. Together with flight and hotel search, these existing services help travelers plan different kinds of journeys through one connected travel ecosystem.
          </p>
        </article>
      </div>
    </section>
  );
}
