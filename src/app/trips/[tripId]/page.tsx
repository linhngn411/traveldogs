import { notFound, redirect } from "next/navigation";
import { loadTripWorkspaceData, requireTripRole } from "@/lib/auth";
import { TripWorkspace } from "@/components/trip/trip-workspace";

export const dynamic = "force-dynamic";

export default async function TripPage({
  params,
}: {
  params: Promise<{ tripId: string }>;
}) {
  const { tripId } = await params;
  const auth = await requireTripRole(tripId, ["owner", "editor", "viewer"]);

  if (auth.status === 401) {
    redirect(`/login?next=/trips/${tripId}`);
  }

  if (auth.error || !auth.user || !auth.role) {
    notFound();
  }

  const initialData = await loadTripWorkspaceData(tripId, auth.user, auth.role);
  if (!initialData) {
    notFound();
  }

  return <TripWorkspace initialData={initialData} />;
}
