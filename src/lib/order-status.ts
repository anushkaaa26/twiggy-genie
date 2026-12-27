export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface OrderTimelineStep {
  status: Exclude<OrderStatus, "CANCELLED">;
  label: string;
  atSeconds: number;
  reached: boolean;
}

const LIFECYCLE_STAGES: Array<{
  status: Exclude<OrderStatus, "CANCELLED">;
  label: string;
  atSeconds: number;
}> = [
  { status: "PLACED", label: "Order placed", atSeconds: 0 },
  { status: "ACCEPTED", label: "Restaurant accepted", atSeconds: 12 },
  { status: "PREPARING", label: "Preparing your food", atSeconds: 30 },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery", atSeconds: 60 },
  { status: "DELIVERED", label: "Delivered", atSeconds: 95 },
];

/**
 * Stateless, timestamp-driven order lifecycle simulator.
 * Works identically on serverless (Vercel) with zero background workers.
 */
export function computeOrderStatus(
  placedAt: Date,
  cancelledAt: Date | null,
  now: Date = new Date()
): {
  status: OrderStatus;
  elapsedSeconds: number;
  canCancel: boolean;
  timeline: OrderTimelineStep[];
} {
  if (cancelledAt) {
    const elapsedAtCancel = Math.max(
      0,
      Math.floor((cancelledAt.getTime() - placedAt.getTime()) / 1000)
    );
    return {
      status: "CANCELLED",
      elapsedSeconds: elapsedAtCancel,
      canCancel: false,
      timeline: LIFECYCLE_STAGES.map((s) => ({
        ...s,
        reached: elapsedAtCancel >= s.atSeconds,
      })),
    };
  }

  const elapsedSeconds = Math.max(
    0,
    Math.floor((now.getTime() - placedAt.getTime()) / 1000)
  );

  let currentStatus: Exclude<OrderStatus, "CANCELLED"> = "PLACED";
  for (const stage of LIFECYCLE_STAGES) {
    if (elapsedSeconds >= stage.atSeconds) {
      currentStatus = stage.status;
    }
  }

  const canCancel =
    currentStatus === "PLACED" ||
    currentStatus === "ACCEPTED" ||
    currentStatus === "PREPARING";

  return {
    status: currentStatus,
    elapsedSeconds,
    canCancel,
    timeline: LIFECYCLE_STAGES.map((s) => ({
      ...s,
      reached: elapsedSeconds >= s.atSeconds,
    })),
  };
}
