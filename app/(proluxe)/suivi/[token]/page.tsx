import { AppointmentTracking, trackingMetadata } from "@/components/tracking/appointment-tracking";

export const metadata = trackingMetadata;

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  return <AppointmentTracking site="PROLUXE" token={(await params).token} />;
}
