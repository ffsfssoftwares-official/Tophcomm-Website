import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import Home from "@/pages/Home";

// Route-level code splitting keeps the initial bundle small.
const Services = lazy(() => import("@/pages/Services"));
const ServiceDetail = lazy(() => import("@/pages/ServiceDetail"));
const Products = lazy(() => import("@/pages/Products"));
const ProductDetail = lazy(() => import("@/pages/ProductDetail"));
const Solutions = lazy(() => import("@/pages/Solutions"));
const Projects = lazy(() => import("@/pages/Projects"));
const ProjectDetail = lazy(() => import("@/pages/ProjectDetail"));
const About = lazy(() => import("@/pages/About"));
const Team = lazy(() => import("@/pages/Team"));
const Insights = lazy(() => import("@/pages/Insights"));
const InsightDetail = lazy(() => import("@/pages/InsightDetail"));
const Contact = lazy(() => import("@/pages/Contact"));
const GetQuote = lazy(() => import("@/pages/GetQuote"));
const Downloads = lazy(() => import("@/pages/Downloads"));
const Security = lazy(() => import("@/pages/Security"));
const Privacy = lazy(() => import("@/pages/Privacy"));
const Terms = lazy(() => import("@/pages/Terms"));
const Cookies = lazy(() => import("@/pages/Cookies"));
const Refunds = lazy(() => import("@/pages/Refunds"));
const Accessibility = lazy(() => import("@/pages/Accessibility"));
const Reviews = lazy(() => import("@/pages/Reviews"));
const ReviewSubmit = lazy(() => import("@/pages/ReviewSubmit"));
const DesignLab = lazy(() => import("@/pages/DesignLab"));
const NotFound = lazy(() => import("@/pages/NotFound"));
const Console = lazy(() => import("@/console/Console"));

export default function App() {
  return (
    <Routes>
      <Route path="console" element={<Suspense fallback={null}><Console /></Suspense>} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="services" element={<Services />} />
        <Route path="services/:slug" element={<ServiceDetail />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:slug" element={<ProductDetail />} />
        <Route path="solutions" element={<Solutions />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:slug" element={<ProjectDetail />} />
        <Route path="about" element={<About />} />
        <Route path="team" element={<Team />} />
        <Route path="insights" element={<Insights />} />
        <Route path="insights/:slug" element={<InsightDetail />} />
        <Route path="contact" element={<Contact />} />
        <Route path="get-quote" element={<GetQuote />} />
        <Route path="downloads" element={<Downloads />} />
        <Route path="security" element={<Security />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="terms" element={<Terms />} />
        <Route path="cookies" element={<Cookies />} />
        <Route path="refunds" element={<Refunds />} />
        <Route path="accessibility" element={<Accessibility />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="review" element={<ReviewSubmit />} />
        <Route path="design-lab" element={<DesignLab />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
