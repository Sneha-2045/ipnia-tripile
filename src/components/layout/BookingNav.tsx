import { Link, useLocation } from "react-router-dom";
import {
  BriefcaseBusiness,
  Compass,
  GraduationCap,
  Hotel,
  Info,
  Landmark,
  Map,
  Network,
  Plane,
  Tag,
  UserRound,
  Users,
  Wallet,
  Briefcase,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";

const links = [
  { label: "Flights", href: "/flights/destinations", icon: Plane },
  { label: "Hotels", href: "/hotels/destinations", icon: Hotel },
  { label: "Deals", href: "/deals", icon: Tag },
  { label: "Travel Ecosystem", href: "/travel-ecosystem", icon: Network },
  { label: "Business Travel", href: "/business-travel", icon: BriefcaseBusiness },
  { label: "Education Travel", href: "/education-travel", icon: GraduationCap },
  { label: "Experience Travel", href: "/experience-travel", icon: Compass },
  { label: "Pilgrim Travel", href: "/pilgrim-travel", icon: Landmark },
  { label: "Forex", href: "/forex", icon: Wallet },
  { label: "About IPNIA", href: "/about", icon: Info },
  { label: "Careers", href: "/careers", icon: Users },
  { label: "Global Careers", href: "/global-careers", icon: Briefcase },
];

export function BookingNav() {
  const location = useLocation();
  const { user, loading, signOut } = useAuth();

  const isActive = (label: string, href: string) => {
    const path = location.pathname;
    if (label === "Flights") return path === "/" || path === "/flights" || path.startsWith("/flights/");
    if (label === "Hotels") return path === "/hotels" || path.startsWith("/hotels/");
    if (label === "Careers") return path === "/careers" || path.startsWith("/careers/");
    if (label === "Global Careers") return path === "/global-careers" || path.startsWith("/global-careers/");
    return path === href || path.startsWith(`${href}/`);
  };

  return (
    <header className="ipnia-home-navigation sticky top-0 z-50">
      <div className="ipnia-home-header">
        <div className="mx-auto flex h-[4.25rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex shrink-0 items-center" aria-label="IPNIA.com home">
            <BrandLogo size={34} className="h-[34px] w-[133px] object-contain object-left" />
          </Link>

          <div className="flex items-center gap-3 sm:gap-5">
            {!loading && !user && (
              <Link to="/login" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#17324d] transition-colors hover:text-sky-700">
                <UserRound aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                <span>Sign In</span>
              </Link>
            )}
            {!loading && user && (
              <button onClick={() => signOut()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#17324d] transition-colors hover:text-sky-700">
                <UserRound aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                <span>Sign Out</span>
              </button>
            )}
            <Button asChild className="ipnia-btn-gold rounded-full px-4 sm:px-5">
              <Link to="/plan-journey" className="inline-flex items-center gap-2">
                <Map aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} />
                <span>Plan Your Journey</span>
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="ipnia-category-shell mx-auto max-w-7xl px-3 pb-3 sm:px-6 lg:px-8">
        <nav aria-label="Main navigation" className="ipnia-category-nav">
          <div className="ipnia-category-list">
            {links.map(({ label, href, icon: Icon }) => {
              const active = isActive(label, href);
              return (
                <Link
                  key={href}
                  to={href}
                  aria-current={active ? "page" : undefined}
                  className={`ipnia-category-link group ${active ? "ipnia-category-link-active" : ""}`}
                >
                  <Icon aria-hidden="true" className="h-5 w-5 transition duration-200 group-hover:-translate-y-0.5 group-hover:text-sky-600" strokeWidth={1.8} />
                  <span>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </header>
  );
}
