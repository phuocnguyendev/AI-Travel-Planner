"use client";

interface TimelineItem {
  time: string;
  type: string;
  name: string;
  description: string;
  duration: number;
  estimatedCost?: number;
  address?: string;
  tips?: string;
}

interface ItineraryDay {
  day: number;
  date: string;
  title?: string;
  theme?: string;
  items: TimelineItem[];
}

interface Props {
  itinerary: ItineraryDay[];
  activeDay: number;
  onDayChange: (day: number) => void;
}

const TYPE_CONFIG: Record<string, { icon: string; color: string; bg: string }> =
  {
    breakfast: { icon: "🍳", color: "text-amber-600", bg: "bg-amber-50" },
    lunch: { icon: "🍜", color: "text-orange-600", bg: "bg-orange-50" },
    dinner: { icon: "🍽️", color: "text-red-600", bg: "bg-red-50" },
    attraction: { icon: "🏛️", color: "text-violet-600", bg: "bg-violet-50" },
    hotel: { icon: "🏨", color: "text-sky-600", bg: "bg-sky-50" },
    transport: { icon: "🚗", color: "text-slate-600", bg: "bg-slate-50" },
    activity: { icon: "🎯", color: "text-green-600", bg: "bg-green-50" },
    cafe: { icon: "☕", color: "text-purple-600", bg: "bg-purple-50" },
    restaurant: { icon: "🍜", color: "text-orange-600", bg: "bg-orange-50" },
  };

export default function ItineraryTimeline({
  itinerary,
  activeDay,
  onDayChange,
}: Props) {
  const day = itinerary[activeDay];
  if (!day) return null;

  const dayTotal = day.items.reduce(
    (sum, i) => sum + (i.estimatedCost || 0),
    0,
  );

  return (
    <div className="flex gap-0 h-full">
      {/* Day selector sidebar */}
      <div className="w-20 flex-shrink-0 border-r border-slate-100 py-4 overflow-y-auto">
        {itinerary.map((d, i) => {
          const date = new Date(d.date);
          return (
            <button
              key={i}
              onClick={() => onDayChange(i)}
              className={`w-full flex flex-col items-center py-3 transition border-r-2 ${activeDay === i ? "border-violet-500 bg-violet-50" : "border-transparent hover:bg-slate-50"}`}
            >
              <span
                className={`text-xs font-medium ${activeDay === i ? "text-violet-600" : "text-slate-400"}`}
              >
                {date.toLocaleDateString("vi-VN", { weekday: "short" })}
              </span>
              <span
                className={`text-lg font-bold ${activeDay === i ? "text-violet-600" : "text-slate-700"}`}
              >
                {date.getDate()}
              </span>
              <span
                className={`text-xs ${activeDay === i ? "text-violet-500" : "text-slate-300"}`}
              >
                Ng.{d.day}
              </span>
            </button>
          );
        })}
      </div>

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="mb-4">
          <h3 className="font-bold text-slate-800 text-base">
            {day.title || `Ngày ${day.day}`}
          </h3>
          {day.theme && <p className="text-violet-500 text-sm">{day.theme}</p>}
          {dayTotal > 0 && (
            <p className="text-slate-400 text-xs mt-1">
              Ước tính: {dayTotal.toLocaleString("vi-VN")}đ
            </p>
          )}
        </div>

        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-5 top-0 bottom-0 w-0.5 bg-slate-100" />

          <div className="space-y-1">
            {day.items.map((item, idx) => {
              const cfg = TYPE_CONFIG[item.type] || {
                icon: "📍",
                color: "text-slate-600",
                bg: "bg-slate-50",
              };
              return (
                <div key={idx} className="relative pl-14 pb-4">
                  {/* Icon bubble */}
                  <div
                    className={`absolute left-0 w-10 h-10 rounded-full ${cfg.bg} flex items-center justify-center text-lg border-2 border-white shadow-sm z-10`}
                  >
                    {cfg.icon}
                  </div>

                  {/* Time */}
                  <div className="text-xs text-slate-400 font-mono mb-1">
                    {item.time}
                  </div>

                  {/* Card */}
                  <div className="bg-white border border-slate-100 rounded-xl p-3 shadow-sm hover:shadow-md transition">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-slate-800 text-sm leading-tight">
                        {item.name}
                      </h4>
                      {item.estimatedCost && item.estimatedCost > 0 && (
                        <span className="text-xs text-green-600 font-medium flex-shrink-0">
                          {item.estimatedCost.toLocaleString("vi-VN")}đ
                        </span>
                      )}
                    </div>
                    <p className="text-slate-500 text-xs mt-1 leading-relaxed">
                      {item.description}
                    </p>
                    {item.address && (
                      <p className="text-slate-400 text-xs mt-1.5 flex items-center gap-1">
                        <span>📍</span> {item.address}
                      </p>
                    )}
                    {item.tips && (
                      <div className="mt-2 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5">
                        <p className="text-amber-700 text-xs">💡 {item.tips}</p>
                      </div>
                    )}
                    <div className="flex items-center gap-3 mt-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${cfg.bg} ${cfg.color} font-medium`}
                      >
                        {item.type}
                      </span>
                      <span className="text-xs text-slate-300">
                        {item.duration} phút
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
