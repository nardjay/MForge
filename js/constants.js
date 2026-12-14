/* ==============================================================
 * MESHFORGE 3D - Section 1 - Constants, presets & sample scripts
 * ============================================================== */
'use strict';

/* =========================================================================
   1. CONSTANTS, PRESETS & SAMPLE SCRIPTS
   ========================================================================= */
const MATERIAL_PRESETS = {
  steel:    { label: 'Polished Steel', color: '#C8D0D8', metallic: 0.90, roughness: 0.18, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'brushed' },
  iron:     { label: 'Dark Iron',      color: '#2E3440', metallic: 0.85, roughness: 0.35, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'none' },
  gold:     { label: 'Burnished Gold', color: '#D4AF37', metallic: 0.92, roughness: 0.22, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'none' },
  copper:   { label: 'Copper',         color: '#B87333', metallic: 0.85, roughness: 0.32, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'brushed' },
  leather:  { label: 'Aged Leather',   color: '#5C3A21', metallic: 0.04, roughness: 0.82, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'leather' },
  wood:     { label: 'Hardwood',       color: '#7C4D2B', metallic: 0.02, roughness: 0.72, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'wood' },
  plastic:  { label: 'Matte Plastic',  color: '#4F6D7A', metallic: 0.05, roughness: 0.48, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'none' },
  carbon:   { label: 'Carbon Fiber',   color: '#1F2126', metallic: 0.55, roughness: 0.35, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'carbon' },
  rust:     { label: 'Rusted Metal',   color: '#8B4A2B', metallic: 0.60, roughness: 0.85, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'rust' },
  stone:    { label: 'Cut Stone',      color: '#8D929B', metallic: 0.02, roughness: 0.90, opacity: 1, emissive: '#000000', emissiveIntensity: 0, texture: 'stone' },
  circuit:  { label: 'Tech Board',     color: '#0F3D33', metallic: 0.30, roughness: 0.50, opacity: 1, emissive: '#1FBF8F', emissiveIntensity: 0.25, texture: 'circuit' },
  neon:     { label: 'Neon Energy',    color: '#0EA5E9', metallic: 0.10, roughness: 0.25, opacity: 1, emissive: '#38BDF8', emissiveIntensity: 1.6, texture: 'none' },
  glass:    { label: 'Crystal Glass',  color: '#A5F3FC', metallic: 0.10, roughness: 0.08, opacity: 0.45, emissive: '#000000', emissiveIntensity: 0, texture: 'none' },
  ice:      { label: 'Glacier Ice',    color: '#BFE3F5', metallic: 0.05, roughness: 0.15, opacity: 0.7, emissive: '#7EC8E3', emissiveIntensity: 0.15, texture: 'ice' }
};

