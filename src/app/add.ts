import { createElement, Sparkles } from "lucide";
import * as T from "three";
import { furniture, kinds, type Kind } from "../components/catalog";
import type { view } from "../rendering/view";
import type { Entity } from "../rendering/entities";
import type { Layouts } from "./layouts";
import { el, make } from "./ui";
// Small pictures of the catalog, made once when the menu first opens.
function portraits(v: ReturnType<typeof view>) {
  // Some drivers lose parts with antialiasing. Four times the size is smooth.
  const renderer = new T.WebGLRenderer({ alpha: true });
  renderer.setSize(336, 240);
  renderer.outputColorSpace = T.SRGBColorSpace;
  const camera = new T.PerspectiveCamera(24, 1.4, 0.1, 50),
    sun = new T.DirectionalLight("white", 2);
  sun.position.set(2, 5, 4);
  const scene = new T.Scene();
  scene.add(sun, new T.HemisphereLight("white", "#a89f90", 1.7));
  const pictures = kinds.map((kind) => {
    const item = furniture(kind, kind, [0, 0, 0]),
      body = new T.Group();
    for (const b of item.parts) {
      const mesh = v.mesh(b, item.layer);
      mesh.material = new T.MeshStandardMaterial({
        color: b.color,
        roughness: 0.8,
      });
      body.add(mesh);
    }
    scene.add(body);
    const ball = new T.Box3()
      .setFromObject(body)
      .getBoundingSphere(new T.Sphere());
    camera.position
      .set(0.55, 0.5, 1)
      .normalize()
      .multiplyScalar(ball.radius / Math.sin((12 * Math.PI) / 180) / 1.02)
      .add(ball.center);
    camera.lookAt(ball.center);
    renderer.render(scene, camera);
    const src = renderer.domElement.toDataURL();
    body.removeFromParent();
    return { kind, name: item.name, src };
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
// New pieces, and those that were removed from this layout.
export function catalog(
  v: ReturnType<typeof view>,
  plan: Layouts,
  list: Entity[],
  place: (kind: Kind) => void,
  restored: (e: Entity) => void,
  ask: () => void,
) {
  const menu = el<HTMLElement>("catalog");
  menu.addEventListener("beforetoggle", (ev) => {
    if ((ev as ToggleEvent).newState !== "open") return;
    if (!el("kinds").children.length)
      el("kinds").append(
        ...portraits(v).map(({ kind, name, src }) =>
          make(
            "button",
            {
              type: "button",
              onclick: () => {
                menu.hidePopover();
                place(kind);
              },
            },
            make("img", { src, alt: "", width: 84, height: 60 }),
            name,
          ),
        ),
        // Anything that is not here can be modelled.
        make(
          "button",
          {
            type: "button",
            id: "other",
            title: "Point at a spot and describe it. Your assistant models it",
            onclick: () => {
              menu.hidePopover();
              ask();
            },
          },
          make("span", {}, createElement(Sparkles)),
          "Something else",
        ),
      );
    const gone = (plan.variant.removed ?? []).flatMap(
      (id) => list.find((e) => e.id === id) ?? [],
    );
    el("gone").hidden = !gone.length;
    el("removed").replaceChildren(
      ...gone.map((e) =>
        make("button", {
          type: "button",
          textContent: e.item.name,
          onclick: () => {
            menu.hidePopover();
            plan.restore(e.id);
            restored(e);
          },
        }),
      ),
    );
  });
}
