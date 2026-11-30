"use client";

import { useEffect, useRef } from "react";
import type { RouteResult } from "@/lib/compute";
import { isConduit } from "@/lib/engine";
import { useStore } from "@/lib/store";
import { FAMILY_COLORS } from "./CablesTab";

const STATUS_HEX: Record<string, number> = { compliant: 0x2ec58f, to_verify: 0xf0a531, non_compliant: 0xef5d6c, empty: 0x7f93a8 };
const MAX_CABLE_MESHES = 800;

/** Interactive 3D model: containment along each straight route at its level, with the cable layout inside. */
export default function View3D({ routes, selectedId, onSelect, frame = "route" }: { routes: RouteResult[]; selectedId: string | null; onSelect: (id: string) => void; frame?: "route" | "all" }) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useStore((s) => s.theme);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (disposed || !host.current) return;
      const el = host.current;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
      renderer.setSize(el.clientWidth, el.clientHeight);
      el.appendChild(renderer.domElement);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 0.05, 2000);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;

      scene.add(new THREE.HemisphereLight(0xdbe8ff, 0x203040, 1.1));
      const sun = new THREE.DirectionalLight(0xffffff, 1.4);
      sun.position.set(20, 40, 15);
      scene.add(sun);

      const pickables: { mesh: import("three").Object3D; id: string }[] = [];
      const box = new THREE.Box3();
      let cableBudget = MAX_CABLE_MESHES;
      const metal = new THREE.MeshStandardMaterial({ color: 0xa9b8c8, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide });
      const metalSel = new THREE.MeshStandardMaterial({ color: 0xb9d4ee, metalness: 0.55, roughness: 0.3, emissive: 0x0d2a40, side: THREE.DoubleSide });
      const pvc = new THREE.MeshStandardMaterial({ color: 0x8a9aa8, roughness: 0.7, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
      const famMat = Object.fromEntries(Object.entries(FAMILY_COLORS).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })]));

      for (const rr of routes) {
        const r = rr.route;
        const len = Math.hypot(r.x2 - r.x1, r.y2 - r.y1);
        if (len < 1e-6) continue;
        const g = new THREE.Group();
        g.position.set((r.x1 + r.x2) / 2, r.level, (r.y1 + r.y2) / 2);
        g.rotation.y = -Math.atan2(r.y2 - r.y1, r.x2 - r.x1);
        const p = rr.product;
        const sel = r.id === selectedId;
        const mat = sel ? metalSel : metal;
        const conduit = isConduit(r.kind);
        let W = 0.1;
        let H = 0.06;
        if (conduit) {
          const D = (p?.nominalDiameterMm ?? 25) / 1000;
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(D / 2, D / 2, len, 24, 1, true), sel ? metalSel : pvc);
          tube.rotation.z = Math.PI / 2;
          tube.position.y = D / 2;
          g.add(tube);
          pickables.push({ mesh: tube, id: r.id });
        } else {
          W = (p?.widthMm ?? 100) / 1000;
          H = (p?.heightMm ?? 60) / 1000;
          const t = 0.002 + W * 0.01;
          const ladder = r.kind === "ladder";
          const parts: [number, number, number, number, number, number][] = [
            [len, H, t, 0, H / 2, -W / 2],
            [len, H, t, 0, H / 2, W / 2],
          ];
          if (!ladder) parts.push([len, t, W, 0, 0, 0]);
          else for (let x = -len / 2 + 0.15; x < len / 2; x += 0.3) parts.push([0.03, t * 2, W, x, 0, 0]);
          for (const [sx, sy, sz, px, py, pz] of parts) {
            const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
            m.position.set(px, py, pz);
            g.add(m);
            pickables.push({ mesh: m, id: r.id });
          }
          if (r.kind === "trunking") {
            const lid = new THREE.Mesh(new THREE.BoxGeometry(len, t, W), pvc);
            lid.position.set(0, H, 0);
            g.add(lid);
          }
        }
        // status strip
        const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.01, 0.01), new THREE.MeshBasicMaterial({ color: STATUS_HEX[rr.status] ?? 0x7f93a8 }));
        strip.position.set(0, (conduit ? (p?.nominalDiameterMm ?? 25) / 1000 : H) + 0.02, 0);
        if (frame === "all") g.add(strip); // in close-up it could be mistaken for a cable

        // cables from the engine layout
        const layout = rr.sizing.selected?.layout ?? [];
        for (const c of layout) {
          if (cableBudget-- <= 0) break;
          const d = c.d / 1000;
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, len * 0.98, 12), famMat[c.family]);
          cyl.rotation.z = Math.PI / 2;
          if (conduit) {
            const D = (p?.nominalDiameterMm ?? 25) / 1000;
            cyl.position.set(0, D / 2 + c.y / 1000, -c.x / 1000);
          } else {
            cyl.position.set(0, c.y / 1000 + 0.003, -W / 2 + c.x / 1000);
          }
          g.add(cyl);
        }
        scene.add(g);
        box.expandByObject(g);
      }

      if (box.isEmpty()) box.set(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5));
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const extent = Math.ceil(Math.max(size.x, size.z, 10) * 1.4);
      const grid = new THREE.GridHelper(extent, extent, theme === "light" ? 0x9fb4c9 : 0x2a4561, theme === "light" ? 0xd5e0ea : 0x13273b);
      grid.position.set(center.x, Math.min(0, box.min.y - 0.01), center.z);
      scene.add(grid);

      // Frame the selected route closely so its cables are readable; otherwise frame the whole project.
      const focus = frame === "route" ? routes.find((r) => r.route.id === selectedId)?.route : undefined;
      if (focus) {
        const fc = new THREE.Vector3((focus.x1 + focus.x2) / 2, focus.level, (focus.y1 + focus.y2) / 2);
        const flen = Math.max(0.01, Math.hypot(focus.x2 - focus.x1, focus.y2 - focus.y1));
        const ux = (focus.x2 - focus.x1) / flen; // route direction in the ground plane (x, z)
        const uz = (focus.y2 - focus.y1) / flen;
        const fr = routes.find((r) => r.route.id === selectedId)!;
        const wid = (fr.product ? (isConduit(fr.product.kind) ? fr.product.nominalDiameterMm ?? 25 : fr.product.widthMm ?? 100) : 100) / 1000;
        const d = Math.max(0.55, wid * 3.2); // close-up so the cables inside are readable
        // stand beyond the open end of the route and look back at the cut: a 3D cross-section
        const end = new THREE.Vector3(fc.x + (ux * flen) / 2, fc.y + 0.03, fc.z + (uz * flen) / 2);
        camera.position.set(end.x + ux * d - uz * d * 0.55, end.y + d * 0.55, end.z + uz * d + ux * d * 0.55);
        controls.target.set(end.x - ux * d * 0.6, end.y, end.z - uz * d * 0.6);
      } else {
        const sz = size.length();
        camera.position.set(center.x + sz * 0.5, center.y + sz * 0.45, center.z + sz * 0.6);
        controls.target.copy(center);
      }
      controls.update();

      const ray = new THREE.Raycaster();
      const onClick = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        const v = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
        ray.setFromCamera(v, camera);
        const hit = ray.intersectObjects(pickables.map((x) => x.mesh), false)[0];
        if (hit) {
          const found = pickables.find((x) => x.mesh === hit.object);
          if (found) selectRef.current(found.id);
        }
      };
      let downAt = { x: 0, y: 0 };
      const onDown = (e: PointerEvent) => (downAt = { x: e.clientX, y: e.clientY });
      const onUp = (e: PointerEvent) => Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 4 && onClick(e);
      renderer.domElement.addEventListener("pointerdown", onDown);
      renderer.domElement.addEventListener("pointerup", onUp);

      const ro = new ResizeObserver(() => {
        renderer.setSize(el.clientWidth, el.clientHeight);
        camera.aspect = el.clientWidth / Math.max(1, el.clientHeight);
        camera.updateProjectionMatrix();
      });
      ro.observe(el);
      let raf = 0;
      const loop = () => {
        controls.update();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
      };
      loop();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        controls.dispose();
        scene.traverse((o) => {
          const m = o as import("three").Mesh;
          if (m.geometry) m.geometry.dispose();
        });
        [metal, metalSel, pvc, ...Object.values(famMat)].forEach((m) => m.dispose());
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [routes, selectedId, theme, frame]);

  return <div ref={host} style={{ position: "absolute", inset: 0 }} />;
}