const SAMPLE_SCRIPTS = {
  sword: `// FANTASY SWORD — bevelled blade, booled fuller, animated swing + gem pulse
model.createGroup("Sword");

model.createExtrude({
  name: "Blade",
  points: [[0,0], [0.21,0.05], [0.17,3.15], [0,3.85], [-0.17,3.15], [-0.21,0.05]],
  depth: 0.10, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 2,
  position: [0, 0.95, 0], color: "silver",
  material: { metallic: 0.92, roughness: 0.16, texture: "brushed" }, parent: "Sword"
});

// Blood-groove cut with a REAL boolean instead of a stuck-on strip
model.createBox({ name: "FullerCut", size: [0.09, 2.6, 0.22], position: [0, 2.3, 0], color: "#000" });
model.boolean({ op: "subtract", target: "Blade", tool: "FullerCut", name: "Blade", removeTool: true });

model.createBox({ name: "Guard_Core", size: [1.32, 0.16, 0.26], position: [0, 0.90, 0],
  color: "obsidian", material: { metallic: 0.88, roughness: 0.30 }, parent: "Sword" });
model.createCone({ name: "Quillon_Left", radius: 0.11, height: 0.36, radialSegments: 12,
  position: [-0.78, 0.94, 0], rotation: [0, 0, 75], color: "gold",
  material: { metallic: 0.92, roughness: 0.22 }, parent: "Sword" });
model.mirror("Quillon_Left", { axis: "x", name: "Quillon_Right", parent: "Sword" });

model.createCylinder({ name: "Grip", radiusTop: 0.115, radiusBottom: 0.105, height: 1.08,
  radialSegments: 20, position: [0, 0.28, 0], color: "bronze",
  material: { metallic: 0.05, roughness: 0.85, texture: "leather" }, parent: "Sword" });
for (let i = 0; i < 4; i++) {
  model.createTorus({ name: "Wrap_" + (i + 1), radius: 0.118, tube: 0.02,
    radialSegments: 10, tubularSegments: 20, position: [0, -0.05 + i * 0.24, 0], rotation: [90, 0, 0],
    color: "gold", material: { metallic: 0.8, roughness: 0.3 }, parent: "Sword" });
}
model.createLathe({ name: "Pommel", points: [[0.01,0], [0.18,0.04], [0.24,0.16], [0.19,0.28], [0.10,0.34]],
  segments: 24, position: [0, -0.58, 0], color: "gold",
  material: { metallic: 0.94, roughness: 0.2 }, parent: "Sword" });
model.createSphere({ name: "Pommel_Gem", radius: 0.09, position: [0, -0.44, 0.18], color: "crimson",
  material: { metallic: 0.1, roughness: 0.1, emissive: "#7F1D1D", emissiveIntensity: 1.2 }, parent: "Sword" });

// Animations: idle sway + gem breathing
model.animate("Sword", { mode: "swing", axis: "z", angle: 8, duration: 3 });
model.animate("Pommel_Gem", { mode: "pulse", amount: 0.25, duration: 1.6 });`,

  core: `// SCI-FI ENERGY CORE — spinning gyro rings, orbiting shards, pulsing crystal
model.createGroup("Core");

model.createCylinder({ name: "Base", radius: 1.1, height: 0.35, radialSegments: 32,
  position: [0, 0.18, 0], color: "charcoal",
  material: { metallic: 0.7, roughness: 0.35, texture: "diamondplate" }, parent: "Core" });
model.createTorus({ name: "Base_Ring", radius: 1.05, tube: 0.05, radialSegments: 12, tubularSegments: 40,
  position: [0, 0.4, 0], rotation: [90, 0, 0], color: "cyan",
  material: { metallic: 0.3, roughness: 0.2, emissive: "#22D3EE", emissiveIntensity: 1.4 }, parent: "Core" });

model.createSphere({ name: "Containment", radius: 0.95, widthSegments: 28, heightSegments: 20,
  position: [0, 1.7, 0], color: "sky",
  material: { metallic: 0.1, roughness: 0.05, opacity: 0.22, transparent: true }, parent: "Core" });
model.createOctahedron({ name: "Crystal", radius: 0.55, position: [0, 1.7, 0], color: "#67E8F9",
  material: { metallic: 0.1, roughness: 0.05, emissive: "#22D3EE", emissiveIntensity: 2.2, flatShading: true }, parent: "Core" });

model.createTorus({ name: "Gyro_A", radius: 0.85, tube: 0.045, radialSegments: 10, tubularSegments: 48,
  position: [0, 1.7, 0], color: "steel", material: { metallic: 0.9, roughness: 0.2, texture: "brushed" }, parent: "Core" });
model.createTorus({ name: "Gyro_B", radius: 1.0, tube: 0.045, radialSegments: 10, tubularSegments: 48,
  position: [0, 1.7, 0], rotation: [90, 0, 0], color: "steel",
  material: { metallic: 0.9, roughness: 0.2, texture: "brushed" }, parent: "Core" });

// Six orbiting data-shards on a tech pedestal ring
model.radialArray({ count: 6, radius: 1.35, center: [0, 1.7, 0], axis: "y" }, (i, deg, pos) => {
  model.createBox({ name: "Shard_" + i, size: [0.16, 0.4, 0.16], position: pos, rotation: [0, -deg, 0],
    color: "violet", material: { metallic: 0.4, roughness: 0.25, emissive: "#A855F7", emissiveIntensity: 1.1, texture: "circuit" }, parent: "Core" });
});

// Animations
model.animate("Gyro_A", { mode: "spin", axis: "x", turns: 1, duration: 6 });
model.animate("Gyro_B", { mode: "spin", axis: "y", turns: 1, duration: 4 });
model.animate("Crystal", { mode: "pulse", amount: 0.18, duration: 1.4 });
model.animate("Shard_0", { mode: "orbit", center: [0, 1.7, 0], radius: 1.35, duration: 8 });`,

  shield: `// HERALDIC SHIELD — extruded crest, boolean cross emblem, rivet band
model.createGroup("Shield");

model.createExtrude({
  name: "Plate",
  points: [[-1.1,1.4], [1.1,1.4], [1.25,0.6], [0.9,-0.7], [0,-1.7], [-0.9,-0.7], [-1.25,0.6]],
  depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2,
  center: true, position: [0, 1.7, 0], color: "navy",
  material: { metallic: 0.55, roughness: 0.4, texture: "metal" }, parent: "Shield"
});

// Cut the cross emblem straight through the plate
model.createBox({ name: "CrossV", size: [0.3, 1.9, 0.6], position: [0, 1.75, 0], color: "#fff" });
model.createBox({ name: "CrossH", size: [1.3, 0.3, 0.6], position: [0, 2.1, 0], color: "#fff" });
model.boolean({ op: "subtract", target: "Plate", tool: "CrossV", name: "Plate", removeTool: true });
model.boolean({ op: "subtract", target: "Plate", tool: "CrossH", name: "Plate", removeTool: true });
// Gold inlay behind the cut
model.createExtrude({
  name: "Emblem_Glow",
  points: [[-1.1,1.4], [1.1,1.4], [1.25,0.6], [0.9,-0.7], [0,-1.7], [-0.9,-0.7], [-1.25,0.6]],
  depth: 0.06, center: true, position: [0, 1.7, -0.02], color: "gold",
  material: { metallic: 0.9, roughness: 0.25, emissive: "#B8860B", emissiveIntensity: 0.35 }, parent: "Shield"
});

model.createSphere({ name: "Boss", radius: 0.32, position: [0, 1.9, 0.2], color: "gold",
  material: { metallic: 0.95, roughness: 0.18 }, parent: "Shield" });
model.createTorus({ name: "Boss_Ring", radius: 0.4, tube: 0.05, radialSegments: 10, tubularSegments: 32,
  position: [0, 1.9, 0.18], color: "bronze", material: { metallic: 0.85, roughness: 0.3 }, parent: "Shield" });

// Rim rivets
model.radialArray({ count: 14, radius: 1.0, center: [0, 1.7, 0.14], axis: "z" }, (i, deg, pos) => {
  model.createSphere({ name: "Rivet_" + i, radius: 0.055, position: pos, color: "pewter",
    material: { metallic: 0.9, roughness: 0.3 }, parent: "Shield" });
});

// Grip straps on the back
model.createBox({ name: "Strap_L", size: [0.18, 1.5, 0.08], position: [-0.4, 1.7, -0.22], rotation: [0, 0, 8],
  color: "bronze", material: { texture: "leather", roughness: 0.85 }, parent: "Shield" });
model.createBox({ name: "Strap_R", size: [0.18, 1.5, 0.08], position: [0.4, 1.7, -0.22], rotation: [0, 0, -8],
  color: "bronze", material: { texture: "leather", roughness: 0.85 }, parent: "Shield" });

model.animate("Shield", { mode: "swing", axis: "y", angle: 18, duration: 4 });`,

  crate: `// STYLIZED WOODEN CRATE — plank texture, iron banding, real keyhole cut
model.createGroup("Crate");

model.createBox({ name: "Body", size: [1.6, 1.5, 1.6], position: [0, 0.75, 0], color: "#7C4D2B",
  material: { metallic: 0.02, roughness: 0.75, texture: "wood" }, parent: "Crate" });

// Iron bands
model.createBox({ name: "Band_H1", size: [1.66, 0.14, 1.66], position: [0, 0.35, 0], color: "graphite",
  material: { metallic: 0.8, roughness: 0.4, texture: "metal" }, parent: "Crate" });
model.createBox({ name: "Band_H2", size: [1.66, 0.14, 1.66], position: [0, 1.15, 0], color: "graphite",
  material: { metallic: 0.8, roughness: 0.4, texture: "metal" }, parent: "Crate" });
model.createBox({ name: "Band_V", size: [0.14, 1.56, 1.66], position: [0, 0.75, 0], color: "graphite",
  material: { metallic: 0.8, roughness: 0.4, texture: "metal" }, parent: "Crate" });

// Corner brackets via clone + mirror
model.createBox({ name: "Corner_A", size: [0.12, 1.56, 0.12], position: [-0.78, 0.75, -0.78], color: "graphite",
  material: { metallic: 0.8, roughness: 0.4 }, parent: "Crate" });
model.mirror("Corner_A", { axis: "x", name: "Corner_B", parent: "Crate" });
model.mirror("Corner_A", { axis: "z", name: "Corner_C", parent: "Crate" });
model.clone("Corner_A", { name: "Corner_D", position: [0.78, 0.75, 0.78], parent: "Crate" });

// Lid hinge + lock plate with a boolean keyhole
model.createBox({ name: "Lock_Plate", size: [0.4, 0.4, 0.08], position: [0, 0.75, 0.86], color: "brass",
  material: { metallic: 0.9, roughness: 0.28 }, parent: "Crate" });
model.createCylinder({ name: "KeyCut", radius: 0.07, height: 0.2, radialSegments: 12,
  position: [0, 0.8, 0.86], rotation: [90, 0, 0], color: "#000" });
model.createBox({ name: "KeySlot", size: [0.06, 0.16, 0.2], position: [0, 0.68, 0.86], color: "#000" });
model.boolean({ op: "subtract", target: "Lock_Plate", tool: "KeyCut", name: "Lock_Plate", removeTool: true });
model.boolean({ op: "subtract", target: "Lock_Plate", tool: "KeySlot", name: "Lock_Plate", removeTool: false });

model.createCylinder({ name: "Hinge_Pin", radius: 0.06, height: 0.5, radialSegments: 12,
  position: [0, 1.54, -0.8], rotation: [0, 0, 90], color: "pewter",
  material: { metallic: 0.85, roughness: 0.35 }, parent: "Crate" });

// Stenciled label strip
model.createPlane({ name: "Label", width: 0.9, height: 0.3, position: [0.45, 1.15, 0.821], color: "cream",
  material: { roughness: 0.9, texture: "paper" }, parent: "Crate" });

model.animate("Crate", { mode: "bob", amplitude: 0.12, duration: 2.4 });`,

  tower: `// MEDIEVAL WATCHTOWER — stone texture, battlements, banner, glowing windows
model.createGroup("Tower");

model.createCylinder({ name: "Shaft", radiusTop: 1.0, radiusBottom: 1.25, height: 5,
  radialSegments: 24, position: [0, 2.5, 0], color: "slate",
  material: { metallic: 0.02, roughness: 0.9, texture: "stone" }, parent: "Tower" });

// Battlement ring
model.radialArray({ count: 10, radius: 1.15, center: [0, 5.25, 0], axis: "y" }, (i, deg, pos) => {
  model.createBox({ name: "Crenel_" + i, size: [0.42, 0.55, 0.28], position: pos, rotation: [0, -deg, 0],
    color: "stone", material: { texture: "stone", roughness: 0.9 }, parent: "Tower" });
});
model.createTorus({ name: "Walkway", radius: 1.15, tube: 0.09, radialSegments: 8, tubularSegments: 36,
  position: [0, 5.0, 0], rotation: [90, 0, 0], color: "graphite",
  material: { metallic: 0.6, roughness: 0.5 }, parent: "Tower" });

// Conical roof
model.createCone({ name: "Roof", radius: 1.35, height: 1.8, radialSegments: 24,
  position: [0, 6.35, 0], color: "wine", material: { metallic: 0.1, roughness: 0.7, texture: "scales" }, parent: "Tower" });
model.createSphere({ name: "Roof_Finial", radius: 0.14, position: [0, 7.3, 0], color: "gold",
  material: { metallic: 0.95, roughness: 0.15 }, parent: "Tower" });

// Door (boolean cut) + glowing arrow-slits
model.createBox({ name: "DoorCut", size: [0.7, 1.4, 0.6], position: [0, 0.7, 1.1], color: "#000" });
model.boolean({ op: "subtract", target: "Shaft", tool: "DoorCut", name: "Shaft", removeTool: true });
model.createBox({ name: "Door", size: [0.62, 1.3, 0.1], position: [0, 0.65, 1.12], color: "bronze",
  material: { texture: "wood", roughness: 0.8 }, parent: "Tower" });
model.createBox({ name: "Slit_1", size: [0.1, 0.7, 0.1], position: [0, 3.4, 1.06], color: "amber",
  material: { emissive: "#FFBF00", emissiveIntensity: 1.6 }, parent: "Tower" });
model.createBox({ name: "Slit_2", size: [0.1, 0.7, 0.1], position: [0.9, 4.2, 0.6], rotation: [0, -45, 0], color: "amber",
  material: { emissive: "#FFBF00", emissiveIntensity: 1.6 }, parent: "Tower" });

// Banner pole + flag
model.createCylinder({ name: "Banner_Pole", radius: 0.04, height: 1.2, radialSegments: 8,
  position: [0.9, 7.0, 0], color: "pewter", material: { metallic: 0.8 }, parent: "Tower" });
model.createPlane({ name: "Flag", width: 0.9, height: 0.55, position: [1.45, 7.25, 0], rotation: [0, 90, 0],
  color: "crimson", material: { doubleSide: true, texture: "fabric" }, parent: "Tower" });

model.animate("Flag", { mode: "swing", axis: "y", angle: 14, duration: 2.2 });
model.animate("Slit_1", { mode: "pulse", amount: 0.1, duration: 1.8 });`,

  car: `// SPORTS CAR — low-poly muscle coupe, spinning wheels, glowing lights
const W = 1.9, L = 4.4, H = 0.55;
model.createGroup("Car");

model.createBox({ name: "Chassis", size: [W, H, L], position: [0, 0.55, 0], color: "ruby",
  material: { metallic: 0.75, roughness: 0.25, texture: "carbon" }, parent: "Car" });

// Wedge cabin + windshield rake
model.createWedge({ name: "Cabin_Top", size: [W * 0.82, 0.5, L * 0.34], position: [0, 1.05, -0.15], rotation: [0, 180, 0],
  color: "coal", material: { metallic: 0.6, roughness: 0.3 }, parent: "Car" });
model.createBox({ name: "Hood", size: [W * 0.9, 0.16, L * 0.3], position: [0, 0.9, 1.25], color: "ruby",
  material: { metallic: 0.75, roughness: 0.25, texture: "carbon" }, parent: "Car" });
model.createBox({ name: "Trunk", size: [W * 0.9, 0.14, L * 0.24], position: [0, 0.9, -1.5], color: "ruby",
  material: { metallic: 0.75, roughness: 0.25 }, parent: "Car" });

// Head & tail lights
model.createBox({ name: "HLight_L", size: [0.42, 0.14, 0.06], position: [-0.6, 0.68, L / 2 + 0.01], color: "snow",
  material: { emissive: "#FFF7CC", emissiveIntensity: 2.2 }, parent: "Car" });
model.mirror("HLight_L", { axis: "x", name: "HLight_R", parent: "Car" });
model.createBox({ name: "TLight_L", size: [0.5, 0.1, 0.05], position: [-0.55, 0.7, -L / 2 - 0.01], color: "crimson",
  material: { emissive: "#DC143C", emissiveIntensity: 1.6 }, parent: "Car" });
model.mirror("TLight_L", { axis: "x", name: "TLight_R", parent: "Car" });

// Wheels: cylinder + rim clone
const wheelPos = [[-W / 2 - 0.08, 0.42, 1.35], [W / 2 + 0.08, 0.42, 1.35], [-W / 2 - 0.08, 0.42, -1.35], [W / 2 + 0.08, 0.42, -1.35]];
wheelPos.forEach((p, i) => {
  model.createCylinder({ name: "Wheel_" + i, radius: 0.42, height: 0.3, radialSegments: 22,
    position: p, rotation: [0, 0, 90], color: "coal",
    material: { roughness: 0.9, texture: "rubber" }, parent: "Car" });
  model.createCylinder({ name: "Rim_" + i, radius: 0.24, height: 0.32, radialSegments: 16,
    position: p, rotation: [0, 0, 90], color: "silver",
    material: { metallic: 0.95, roughness: 0.15, texture: "brushed" }, parent: "Car" });
});

// Spoiler
model.createBox({ name: "Spoiler_Wing", size: [W * 0.9, 0.07, 0.4], position: [0, 1.15, -L / 2 + 0.15], color: "coal",
  material: { metallic: 0.7, roughness: 0.3 }, parent: "Car" });
model.createBox({ name: "Spoiler_Strut_L", size: [0.07, 0.28, 0.07], position: [-0.6, 1.0, -L / 2 + 0.2], color: "graphite", parent: "Car" });
model.mirror("Spoiler_Strut_L", { axis: "x", name: "Spoiler_Strut_R", parent: "Car" });

// Animations: wheels roll, car idles with a subtle bob
model.animate("Wheel_0", { mode: "spin", axis: "x", turns: 3, duration: 3 });
model.animate("Wheel_1", { mode: "spin", axis: "x", turns: 3, duration: 3 });
model.animate("Wheel_2", { mode: "spin", axis: "x", turns: 3, duration: 3 });
model.animate("Wheel_3", { mode: "spin", axis: "x", turns: 3, duration: 3 });
model.animate("Car", { mode: "bob", amplitude: 0.04, duration: 1.2 });`
};
