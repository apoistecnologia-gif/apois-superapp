import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { PolylineDecoder } from "@/services/routes/polyline-decoder";
import type { ActiveRide, RideStatus } from "@/types/rides/active-ride";

// APOIS_PASSENGER_QA217_ROAD_ETA_V1 — HML cost and response lifecycle.
// Keep the existing authenticated route endpoint and road ETA; never derive a fare.
export type RoadArrivalEstimate = {
  phase: "pickup" | "destination";
  distanceMeters: number;
  minutes: number;
  points: Array<{ lat: number; lng: number }>;
  updatedAt: number;
};
type Point = {lat:number;lng:number};
const MIN_INTERVAL_MS = 90_000;
const STATIONARY_REFRESH_MS = 150_000;
const MAX_AGE_MS = 180_000;
const MOVEMENT_METERS = 50;
const valid = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const coordinate = (p: Point) => valid(p.lat) && valid(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
function moved(a:Point,b:Point) {
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
  return 2*6371000*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}

export function usePassengerArrivalEstimate(ride: ActiveRide | null, status: RideStatus | null) {
  const [estimate, setEstimate] = useState<(RoadArrivalEstimate & {key:string}) | null>(null);
  const latest = useRef<Point|null>(null);
  const computeRef = useRef<(() => Promise<void>) | null>(null);
  const phase = status === "motorista_a_caminho" ? "pickup" : status === "em_viagem" ? "destination" : null;
  const rideId = ride?.id ?? "";
  const latitude = ride?.driver_latitude;
  const longitude = ride?.driver_longitude;
  const endLat = phase === "pickup" ? ride?.origin.lat : ride?.destination.lat;
  const endLng = phase === "pickup" ? ride?.origin.lng : ride?.destination.lng;
  const key = JSON.stringify([rideId,phase,endLat,endLng]);

  useEffect(() => {
    latest.current = valid(latitude) && valid(longitude) && coordinate({lat:latitude,lng:longitude})
      ? {lat:latitude,lng:longitude} : null;
  }, [latitude,longitude]);

  useEffect(() => {
    let cancelled = false;
    let pending = false;
    let lastRequest: {time:number;origin:Point} | null = null;
    let lastSucceeded = false;
    setEstimate(current => current?.key === key ? current : null);
    computeRef.current = null;
    if (!phase || !rideId || !valid(endLat) || !valid(endLng) || !coordinate({lat:endLat,lng:endLng})) return;
    const end = {lat:endLat,lng:endLng};
    const compute = async () => {
      const start=latest.current;
      if (cancelled || pending || !start || !navigator.onLine || document.visibilityState === "hidden") return;
      const now = Date.now();
      if (lastRequest) {
        const elapsed=now-lastRequest.time;
        if (elapsed < MIN_INTERVAL_MS) return;
        if (lastSucceeded && moved(start,lastRequest.origin)<MOVEMENT_METERS && elapsed<STATIONARY_REFRESH_MS) return;
      }
      lastRequest={time:now,origin:start};
      pending=true;
      lastSucceeded=false;
      try {
        const { data, error } = await supabase.functions.invoke("passenger-routes-compute", {
          body: {origin:start,destination:end,intermediates:[]},
        });
        if (cancelled) return;
        if (error) throw error;
        const response = data?.route ?? data;
        const meters = response?.distanceMeters;
        const seconds = response?.durationSeconds;
        if (!valid(meters) || meters < 0 || !valid(seconds) || seconds < 0) throw Error("invalid_route_estimate");
        let points: Point[] = [];
        if (typeof response?.encodedPolyline === "string" && response.encodedPolyline.length > 0) {
          try { points = PolylineDecoder.decode(response.encodedPolyline); }
          catch { points = []; }
        }
        lastSucceeded=true;
        setEstimate({key,phase,distanceMeters:meters,minutes:Math.max(1,Math.ceil(seconds/60)),points:points.filter(coordinate),updatedAt:Date.now()});
      } catch {
        if (!cancelled) setEstimate(previous => previous?.key === key &&
          Date.now() - previous.updatedAt < MAX_AGE_MS ? previous : null);
      } finally { pending=false; }
    };
    computeRef.current=compute;
    void compute();
    const pollId = window.setInterval(() => { void compute(); }, 15_000);
    return () => {
      cancelled=true;
      if(computeRef.current===compute)computeRef.current=null;
      window.clearInterval(pollId);
    };
  }, [rideId,phase,endLat,endLng,key]);

  // GPS updates trigger eligibility checks, not a new effect or a lost response.
  useEffect(() => { void computeRef.current?.(); }, [latitude,longitude]);

  if (!phase || !estimate || estimate.key !== key ||
      Date.now() - estimate.updatedAt > MAX_AGE_MS) return null;
  return estimate;
}
