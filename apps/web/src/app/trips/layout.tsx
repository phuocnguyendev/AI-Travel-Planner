export default function TripsLayout({ children }: { children: React.ReactNode }) {
  // Each /trips page renders its own header/navbar (the [id] detail page is a
  // full-screen app shell), so the layout must not prepend a second Navbar.
  return <>{children}</>;
}
