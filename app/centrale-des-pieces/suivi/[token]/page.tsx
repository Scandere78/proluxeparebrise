import { AppointmentTracking, trackingMetadata } from "@/components/tracking/appointment-tracking";

export const metadata = { ...trackingMetadata, title: "Votre demande" };

export default async function TrackingPage({ params }: { params: Promise<{ token: string }> }) {
  return <AppointmentTracking site="PIECES" token={(await params).token} />;
}
