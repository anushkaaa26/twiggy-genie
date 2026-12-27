"use client";

import { CheckCircle2, Clock, MapPin, Navigation, XCircle } from "lucide-react";

export interface TrackedOrder {
  orderId: string;
  restaurantName: string;
  status: string;
  canCancel: boolean;
  totalAmount: number;
  etaMinutes: number;
  deliveryAddress?: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  timeline?: Array<{ status: string; label: string; reached: boolean }>;
}

const DEFAULT_STAGES = [
  { status: "PLACED", label: "Placed" },
  { status: "ACCEPTED", label: "Accepted" },
  { status: "PREPARING", label: "Preparing" },
  { status: "OUT_FOR_DELIVERY", label: "On the way" },
  { status: "DELIVERED", label: "Delivered" },
];

export function OrderTrackerCard({
  order,
  onCancel,
}: {
  order: TrackedOrder;
  onCancel: (orderId: string) => void;
}) {
  const reachedCount = order.timeline
    ? order.timeline.filter((s) => s.reached).length
    : Math.max(
        1,
        DEFAULT_STAGES.findIndex((s) => s.status === order.status) + 1
      );
  const progressPct =
    order.status === "CANCELLED"
      ? 0
      : Math.min(100, Math.round((reachedCount / DEFAULT_STAGES.length) * 100));

  return (
    <div className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,0.05)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-base text-slate-900">
              {order.restaurantName}
            </span>
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
              {order.orderId}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-emerald-500" /> ETA {order.etaMinutes} mins
            </span>
            <span>₹{order.totalAmount}</span>
            {order.deliveryAddress && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-emerald-500" /> {order.deliveryAddress}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              order.status === "CANCELLED"
                ? "bg-rose-50 text-rose-600 border border-rose-200"
                : order.status === "DELIVERED"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-slate-900 text-white shadow-xs"
            }`}
          >
            {order.status !== "CANCELLED" && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
            )}
            {order.status.replace(/_/g, " ")}
          </span>
          {order.canCancel && (
            <button
              onClick={() => onCancel(order.orderId)}
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100 transition"
            >
              <XCircle className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
        </div>
      </div>

      {order.status !== "CANCELLED" && (
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/70 p-4 space-y-3">
          <div className="relative h-2 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-all duration-700"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-5 gap-1 text-center">
            {DEFAULT_STAGES.map((stage, idx) => {
              const reached = idx < reachedCount;
              return (
                <div key={stage.status} className="flex flex-col items-center gap-1">
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ${
                      reached
                        ? "bg-emerald-500 text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-400"
                    }`}
                  >
                    {reached ? (
                      stage.status === "OUT_FOR_DELIVERY" &&
                      order.status === "OUT_FOR_DELIVERY" ? (
                        <Navigation className="h-3 w-3 animate-pulse" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )
                    ) : (
                      idx + 1
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-medium ${
                      reached ? "text-slate-800" : "text-slate-400"
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs text-slate-600">
        {order.items.map((item, i) => (
          <span
            key={i}
            className="rounded-full bg-slate-100 border border-slate-200/70 px-2.5 py-1 font-medium"
          >
            {item.quantity}× {item.name}
          </span>
        ))}
      </div>
    </div>
  );
}
