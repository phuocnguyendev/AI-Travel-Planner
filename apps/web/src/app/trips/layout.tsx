import { Navbar } from '@/components/navbar';

export default function TripsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      {children}
    </>
  );
}
