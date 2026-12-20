import { useEffect, useEffectEvent, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { pointFor, validPoint } from "../utils/geography";

const empty = [];
const icon = (selected) => L.divIcon({
  className: "br-site-pin",
  html: '<div style="width:100%;height:100%;background:' + (selected ? "#f97316" : "#0369a1") +
    ';border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 1px 5px #0f172a"></div>',
  iconSize: [24,24], iconAnchor: [12,28], popupAnchor: [0,-26],
});

export default function CentreMap({ centres = empty, lat, lon, onPick }) {
  const root = useRef(null);
  const mapRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const editable = !!onPick;
  const pick = useEffectEvent(point => {
    if (root.current?.closest("fieldset:disabled")) return;
    const { lat, lng } = point.wrap();
    onPick?.(lat, lng);
  });

  useEffect(() => {
    const map = L.map(root.current, {
      scrollWheelZoom: false, minZoom: 2, maxZoom: 19,
      maxBounds: [[-85.0511,-180],[85.0511,180]], maxBoundsViscosity: 1,
    });
    mapRef.current = map;
    const layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      noWrap: true,
    }).addTo(map);
    layer.on("tileerror", () => setFailed(true));
    layer.on("tileload", () => setFailed(false));
    const group = L.featureGroup().addTo(map);
    for (const site of centres) {
      const point = pointFor(site);
      if (!point) continue;
      const label = document.createElement("div");
      label.textContent = site.name + " · " + site.available + " available";
      L.marker([point.lat,point.lon], { icon: icon(false), title: site.name })
        .bindPopup(label).addTo(group);
    }
    if (group.getLayers().length) map.fitBounds(group.getBounds(), { padding: [36,36], maxZoom: 14 });
    else map.setView([22.5,79], 4);
    if (editable) map.on("click", e => pick(e.latlng));
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(root.current);
    return () => {
      observer.disconnect();
      layer.off("tileerror tileload");
      map.remove();
      mapRef.current = null;
    };
  }, [centres, editable]);

  useEffect(() => {
    if (!editable || !validPoint(lat, lon)) return;
    const map = mapRef.current;
    const marker = L.marker([lat,lon], {
      icon: icon(true), draggable: true, autoPan: true,
      title: "Selected centre location",
    }).addTo(map);
    marker.on("dragend", () => pick(marker.getLatLng()));
    map.setView([lat,lon], Math.max(map.getZoom(), 16), { animate: false });
    return () => { marker.remove(); };
  }, [editable, lat, lon, centres]);

  return (
    <div className="relative isolate overflow-hidden rounded-xl border border-slate-700">
      <div ref={root} role="region" aria-label={editable ? "Choose centre location" : "Active centres map"}
        className={"w-full " + (editable ? "h-64 cursor-crosshair" : "h-72")} />
      {failed && <p role="status" className="bg-slate-950 p-3 text-sm text-amber-200">
        Map tiles unavailable. {editable ? "You can still enter coordinates or use GPS." : "See the centre list above."}
      </p>}
    </div>
  );
}

