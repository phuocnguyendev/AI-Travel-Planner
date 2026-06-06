"use client";
import { useEffect, useRef } from "react";

interface MapPoint {
  lat: number;
  lng: number;
  label: string;
  type: string;
  day: number;
  time: string;
}

interface TripMapProps {
  points: MapPoint[];
  center?: [number, number];
}

const TYPE_COLORS: Record<string, string> = {
  attraction: "#6366f1",
  hotel: "#0ea5e9",
  restaurant: "#f59e0b",
  breakfast: "#f59e0b",
  lunch: "#f59e0b",
  dinner: "#f59e0b",
  cafe: "#8b5cf6",
  transport: "#64748b",
  activity: "#10b981",
};

export default function TripMap({ points, center }: TripMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    import("leaflet").then((L) => {
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
        iconUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
        shadowUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
      });

      const defaultCenter: [number, number] =
        center ||
        (points.length > 0 ? [points[0].lat, points[0].lng] : [16.0, 108.0]);

      const map = L.map(mapRef.current!, {
        center: defaultCenter,
        zoom: 13,
        zoomControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
      }).addTo(map);

      if (points.length > 1) {
        const latlngs = points.map((p) => [p.lat, p.lng] as [number, number]);
        L.polyline(latlngs, {
          color: "#6366f1",
          weight: 2,
          dashArray: "5, 5",
          opacity: 0.7,
        }).addTo(map);
      }

      points.forEach((point, idx) => {
        const color = TYPE_COLORS[point.type] || "#6366f1";
        const icon = L.divIcon({
          className: "",
          html: `<div style="
            background: ${color};
            color: white;
            border-radius: 50%;
            width: 28px;
            height: 28px;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            font-weight: bold;
            border: 2px solid white;
            box-shadow: 0 2px 6px rgba(0,0,0,0.3);
          ">${idx + 1}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        L.marker([point.lat, point.lng], { icon }).addTo(map).bindPopup(`
            <div style="min-width:160px">
              <div style="font-weight:600;color:#1e293b;margin-bottom:4px">${point.label}</div>
              <div style="color:#64748b;font-size:12px">${point.time} · Ngày ${point.day}</div>
            </div>
          `);
      });

      if (points.length > 0) {
        const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
        map.fitBounds(bounds, { padding: [40, 40] });
      }

      mapInstanceRef.current = map;
    });

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [points, center]);

  return (
    <div ref={mapRef} className="w-full h-full rounded-2xl" />
  );
}
