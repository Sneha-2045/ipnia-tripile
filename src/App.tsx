import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { FlightBookingProvider } from "@/contexts/FlightBookingContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import ChatWidget from "@/components/ChatWidget";
import Index from "./pages/Index";
import PlanJourney from "./pages/PlanJourney";
import TravelEcosystem from "./pages/TravelEcosystem";
import FlightSearch from "./pages/FlightSearch";
import HotelSearch from "./pages/HotelSearch";
import TravellerDetailsPage from "./pages/booking/TravellerDetailsPage";
import TravelDocumentsPage from "./pages/booking/TravelDocumentsPage";
import BookingHotelPage from "./pages/booking/BookingHotelPage";
import BookingReviewPage from "./pages/booking/BookingReviewPage";
import BookingPaymentPage from "./pages/booking/BookingPaymentPage";
import BookingPaymentStatusPage from "./pages/booking/BookingPaymentStatusPage";
import BookingConfirmationPage from "./pages/booking/BookingConfirmationPage";
import Login from "./pages/Login";
import SignUp from "./pages/SignUp";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";
import PaymentPage from "./pages/PaymentPage";
import ThankYou from "./pages/ThankYou";
import AboutUs from "./pages/AboutUs";
import ContactUs from "./pages/ContactUs";
import Careers from "./pages/Careers";
import GlobalCareers from "./pages/GlobalCareers";
import Pricing from "./pages/Pricing";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import RefundPolicy from "./pages/RefundPolicy";
import TermsAndConditions from "./pages/TermsAndConditions";
import CookiePolicy from "./pages/CookiePolicy";
import Disclaimer from "./pages/Disclaimer";
import BusinessTravel from "./pages/BusinessTravel";
import EducationTravel from "./pages/EducationTravel";
import ExperienceTravel from "./pages/ExperienceTravel";
import PilgrimTravel from "./pages/PilgrimTravel";
import ForexTravel from "./pages/ForexTravel";
import HtmlSitemapPage from "./pages/seo/HtmlSitemapPage";
import { DestinationDetailPage, DestinationsIndexPage } from "./pages/seo/DestinationPages";
import {
  AirlineDetailPage,
  AirlinesIndexPage,
  FlightDestinationsIndexPage,
  FlightRoutePage,
  FlightToDestinationPage,
} from "./pages/seo/FlightSeoPages";
import {
  FlightCountriesIndexPage,
  FlightCountryPage,
  HotelCountriesIndexPage,
  HotelCountryPage,
  HotelDestinationPage,
  HotelDestinationsIndexPage,
} from "./pages/seo/HotelCountryPages";
import { DealDetailPage, DealsIndexPage } from "./pages/seo/DealPages";
import HowToFindCheapFlights from "./pages/blog/HowToFindCheapFlights";
import BestPlacesToTravelInUSA from "./pages/blog/BestPlacesToTravelInUSA";
import BlogIndex from "./pages/blog/BlogIndex";
import HowToFindCheapHotels from "./pages/blog/HowToFindCheapHotels";
import BestAllInclusiveResorts from "./pages/blog/BestAllInclusiveResorts";
import BestTimeToBookInternationalFlights from "./pages/blog/BestTimeToBookInternationalFlights";
import BestRoadTripsInUSA from "./pages/blog/BestRoadTripsInUSA";
import InternationalTravelChecklist from "./pages/blog/InternationalTravelChecklist";
import HotelVsAirbnb from "./pages/blog/HotelVsAirbnb";
import BestPlacesToVisitUSAByMonth from "./pages/blog/BestPlacesToVisitUSAByMonth";
import BudgetVacationPlanning from "./pages/blog/BudgetVacationPlanning";
import { AirportTravelTips, FamilyVacationPlanning, SoloTravelTips, TravelPackingChecklist, WeekendGetawaysUSA } from "./pages/blog/AdditionalTravelGuides";
import GeneratedBlogPost from "./pages/blog/GeneratedBlogPost";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <FlightBookingProvider>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/plan-journey" element={<PlanJourney />} />
              <Route path="/travel-ecosystem" element={<TravelEcosystem />} />
              <Route path="/sitemap" element={<HtmlSitemapPage />} />
              <Route path="/blog" element={<BlogIndex />} />
              <Route path="/blog/how-to-find-cheap-flights" element={<HowToFindCheapFlights />} />
              <Route path="/blog/best-places-to-travel-in-usa" element={<BestPlacesToTravelInUSA />} />
              <Route path="/blog/how-to-find-cheap-hotels" element={<HowToFindCheapHotels />} />
              <Route path="/blog/best-all-inclusive-resorts" element={<BestAllInclusiveResorts />} />
              <Route path="/blog/best-time-to-book-international-flights" element={<BestTimeToBookInternationalFlights />} />
              <Route path="/blog/best-road-trips-in-usa" element={<BestRoadTripsInUSA />} />
              <Route path="/blog/international-travel-checklist" element={<InternationalTravelChecklist />} />
              <Route path="/blog/hotel-vs-airbnb" element={<HotelVsAirbnb />} />
              <Route path="/blog/best-places-to-visit-usa-by-month" element={<BestPlacesToVisitUSAByMonth />} />
              <Route path="/blog/budget-vacation-planning" element={<BudgetVacationPlanning />} />
              <Route path="/blog/family-vacation-planning" element={<FamilyVacationPlanning />} />
              <Route path="/blog/solo-travel-tips" element={<SoloTravelTips />} />
              <Route path="/blog/weekend-getaways-usa" element={<WeekendGetawaysUSA />} />
              <Route path="/blog/travel-packing-checklist" element={<TravelPackingChecklist />} />
              <Route path="/blog/airport-travel-tips" element={<AirportTravelTips />} />
              <Route path="/blog/:slug" element={<GeneratedBlogPost />} />

              {/* Flights SEO */}
              <Route path="/flights" element={<Index />} />
              <Route path="/flights/search" element={<FlightSearch />} />
              <Route path="/flights/destinations" element={<FlightDestinationsIndexPage />} />
              <Route path="/flights/to/:slug" element={<FlightToDestinationPage />} />
              <Route path="/flights/from/:fromSlug/to/:toSlug" element={<FlightRoutePage />} />
              <Route path="/flights/airlines" element={<AirlinesIndexPage />} />
              <Route path="/flights/airlines/:slug" element={<AirlineDetailPage />} />
              <Route path="/flights/countries" element={<FlightCountriesIndexPage />} />
              <Route path="/flights/countries/:slug" element={<FlightCountryPage />} />

              {/* Hotels SEO — static segments before :slug */}
              <Route path="/hotels" element={<HotelSearch />} />
              <Route path="/hotels/search" element={<HotelSearch />} />
              <Route path="/hotels/destinations" element={<HotelDestinationsIndexPage />} />
              <Route path="/hotels/countries" element={<HotelCountriesIndexPage />} />
              <Route path="/hotels/countries/:slug" element={<HotelCountryPage />} />
              <Route path="/hotels/:slug" element={<HotelDestinationPage />} />

              {/* Destinations + deals */}
              <Route path="/destinations" element={<DestinationsIndexPage />} />
              <Route path="/destinations/:slug" element={<DestinationDetailPage />} />
              <Route path="/deals" element={<DealsIndexPage />} />
              <Route path="/deals/:slug" element={<DealDetailPage />} />

              {/* Booking (noindex via exclusion from sitemap) */}
              <Route path="/booking/traveller-details" element={<TravellerDetailsPage />} />
              <Route path="/booking/travel-documents" element={<TravelDocumentsPage />} />
              <Route path="/booking/hotel" element={<BookingHotelPage />} />
              <Route path="/booking/review" element={<BookingReviewPage />} />
              <Route path="/booking/payment" element={<BookingPaymentPage />} />
              <Route path="/booking/payment-status" element={<BookingPaymentStatusPage />} />
              <Route path="/booking/confirmation" element={<BookingConfirmationPage />} />

              <Route path="/business-travel" element={<BusinessTravel />} />
              <Route path="/education-travel" element={<EducationTravel />} />
              <Route path="/experience-travel" element={<ExperienceTravel />} />
              <Route path="/pilgrim-travel" element={<PilgrimTravel />} />
              <Route path="/forex" element={<ForexTravel />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<SignUp />} />
              <Route path="/about" element={<AboutUs />} />
              <Route path="/contact" element={<ContactUs />} />
              <Route path="/careers" element={<Careers />} />
              <Route path="/careers/admin" element={<Careers />} />
              <Route path="/careers/:slug" element={<Careers />} />
              <Route path="/global-careers" element={<GlobalCareers />} />
              <Route path="/global-careers/job/:country/:id" element={<GlobalCareers />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/refund-policy" element={<RefundPolicy />} />
              <Route path="/cancellation-refund-policy" element={<RefundPolicy />} />
              <Route path="/cookie-policy" element={<CookiePolicy />} />
              <Route path="/disclaimer" element={<Disclaimer />} />
              <Route path="/terms-and-conditions" element={<TermsAndConditions />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="/payment/:course" element={<PaymentPage />} />
              <Route path="/thankyou/:course" element={<ThankYou />} />
              <Route path="/thankyou" element={<ThankYou />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
            <ChatWidget />
          </FlightBookingProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
