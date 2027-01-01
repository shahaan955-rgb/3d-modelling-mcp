const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const C = {
  dark: "#202733", black: "#111827", silver: "#aeb8c4", white: "#e8edf2",
  blue: "#3978c8", lightBlue: "#83c5f4", red: "#c63b3b", orange: "#e58b35",
  yellow: "#e8c34a", green: "#4e9364", brown: "#80583d", wood: "#a8794f",
  glass: "#75b9d8", gray: "#747f8c", pink: "#d982a6", purple: "#8059b5"
};
function inferAssemblyGroup(name) {
  const value=String(name||"").toLowerCase();
  if(/roof|chimney|gutter|tile/.test(value)) return "Architecture/Roof";
  if(/window|glazing|glass|mullion|shutter/.test(value)) return "Architecture/Windows";
  if(/door|porch|entry|step|sconce|knob/.test(value)) return "Architecture/Entry";
  if(/wall|foundation|slab|pier|header|floor|column|canopy/.test(value)) return "Architecture/Structure";
  if(/fan|air_|air-|cooling|louver|intake|reservoir|water_|water-|caster|compressor/.test(value)) return "Appliance/Airflow-Water";
  if(/fridge|freezer|refrigerator|shelf|bin|condenser/.test(value)) return "Appliance/Storage";
  if(/washer|drum|detergent|porthole|cycle/.test(value)) return "Appliance/Washing";
  if(/key|keyboard|touchpad|screen|display|camera|sensor|monitor|phone/.test(value)) return "Electronics/Controls";
  if(/hinge|chassis|aluminium|aluminum|screw|port|speaker|vent|foot/.test(value)) return "Electronics/Body";
  if(/wheel|tire|engine|bumper|spoiler|fuselage|wing|handlebar|frame/.test(value)) return "Transport/Assembly";
  if(/seat|backrest|cushion|pillow|mattress|tabletop|leg|drawer|arm|shelf/.test(value)) return "Furniture/Assembly";
  return "General/Details";
}
function inferMaterial(name) {
  const value=String(name||"").toLowerCase();
  if(/glass|lens|window_glass|display_glass|water_bottle|bottle_body/.test(value))
    return {metallic:0.04,roughness:0.12,opacity:0.72};
  if(/aluminium|aluminum|metal|hinge|screw|steel|alloy|handle|ring|grille/.test(value))
    return {metallic:0.78,roughness:0.28};
  if(/rubber|gasket|tire|tyre|caster|foot|pad|seal/.test(value))
    return {metallic:0.02,roughness:0.84};
  if(/wood|timber|roof_tile|door|shelf|book|cushion|fabric|mattress/.test(value))
    return {metallic:0.02,roughness:0.76};
  if(/plastic|cabinet|panel|bezel|button|knob|louver|shutter/.test(value))
    return {metallic:0.12,roughness:0.48};
  return {metallic:0.06,roughness:0.62};
}
const part = (parts, primitive, name, position, scale, color, extra={}) => {
  const group=extra.group||inferAssemblyGroup(name);
  const material=extra.material||inferMaterial(name);
  parts.push({primitive,name,position,scale,color,material,...(group?{group}:{}),...extra});
};
const box = (p,n,pos,scale,color,extra={}) => part(p,"cube",n,pos,scale,color,Array.isArray(extra)?{rotation:extra}:extra);
const cyl = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"cylinder",n,pos,scale,color,{rotation,...extra});
const sphere = (p,n,pos,scale,color,extra={}) => part(p,"sphere",n,pos,scale,color,extra);
const torus = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"torus",n,pos,scale,color,{rotation,...extra});
const cone = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"cone",n,pos,scale,color,{rotation,...extra});

const roundedBox = (p, name, position, dimensions, color, bevel = 0.08, bevelSegments = 3, extra = {}) => {
  const metal = /aluminium|chassis|hinge|service_screw|screw|trim/.test(name);
  const glass = /glass|display_active_pixels|touchpad|sensor/.test(name);
  const material = metal
    ? { metallic: 0.82, roughness: 0.27 }
    : glass
      ? { metallic: 0.08, roughness: 0.12 }
      : { metallic: 0.12, roughness: 0.48 };
  return part(p, "rounded_box", name, position, [1, 1, 1], color, {
    width: dimensions[0], height: dimensions[1], depth: dimensions[2],
    bevel_radius: bevel, bevel_segments: bevelSegments, material, ...extra
  });
};
function laptop(p, detail, options = {}) {
  const style = ["ultrabook", "workstation", "gaming"].includes(options.style) ? options.style : "ultrabook";
  const palette = style === "gaming"
    ? { body: "#343b49", deck: "#202733", key: "#343c4b", accent: "#dc4b55", screen: "#142039", trim: "#68768b" }
    : style === "workstation"
      ? { body: "#4b515b", deck: "#252a32", key: "#414853", accent: "#5a9bd5", screen: "#172b43", trim: "#89929e" }
      : { body: "#aeb8c4", deck: "#343b45", key: "#626d7b", accent: "#3978c8", screen: "#173b5b", trim: "#e0e5eb" };
  const bodyColor = /^#[0-9a-fA-F]{6}$/.test(options.body_color || "") ? options.body_color : palette.body;
  const accentColor = /^#[0-9a-fA-F]{6}$/.test(options.accent_color || "") ? options.accent_color : palette.accent;
  const keyColor = palette.key;
  const openAngle = clamp(Number(options.screen_angle ?? 110), 95, 135);
  const lidDelta = 90 - openAngle;
  const lidRadians = lidDelta * Math.PI / 180;
  const lidPosition = ([x, y, z]) => {
    const py = y - 0.105, pz = z + 0.82;
    return [x, 0.105 + py * Math.cos(lidRadians) - pz * Math.sin(lidRadians),
      -0.82 + py * Math.sin(lidRadians) + pz * Math.cos(lidRadians)];
  };
  const lidBox = (name, position, dimensions, color, bevel = 0.035, segments = 3) =>
    roundedBox(p, name, lidPosition(position), dimensions, color, bevel, segments, { rotation: [lidDelta, 0, 0] });
  const lidSphere = (name, position, scale, color) =>
    sphere(p, name, lidPosition(position), scale, color, { rotation: [lidDelta, 0, 0] });

  // Precision-machined lower enclosure and upper deck.
  roundedBox(p, "unibody_aluminium_chassis", [0, 0, 0], [2.58, 0.15, 1.76], bodyColor, 0.075, 5);
  roundedBox(p, "keyboard_deck", [0, 0.085, -0.08], [2.48, 0.025, 1.55], palette.deck, 0.045, 4);
  roundedBox(p, "keyboard_recess", [0, 0.101, -0.19], [2.25, 0.012, 0.91], "#1b2028", 0.035, 3);

  // Individually modelled keycaps. The key count scales with the requested detail.
  const rowCount = detail === "low" ? 4 : 5;
  const columnCount = detail === "low" ? 10 : detail === "high" ? 14 : 13;
  let keyIndex = 0;
  for (let row = 0; row < rowCount; row++) {
    for (let column = 0; column < columnCount; column++) {
      const pitchX = 2.15 / Math.max(1, columnCount - 1);
      const x = -1.075 + column * pitchX;
      const z = -0.54 + row * 0.155;
      const special = row === rowCount - 1 && (column === Math.floor(columnCount / 2) || column === 0);
      const keyWidth = special ? 0.16 : Math.min(0.145, pitchX * 0.88);
      const color = row === 0 && column === 0 ? accentColor : keyColor;
      roundedBox(p, "keycap_" + String(++keyIndex).padStart(2, "0"), [x, 0.132, z],
        [keyWidth, 0.043, 0.112], color, 0.009, detail === "high" ? 4 : 3);
      if (detail !== "low" && ((row * columnCount + column) % (detail === "high" ? 2 : 3) === 0)) {
        roundedBox(p, "key_legend_" + keyIndex, [x, 0.155, z - 0.014],
          [Math.min(0.045, keyWidth * 0.42), 0.004, 0.006], "#c8d1dc", 0.002, 2);
      }
    }
  }

  // Dedicated power/fingerprint sensor.
  roundedBox(p, "power_fingerprint_key", [1.105, 0.127, -0.54], [0.105, 0.036, 0.12], accentColor, 0.012, 4);
  roundedBox(p, "power_sensor_glass", [1.105, 0.147, -0.54], [0.055, 0.004, 0.065], "#202733", 0.008, 3);

  // Recessed glass touchpad, border and subtle haptic mark.
  roundedBox(p, "touchpad_bezel", [0, 0.105, 0.565], [0.83, 0.018, 0.455], "#6d7886", 0.035, 5);
  roundedBox(p, "precision_glass_touchpad", [0, 0.117, 0.565], [0.785, 0.012, 0.408], "#a8b2bf", 0.03, 5);
  roundedBox(p, "touchpad_haptic_mark", [0, 0.124, 0.72], [0.16, 0.003, 0.004], "#657180", 0.002, 2);

  // Left/right speaker chambers and machined acoustic slots.
  for (const side of [-1, 1]) {
    roundedBox(p, "speaker_panel_" + side, [side * 1.145, 0.104, -0.015], [0.16, 0.012, 0.72], "#28303a", 0.025, 3);
    for (let slot = 0; slot < (detail === "low" ? 4 : 7); slot++) {
      roundedBox(p, "speaker_slot_" + side + "_" + slot,
        [side * 1.145, 0.112, -0.29 + slot * 0.092], [0.075, 0.006, 0.012], "#0f141b", 0.004, 2);
    }
  }

  // Cooling inlets, feet and service screws on the underside.
  const ventCount = detail === "low" ? 6 : detail === "high" ? 14 : 10;
  for (let i = 0; i < ventCount; i++) {
    roundedBox(p, "underside_vent_" + i, [-0.72 + i * 1.44 / Math.max(1, ventCount - 1), -0.078, -0.48],
      [0.075, 0.008, 0.23], "#171d25", 0.004, 2);
  }
  for (const x of [-1.03, 1.03]) for (const z of [-0.67, 0.67]) {
    roundedBox(p, "rubber_isolation_foot_" + x + "_" + z, [x, -0.088, z], [0.32, 0.025, 0.16], "#252a31", 0.025, 3);
    cyl(p, "chassis_service_screw_" + x + "_" + z, [x * 0.91, -0.077, z * 0.88],
      [0.018, 0.006, 0.018], "#66717e", [0, 0, 0], { segments: 12, material: { metallic: 0.9, roughness: 0.24 } });
  }

  // I/O ports and rear exhaust details.
  for (let i = 0; i < 3; i++) {
    roundedBox(p, "left_io_port_" + i, [-1.296, 0.005, -0.48 + i * 0.24],
      [0.012, 0.055, 0.105], "#111820", 0.006, 2);
  }
  for (let i = 0; i < 3; i++) {
    roundedBox(p, "right_io_port_" + i, [1.296, 0.005, -0.38 + i * 0.24],
      [0.012, 0.055, 0.105], "#111820", 0.006, 2);
  }
  roundedBox(p, "rear_exhaust_grille", [0, -0.005, -0.873], [1.35, 0.055, 0.018], "#1b222c", 0.007, 3);

  // Dual precision hinges with metal mounts.
  for (const x of [-0.78, 0.78]) {
    roundedBox(p, "hinge_mount_" + x, [x, 0.112, -0.79], [0.34, 0.075, 0.16], "#68727e", 0.025, 4);
    cyl(p, "hinge_barrel_" + x, [x, 0.145, -0.815], [0.19, 0.052, 0.052], "#46515e", [90, 0, 0], { segments: 28, material: { metallic: 0.88, roughness: 0.2 } });
    roundedBox(p, "hinge_cap_" + x, [x, 0.145, -0.86], [0.075, 0.065, 0.035], bodyColor, 0.012, 3);
  }

  // Rotatable display lid: aluminium shell, black bezel, glass and designed interface.
  lidBox("display_aluminium_lid", [0, 1.0, -0.82], [2.56, 1.79, 0.085], bodyColor, 0.07, 5);
  lidBox("display_front_bezel", [0, 1.0, -0.767], [2.43, 1.66, 0.024], "#171c24", 0.045, 5);
  lidBox("edge_to_edge_display_glass", [0, 1.0, -0.75], [2.34, 1.54, 0.012], "#070b11", 0.035, 5);
  lidBox("display_active_pixels", [0, 1.0, -0.742], [2.29, 1.49, 0.007], palette.screen, 0.028, 4);
  lidBox("screen_top_status_bar", [0, 1.68, -0.737], [2.20, 0.055, 0.006], "#263e58", 0.012, 3);
  lidBox("screen_wallpaper_highlight", [-0.43, 0.98, -0.736], [0.72, 0.62, 0.006], accentColor, 0.12, 4);
  lidBox("screen_widget_panel", [0.68, 0.98, -0.736], [0.43, 0.78, 0.006], "#273d55", 0.035, 4);
  lidBox("screen_dock", [0, 0.32, -0.735], [1.12, 0.075, 0.006], "#6e879f", 0.025, 4);
  lidBox("screen_lower_trim", [0, 0.105, -0.755], [0.74, 0.025, 0.012], palette.trim, 0.008, 3);
  lidSphere("camera_lens", [0, 1.79, -0.75], [0.025, 0.025, 0.012], "#090d13");
  lidSphere("ambient_light_sensor", [0.085, 1.79, -0.75], [0.012, 0.012, 0.008], "#4a647a");
}function car(p,d,sport=false) {
  const body=sport?C.red:C.blue;
  box(p,"lower_body",[0,.48,0],[3.5,.48,1.45],body);
  box(p,"hood",[1.15,.72,0],[1.1,.12,1.42],body);
  box(p,"trunk",[-1.35,.69,0],[.75,.14,1.4],body);
  box(p,"cabin",[-.12,1.05,0],[1.75,.72,1.25],body);
  box(p,"front_windshield",[.73,1.08,0],[.06,.58,1.12],C.glass,[0,0,-15]);
  box(p,"rear_window",[-.98,1.08,0],[.06,.55,1.08],C.glass,[0,0,15]);
  for(const z of [-.64,.64]) {
    box(p,"side_window_front",[.28,1.13,z],[.82,.48,.025],C.glass);
    box(p,"side_window_rear",[-.55,1.13,z],[.55,.48,.025],C.glass);
    box(p,"door_trim",[.0,.73,z],[1.5,.035,.025],C.gray);
    for(const x of [-1.12,1.12]) {
      torus(p,"rubber_tire",[x,.43,z*1.13],[.36,.36,.16],C.black,[90,0,0],{segments:20,rings:10});
      cyl(p,"alloy_hub",[x,.43,z*1.15],[.2,.2,.18],C.silver,[90,0,0]);
    }
    box(p,"side_mirror",[.73,1.25,z*1.18],[.2,.12,.18],C.black);
  }
  for(const z of [-.48,.48]) {
    box(p,"headlight",[1.78,.65,z],[.08,.18,.32],C.yellow);
    box(p,"taillight",[-1.78,.65,z],[.08,.18,.32],C.red);
  }
  box(p,"front_grille",[1.79,.43,0],[.04,.2,.65],C.black);
  box(p,"front_bumper",[1.8,.27,0],[.16,.12,1.4],C.gray);
  box(p,"rear_bumper",[-1.8,.28,0],[.14,.12,1.4],C.gray);
  if(sport) { box(p,"rear_spoiler",[-1.5,1.0,0],[.45,.06,1.55],C.black); }
}
function chair(p) {
  box(p,"seat",[0,1,0],[1.25,.18,1.1],C.wood);
  box(p,"backrest",[0,1.85,-.46],[1.25,1.55,.16],C.wood);
  for(const x of [-.5,.5]) for(const z of [-.42,.42]) box(p,"leg",[x,.48,z],[.13,.95,.13],C.dark);
  for(const x of [-.5,.5]) box(p,"back_support",[x,1.65,-.43],[.12,1.3,.12],C.dark);
}
function table(p) {
  box(p,"tabletop",[0,1.25,0],[2.5,.18,1.5],C.wood);
  for(const x of [-1,1]) for(const z of [-.55,.55]) box(p,"table_leg",[x,.6,z],[.16,1.2,.16],C.dark);
  box(p,"drawer_front",[0,1.03,-.55],[.75,.22,.035],C.brown);
}
function mug(p) {
  cyl(p,"mug_body",[0,.55,0],[.48,.58,.48],C.white);
  cyl(p,"coffee_surface",[0,1.14,0],[.39,.025,.39],C.brown);
  torus(p,"mug_handle",[.5,.65,0],[.29,.29,.09],C.white,[90,0,0]);
}
function bottle(p) {
  cyl(p,"bottle_body",[0,.8,0],[.42,.78,.42],C.lightBlue);
  cyl(p,"bottle_neck",[0,1.65,0],[.2,.22,.2],C.lightBlue);
  cyl(p,"bottle_cap",[0,1.9,0],[.22,.12,.22],C.blue);
}
function house(p, detail="medium", options={}) {
  const wall = /^#[0-9a-fA-F]{6}$/.test(options.wall_color||"") ? options.wall_color : "#d7c6aa";
  const roof = /^#[0-9a-fA-F]{6}$/.test(options.roof_color||"") ? options.roof_color : "#873f36";
  const trim = /^#[0-9a-fA-F]{6}$/.test(options.trim_color||"") ? options.trim_color : "#f0e6d5";
  const windowGlass = "#7eb8cf";
  const high = detail==="high", low=detail==="low";
  const width=2.8, depth=2.5, wallHeight=1.9, front=depth/2;
  roundedBox(p,"reinforced_foundation",[0,0.08,0],[3.05,0.22,2.76],"#777d82",0.055,4);
  roundedBox(p,"ground_floor_slab",[0,0.22,0],[2.88,0.12,2.62],"#b5a995",0.035,3);
  // Exterior shell is split into named walls so an AI can edit each facade independently.
  // Front wall segments deliberately leave actual openings for the door and two windows.
  for(const side of [-1,1]) {
    const x=side*0.88;
    roundedBox(p,"front_outer_pier_"+side,[side*1.33,1.18,front-0.06],[0.14,1.9,0.18],wall,0.02,3);
    roundedBox(p,"front_inner_pier_"+side,[side*0.46,1.18,front-0.06],[0.14,1.9,0.18],wall,0.02,3);
    roundedBox(p,"front_window_sill_wall_"+side,[x,0.63,front-0.06],[0.72,0.82,0.18],wall,0.02,3);
    roundedBox(p,"front_window_header_"+side,[x,2.02,front-0.06],[0.72,0.24,0.18],wall,0.02,3);
  }
  roundedBox(p,"door_header",[0,2.03,front-0.06],[0.78,0.22,0.18],wall,0.02,3);
  roundedBox(p,"rear_wall",[0,1.18,-front+0.06],[2.8,1.9,0.18],wall,0.025,3);
  // Side walls are split around actual window apertures.
  for(const side of [-1,1]) {
    roundedBox(p,"side_front_pier_"+side,[side*1.31,1.18,0.98],[0.18,1.9,0.54],wall,0.02,3);
    roundedBox(p,"side_rear_pier_"+side,[side*1.31,1.18,-0.98],[0.18,1.9,0.54],wall,0.02,3);
    roundedBox(p,"side_window_sill_wall_"+side,[side*1.31,0.61,0],[0.18,0.84,1.42],wall,0.02,3);
    roundedBox(p,"side_window_header_"+side,[side*1.31,2.02,0],[0.18,0.22,1.42],wall,0.02,3);
  }
  roundedBox(p,"interior_floor",[0,0.34,0],[2.65,0.055,2.35],"#c4b59e",0.015,2);
  // Front entry, frame, glazing, hardware and steps.
  roundedBox(p,"entrance_door_frame",[0,1.13,front+0.035],[0.76,1.62,0.12],trim,0.035,4);
  roundedBox(p,"entrance_door",[0,1.13,front+0.105],[0.62,1.49,0.055],"#75513b",0.025,4);
  roundedBox(p,"door_upper_inset",[0,1.48,front+0.139],[0.43,0.55,0.012],"#8d684e",0.025,3);
  roundedBox(p,"door_lower_inset",[0,0.82,front+0.139],[0.43,0.48,0.012],"#684631",0.02,3);
  sphere(p,"door_knob",[0.22,1.12,front+0.17],[0.045,0.045,0.035],C.yellow);
  for(let step=0;step<2;step++)
    roundedBox(p,"entry_step_"+step,[0,0.16-step*0.035,front+0.28+step*0.18],[1.05,0.12,0.34],"#a7a19a",0.035,3);
  // Two front windows with frames, glazing, mullions and shutters.
  for(const x of [-0.91,0.91]) {
    roundedBox(p,"front_window_frame_"+x,[x,1.38,front+0.045],[0.78,0.84,0.10],trim,0.035,4);
    roundedBox(p,"front_window_glass_"+x,[x,1.38,front+0.103],[0.64,0.70,0.018],windowGlass,0.018,3,{material:{metallic:0.04,roughness:0.12}});
    roundedBox(p,"front_window_mullion_v_"+x,[x,1.38,front+0.118],[0.035,0.7,0.025],trim,0.008,2);
    roundedBox(p,"front_window_mullion_h_"+x,[x,1.38,front+0.12],[0.64,0.035,0.025],trim,0.008,2);
    for(const side of [-1,1])
      roundedBox(p,"front_window_shutter_"+x+"_"+side,[x+side*0.47,1.38,front+0.015],[0.13,0.82,0.08],"#76533e",0.018,3);
    roundedBox(p,"front_window_sill_"+x,[x,0.93,front+0.07],[0.9,0.08,0.18],"#b1a99e",0.018,3);
  }
  // Side facade glazing fits into the split wall opening rather than sitting on a solid wall.
  for(const side of [-1,1]) {
    roundedBox(p,"side_window_frame_"+side,[side*1.415,1.37,0],[0.10,0.76,0.82],trim,0.03,4);
    roundedBox(p,"side_window_glass_"+side,[side*1.47,1.37,0],[0.018,0.62,0.68],windowGlass,0.018,3);
    roundedBox(p,"side_window_mullion_"+side,[side*1.485,1.37,0],[0.02,0.62,0.035],trim,0.006,2);
    roundedBox(p,"side_window_sill_"+side,[side*1.45,0.96,0],[0.14,0.07,0.92],"#b1a99e",0.015,3);
  }
  // Gabled roof panels, fascia, ridge, eaves and rain gutters.
  for(const side of [-1,1]) {
    roundedBox(p,"pitched_roof_panel_"+side,[side*0.72,2.25,0],[1.75,0.15,2.82],roof,0.035,4,{rotation:[0,0,side*34]});
    roundedBox(p,"roof_fascia_"+side,[side*1.38,1.99,0],[0.12,0.22,2.86],trim,0.018,3,{rotation:[0,0,side*34]});
    roundedBox(p,"roof_gutter_"+side,[side*1.38,1.86,0],[0.11,0.095,2.9],"#666c72",0.025,3);
  }
  roundedBox(p,"roof_ridge_cap",[0,2.75,0],[0.19,0.14,2.9],trim,0.045,4);
  if(!low) {
    const rows=high?4:2, cols=high?7:4;
    for(const side of [-1,1]) for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      roundedBox(p,"roof_tile_"+side+"_"+row+"_"+col,
        [side*(0.23+row*0.24),2.68-row*0.13,-1.05+col*(2.1/Math.max(1,cols-1))],
        [0.30,0.018,0.27],side<0?"#985047":"#7d3b35",0.012,2,
        {rotation:[0,0,side*34]});
    }
  }
  // Chimney, cap and exterior lighting.
  roundedBox(p,"brick_chimney",[-0.83,2.78,-0.62],[0.35,0.85,0.38],"#9a6553",0.035,3);
  roundedBox(p,"chimney_cap",[-0.83,3.23,-0.62],[0.45,0.10,0.48],"#55585d",0.025,3);
  for(const x of [-0.42,0.42]) {
    roundedBox(p,"entry_sconce_"+x,[x,1.82,front+0.09],[0.12,0.25,0.08],"#353b43",0.025,3);
    sphere(p,"entry_light_"+x,[x,1.82,front+0.15],[0.055,0.08,0.035],C.yellow);
  }
  // Porch canopy and supports.
  roundedBox(p,"porch_canopy",[0,2.02,front+0.36],[1.72,0.13,0.72],roof,0.035,3);
  for(const x of [-0.72,0.72])
    roundedBox(p,"porch_column_"+x,[x,1.07,front+0.62],[0.11,1.65,0.11],trim,0.025,4);
} 
function airCooler(p, detail="medium", options={}) {
  const bodyColor = /^#[0-9a-fA-F]{6}$/.test(options.body_color||"") ? options.body_color : "#d8e0e5";
  const accent = /^#[0-9a-fA-F]{6}$/.test(options.accent_color||"") ? options.accent_color : "#2580a8";
  const high=detail==="high", low=detail==="low";
  // Main evaporative cooler cabinet, serviceable front panel and removable tank.
  roundedBox(p,"air_cooler_main_cabinet",[0,1.18,0],[1.75,2.18,1.18],bodyColor,0.11,5,{material:{metallic:0.16,roughness:0.42}});
  roundedBox(p,"front_air_intake_recess",[0,1.48,0.61],[1.42,1.18,0.055],"#28343b",0.075,4);
  roundedBox(p,"evaporative_honeycomb_pad",[0,1.48,0.65],[1.30,1.06,0.025],"#9bbaa9",0.045,4);
  const grid=low?3:high?6:4;
  for(let row=0;row<grid;row++) for(let col=0;col<grid;col++) {
    roundedBox(p,"cooling_pad_cell_"+row+"_"+col,
      [-0.54+col*(1.08/(grid-1)),1.12+row*(0.72/(grid-1)),0.671],
      [0.12,0.09,0.012],"#5e8f81",0.012,2);
  }
  // Guard bars protect the rotor while leaving the cooling pad visible.
  for(let i=0;i<(high?11:low?5:8);i++) {
    const x=-0.62+i*(1.24/((high?11:low?5:8)-1));
    roundedBox(p,"intake_vertical_guard_"+i,[x,1.48,0.69],[0.018,1.04,0.035],"#c5d0d6",0.008,2,{material:{metallic:0.68,roughness:0.3}});
  }
  for(let i=0;i<(high?9:low?5:7);i++) {
    const y=1.0+i*(0.96/((high?9:low?5:7)-1));
    roundedBox(p,"intake_horizontal_guard_"+i,[0,y,0.70],[1.28,0.018,0.035],"#c5d0d6",0.008,2,{material:{metallic:0.68,roughness:0.3}});
  }
  // Fan hub and five curved-looking radial blades behind the protective grille.
  cyl(p,"fan_rotor_hub",[0,1.48,0.52],[0.13,0.10,0.13],"#3c4a55",[90,0,0],{segments:32,material:{metallic:0.55,roughness:0.28}});
  for(let blade=0;blade<5;blade++) {
    const angle=blade*72;
    const radians=angle*Math.PI/180;
    roundedBox(p,"fan_blade_"+blade,[Math.sin(radians)*0.28,1.48+Math.cos(radians)*0.28,0.54],
      [0.17,0.43,0.035],"#d7e1e5",0.075,4,{rotation:[0,0,angle+16]});
  }
  roundedBox(p,"fan_guard_outer_ring",[0,1.48,0.70],[1.26,1.02,0.028],"#b8c5cc",0.085,4);
  // Lower water reservoir, fill gauge and removable drain access.
  roundedBox(p,"lower_water_reservoir",[0,0.39,0.03],[1.73,0.62,1.12],"#d5dce1",0.08,5);
  roundedBox(p,"reservoir_front_panel",[0,0.39,0.61],[1.25,0.39,0.035],"#b6c5ce",0.045,4);
  roundedBox(p,"water_level_window",[0.59,0.40,0.635],[0.13,0.30,0.018],"#6ab6d1",0.025,4,{material:{metallic:0.02,roughness:0.12}});
  roundedBox(p,"reservoir_drain_cap",[-0.58,0.34,0.64],[0.14,0.12,0.035],"#4e5963",0.025,3);
  // Top control deck with display, rotary selector and physical buttons.
  roundedBox(p,"top_control_console",[0,2.36,0.12],[1.45,0.20,0.72],"#4b5964",0.065,4);
  roundedBox(p,"digital_control_display",[-0.32,2.47,0.27],[0.42,0.012,0.22],"#142c3d",0.025,3);
  for(let i=0;i<3;i++) {
    cyl(p,"mode_button_"+i,[0.12+i*0.22,2.48,0.27],[0.055,0.025,0.055],accent,[0,0,0],{segments:20});
  }
  cyl(p,"fan_speed_dial",[-0.62,2.48,0.20],[0.09,0.035,0.09],"#c5d2d8",[0,0,0],{segments:24});
  // Adjustable outlet louvers across the upper edge.
  for(let i=0;i<(high?9:low?4:6);i++) {
    roundedBox(p,"air_direction_louver_"+i,[-0.57+i*(1.14/((high?9:low?4:6)-1)),2.05,0.635],
      [0.11,0.24,0.06],accent,0.025,3,{rotation:[0,0,-8]});
  }
  // Rear service grille, carry handles and rolling casters.
  for(let i=0;i<(high?12:7);i++)
    roundedBox(p,"rear_motor_vent_"+i,[-0.62+i*(1.24/((high?12:7)-1)),1.28,-0.60],
      [0.055,0.42,0.018],"#52616b",0.012,2);
  roundedBox(p,"rear_service_cover",[0,0.92,-0.61],[0.92,0.48,0.045],"#aebbc3",0.045,4);
  for(const x of [-0.64,0.64]) {
    roundedBox(p,"side_carry_handle_"+x,[x,1.93,0],[0.10,0.36,0.24],"#687781",0.04,4);
    for(const z of [-0.38,0.38]) {
      cyl(p,"swivel_caster_"+x+"_"+z,[x,0.10,z],[0.12,0.10,0.12],"#3d4851",[90,0,0],{segments:20});
    }
  }
}

function waterCooler(p, detail="medium") {
  const high=detail==="high";
  roundedBox(p,"water_dispenser_cabinet",[0,0.92,0],[1.05,1.72,0.95],"#e6ebee",0.095,5);
  roundedBox(p,"upper_front_panel",[0,1.35,0.49],[0.89,0.72,0.045],"#d0d9df",0.055,4);
  roundedBox(p,"dispense_niche",[0,1.02,0.53],[0.63,0.55,0.05],"#26333e",0.045,4);
  for(const x of [-0.20,0.20]) {
    roundedBox(p,"tap_mount_"+x,[x,1.28,0.57],[0.16,0.20,0.08],"#8c969e",0.025,3);
    cyl(p,"water_tap_"+x,[x,1.13,0.62],[0.065,0.13,0.065],x<0?"#d34e45":"#397fc2",[90,0,0],{segments:24});
    roundedBox(p,"tap_lever_"+x,[x,1.46,0.59],[0.06,0.20,0.055],x<0?"#d34e45":"#397fc2",0.02,3);
  }
  roundedBox(p,"drip_tray_frame",[0,0.70,0.61],[0.70,0.12,0.30],"#7b8790",0.035,4);
  for(let i=0;i<(high?9:5);i++)
    roundedBox(p,"drip_tray_slot_"+i,[-0.28+i*0.07,0.77,0.62],[0.018,0.012,0.20],"#323d45",0.006,2);
  roundedBox(p,"lower_storage_door",[0,0.37,0.49],[0.76,0.46,0.035],"#f3f5f6",0.04,4);
  roundedBox(p,"storage_handle",[0.27,0.39,0.53],[0.12,0.035,0.035],"#87929b",0.012,3);
  roundedBox(p,"rear_compressor_panel",[0,0.95,-0.49],[0.72,0.88,0.04],"#aeb9c1",0.04,3);
  for(let i=0;i<(high?9:5);i++)
    roundedBox(p,"compressor_vent_"+i,[-0.27+i*0.0675,0.95,-0.52],[0.028,0.46,0.012],"#56636d",0.008,2);
  // Removable refill bottle and neck assembly.
  cyl(p,"water_bottle",[0,2.05,0],[0.42,0.65,0.42],"#8fc8db",[0,0,0],{segments:48,material:{metallic:0.02,roughness:0.14,opacity:0.72}});
  cyl(p,"bottle_neck",[0,2.76,0],[0.19,0.13,0.19],"#8fc8db",[0,0,0],{segments:36});
  cyl(p,"bottle_seal",[0,2.87,0],[0.21,0.055,0.21],"#d7e2e7",[0,0,0],{segments:36});
  roundedBox(p,"bottle_guard",[0,1.66,0],[0.94,0.16,0.90],"#bfcbd2",0.055,4);
  for(const x of [-0.39,0.39]) roundedBox(p,"cabinet_side_trim_"+x,[x,0.92,0],[0.035,1.55,0.82],"#c4ced5",0.012,2);
}

function refrigerator(p, detail="medium") {
  const high=detail==="high";
  const body="#cbd4dc";
  roundedBox(p,"refrigerator_outer_shell",[0,1.38,0],[1.55,2.72,1.12],body,0.085,5,{material:{metallic:0.72,roughness:0.3}});
  roundedBox(p,"upper_fresh_food_door",[0,1.92,0.58],[1.44,1.63,0.055],"#dce3e8",0.05,5,{material:{metallic:0.62,roughness:0.25}});
  roundedBox(p,"lower_freezer_door",[0,0.79,0.58],[1.44,0.55,0.055],"#bcc7d0",0.045,4,{material:{metallic:0.64,roughness:0.28}});
  for(const x of [-0.59,0.59]) {
    roundedBox(p,"door_vertical_handle_"+x,[x,1.90,0.64],[0.055,1.15,0.075],"#77838e",0.025,4,{material:{metallic:0.88,roughness:0.2}});
  }
  roundedBox(p,"dispenser_recess",[0.42,1.65,0.64],[0.32,0.65,0.04],"#293945",0.04,4);
  roundedBox(p,"dispenser_cup_rest",[0.42,1.39,0.70],[0.24,0.06,0.16],"#9ba8b1",0.02,3);
  roundedBox(p,"touch_control_panel",[0.42,2.15,0.64],[0.28,0.12,0.02],"#152a3a",0.018,3);
  for(let i=0;i<4;i++) sphere(p,"control_indicator_"+i,[0.32+i*0.065,2.15,0.66],[0.012,0.012,0.008],C.lightBlue);
  roundedBox(p,"freezer_brand_badge",[0,0.80,0.62],[0.24,0.05,0.015],"#7e8c96",0.012,3);
  // Inner compartment is included as real geometry for scenes where the doors are opened later.
  for(const z of [-0.22,0.05,0.30])
    roundedBox(p,"interior_shelf_"+z,[0,1.94,z],[1.22,0.025,0.70],"#b8c7d0",0.012,3,{material:{metallic:0.34,roughness:0.32}});
  for(const z of [-0.2,0.2])
    roundedBox(p,"door_bin_"+z,[0,1.42,z],[1.10,0.14,0.16],"#9eacb6",0.025,3);
  roundedBox(p,"bottom_kick_plate",[0,0.05,0],[1.30,0.08,0.92],"#68737c",0.025,3);
  for(const x of [-0.57,0.57]) roundedBox(p,"refrigerator_foot_"+x,[x,0.015,0.32],[0.20,0.06,0.18],"#3c454d",0.02,3);
  if(high) for(let i=0;i<8;i++)
    roundedBox(p,"rear_condenser_coil_"+i,[-0.55+i*0.157,1.1,-0.58],[0.025,1.1,0.025],"#626e78",0.008,2);
}

function washingMachine(p, detail="medium") {
  const high=detail==="high";
  roundedBox(p,"washer_outer_cabinet",[0,1.05,0],[1.55,2.05,1.12],"#d9e0e5",0.085,5,{material:{metallic:0.2,roughness:0.4}});
  roundedBox(p,"washer_control_deck",[0,1.93,0.58],[1.40,0.28,0.05],"#bac5ce",0.035,4);
  roundedBox(p,"washer_display",[0.36,1.96,0.62],[0.30,0.10,0.018],"#1b3346",0.015,3);
  cyl(p,"washer_program_dial",[-0.42,1.98,0.63],[0.13,0.045,0.13],"#687681",[0,0,0],{segments:32});
  for(let i=0;i<3;i++)
    roundedBox(p,"washer_function_button_"+i,[0.02+i*0.12,1.97,0.63],[0.07,0.06,0.018],"#596771",0.012,3);
  // Front-loading porthole with concentric glass and rubber gasket.
  torus(p,"washer_door_outer_ring",[0,1.05,0.60],[0.58,0.58,0.11],"#7b8790",[90,0,0],{segments:48,rings:16,material:{metallic:0.72,roughness:0.24}});
  torus(p,"washer_door_gasket",[0,1.05,0.68],[0.47,0.47,0.055],"#202932",[90,0,0],{segments:48,rings:16});
  cyl(p,"washer_door_glass",[0,1.05,0.66],[0.42,0.018,0.42],"#5d98b6",[90,0,0],{segments:48,material:{metallic:0.05,roughness:0.12,opacity:0.62}});
  cyl(p,"washer_inner_drum",[0,1.05,0.675],[0.30,0.012,0.30],"#aab7c0",[90,0,0],{segments:40,material:{metallic:0.76,roughness:0.28}});
  roundedBox(p,"detergent_drawer",[ -0.47,1.68,0.615],[0.46,0.13,0.045],"#adb9c2",0.025,3);
  roundedBox(p,"washer_door_handle",[0.46,1.18,0.69],[0.12,0.08,0.04],"#4a5660",0.02,3);
  roundedBox(p,"washer_lower_service_hatch",[0.52,0.30,0.60],[0.26,0.21,0.04],"#b1bdc5",0.025,3);
  for(const x of [-0.55,0.55])
    roundedBox(p,"washer_adjustable_foot_"+x,[x,0.035,0.35],[0.22,0.07,0.20],"#414a51",0.02,3);
  if(high) for(let i=0;i<8;i++)
    roundedBox(p,"washer_rear_vent_"+i,[-0.50+i*0.143,1.55,-0.58],[0.05,0.22,0.015],"#7b8790",0.01,2);
}

function tree(p) {
  cyl(p,"trunk",[0,.9,0],[.22,1.8,.22],C.brown);
  for(const [y,r] of [[1.8,1],[2.5,.8],[3.05,.55]]) sphere(p,"leaf_cluster",[0,y,0],[r,r,r],C.green);
}
function flower(p) {
  cyl(p,"stem",[0,.9,0],[.07,1.8,.07],C.green);
  sphere(p,"flower_center",[0,1.95,0],[.2,.2,.2],C.yellow);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;sphere(p,"petal_"+i,[Math.cos(a)*.38,1.95+Math.sin(a)*.38,0],[.27,.27,.16],C.pink);}
  box(p,"leaf_left",[-.24,.9,0],[.5,.12,.22],C.green,[0,0,-25]);
}
function robot(p) {
  box(p,"torso",[0,1.45,0],[1.1,1.2,.55],C.silver);
  box(p,"head",[0,2.45,0],[.9,.72,.7],C.gray);
  for(const x of [-.22,.22]) sphere(p,"eye",[x,2.5,.37],[.11,.11,.06],C.lightBlue);
  box(p,"mouth",[0,2.27,.37],[.32,.06,.04],C.black);
  for(const x of [-.75,.75]) {box(p,"arm",[x,1.45,0],[.25,.95,.25],C.blue);sphere(p,"hand",[x,.92,0],[.2,.2,.2],C.gray);}
  for(const x of [-.3,.3]) box(p,"leg",[x,.45,0],[.25,.85,.28],C.dark);
  for(const x of [-.5,.5]) sphere(p,"ear_sensor",[x,2.45,0],[.16,.16,.16],C.red);
}
function monster(p) {
  sphere(p,"monster_body",[0,1.25,0],[.95,1.2,.65],C.green);
  sphere(p,"monster_head",[0,2.45,0],[.85,.78,.7],C.green);
  for(const x of [-.32,.32]) {sphere(p,"eye_socket",[x,2.55,.58],[.22,.25,.12],C.white);sphere(p,"pupil",[x,2.54,.69],[.09,.12,.05],C.black);}
  box(p,"mouth",[0,2.15,.64],[.65,.16,.08],C.black);
  for(let i=0;i<5;i++) cone(p,"tooth_"+i,[-.25+i*.125,2.16,.7],[.07,.14,.07],C.white);
  for(const x of [-.5,.5]) {sphere(p,"arm",[x*1.5,1.45,0],[.28,.65,.3],C.green);sphere(p,"claw",[x*1.8,.95,.1],[.22,.22,.22],C.yellow);}
  for(const x of [-.45,.45]) {sphere(p,"leg",[x,.35,0],[.3,.5,.3],C.green);box(p,"foot",[x,.08,.15],[.55,.16,.4],C.dark);}
  for(let i=0;i<5;i++) cone(p,"back_spike_"+i,[-.6+i*.3,2.0,-.55],[.16,.42,.16],C.yellow,[0,0,-15]);
  cone(p,"left_horn",[-.48,3.12,0],[.18,.55,.18],C.yellow,[0,0,-18]);
  cone(p,"right_horn",[.48,3.12,0],[.18,.55,.18],C.yellow,[0,0,18]);
}
function smartphone(p) {
  roundedBox(p,"rounded_unibody_frame",[0,0.1,0],[0.88,0.13,1.72],C.dark,0.12,5,{material:{metallic:0.68,roughness:0.24}});
  roundedBox(p,"edge_to_edge_front_glass",[0,0.171,0],[0.824,0.022,1.66],"#080d14",0.105,5,{material:{metallic:0.04,roughness:0.08}});
  roundedBox(p,"active_display_surface",[0,0.184,0],[0.79,0.009,1.61],"#183c62",0.095,5,{material:{metallic:0.02,roughness:0.16}});
  roundedBox(p,"status_island",[0,0.19,-0.68],[0.31,0.008,0.105],"#05080d",0.05,4);
  sphere(p,"front_camera_lens",[0.14,0.198,-0.68],[0.025,0.012,0.025],"#284d70");
  sphere(p,"front_sensor",[0.075,0.197,-0.68],[0.012,0.01,0.012],"#536777");
  roundedBox(p,"screen_wallpaper_panel",[-0.12,0.19,-0.02],[0.48,0.004,0.55],C.blue,0.09,4);
  roundedBox(p,"screen_widget",[0.23,0.19,0.36],[0.27,0.004,0.4],"#2e5879",0.055,4);
  roundedBox(p,"screen_dock",[0,0.19,0.68],[0.53,0.004,0.085],"#6f879f",0.035,4);
  roundedBox(p,"rear_camera_island",[0.22,-0.0,-0.65],[0.36,0.035,0.42],"#202733",0.075,5);
  for (const [i,x] of [-0.1,0.1].entries()) {
    cyl(p,"rear_camera_ring_"+i,[0.22+x,-0.022,-0.75],[0.073,0.025,0.073],"#7f8995",[0,0,0],{segments:24,material:{metallic:0.82,roughness:0.2}});
    sphere(p,"rear_camera_glass_"+i,[0.22+x,-0.039,-0.75],[0.047,0.012,0.047],"#101c2c");
  }
  sphere(p,"camera_flash",[0.22,-0.02,-0.55],[0.035,0.012,0.035],C.yellow);
  roundedBox(p,"rear_brand_mark",[0,-0.0,0.25],[0.22,0.006,0.06],C.silver,0.025,3);
  for(const z of [-0.35,0.05,0.42]) {
    roundedBox(p,"left_control_"+z,[-0.45,0.1,z],[0.035,0.07,0.15],C.gray,0.012,3);
  }
  roundedBox(p,"right_power_key",[0.45,0.1,0.22],[0.035,0.07,0.24],C.gray,0.012,3);
  roundedBox(p,"bottom_speaker_grille",[0,0.105,0.82],[0.26,0.012,0.028],C.gray,0.01,3);
  roundedBox(p,"charging_port",[0,-0.0,0.88],[0.16,0.018,0.035],C.black,0.012,3);
}
function monitor(p) {
  roundedBox(p,"monitor_rear_chassis",[0,1.5,0],[2.58,1.62,0.17],C.dark,0.075,5,{material:{metallic:0.42,roughness:0.36}});
  roundedBox(p,"front_bezel",[0,1.5,0.092],[2.48,1.52,0.025],C.black,0.045,5);
  roundedBox(p,"wide_gamut_display_glass",[0,1.5,0.108],[2.38,1.42,0.012],C.blue,0.035,5,{material:{metallic:0.03,roughness:0.1}});
  roundedBox(p,"screen_top_camera_bar",[0,2.205,0.117],[0.34,0.026,0.008],C.black,0.012,3);
  sphere(p,"monitor_webcam",[0,2.205,0.125],[0.018,0.012,0.018],"#6287a1");
  roundedBox(p,"screen_ui_sidebar",[-0.83,1.52,0.118],[0.28,1.12,0.006],"#1d3451",0.025,4);
  roundedBox(p,"screen_ui_focus_panel",[0.06,1.62,0.118],[1.35,0.76,0.006],"#3c6d95",0.04,4);
  roundedBox(p,"screen_ui_footer",[0.06,1.03,0.118],[1.35,0.14,0.006],"#273e57",0.025,4);
  roundedBox(p,"monitor_status_led",[1.14,0.78,0.126],[0.035,0.025,0.006],C.lightBlue,0.008,3);
  roundedBox(p,"monitor_control_button",[1.18,0.68,0.11],[0.055,0.035,0.035],C.gray,0.01,3);
  roundedBox(p,"monitor_stand_neck",[0,0.54,-0.015],[0.23,0.86,0.18],C.gray,0.04,4,{material:{metallic:0.68,roughness:0.3}});
  roundedBox(p,"monitor_stand_base",[0,0.095,0.12],[1.25,0.14,0.68],C.dark,0.06,5,{material:{metallic:0.55,roughness:0.32}});
  roundedBox(p,"rear_vent_strip",[0,1.97,-0.091],[1.6,0.055,0.012],"#111820",0.018,3);
  for(let i=0;i<9;i++)roundedBox(p,"rear_vent_slot_"+i,[-0.68+i*0.17,1.97,-0.101],[0.075,0.012,0.006],C.gray,0.004,2);
  for(const x of [-0.95,0.95])roundedBox(p,"vesa_mount_"+x,[x,1.5,-0.1],[0.16,0.16,0.02],C.gray,0.025,3);
  roundedBox(p,"monitor_io_panel",[0,0.38,-0.095],[0.52,0.13,0.025],C.black,0.025,3);
}
function keyboard(p,d) {
  box(p,"keyboard_base",[0,.08,0],[2.6,.16,1],C.dark);
  const rows=d==="low"?3:d==="high"?5:4, cols=d==="low"?8:10;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)
    box(p,"key_"+r+"_"+c,[-1.08+c*2.16/(cols-1),.18,-.35+r*.17],[.14,.07,.12],C.gray);
  box(p,"spacebar",[0,.18,.42],[.85,.07,.12],C.silver);
}
function mouse(p) {
  sphere(p,"mouse_shell",[0,.3,0],[.48,.28,.7],C.silver);
  box(p,"mouse_seam",[0,.53,.0],[.018,.015,.58],C.dark);
  box(p,"scroll_wheel",[0,.55,.05],[.1,.04,.16],C.black);
}
function headphones(p) {
  torus(p,"headband",[0,1.5,0],[.8,.8,.13],C.dark,[90,0,0],{segments:28,rings:12});
  for(const x of [-.8,.8]) {box(p,"ear_cup",[x,.85,0],[.35,.65,.3],C.black);cyl(p,"ear_pad",[x,.85,.18],[.27,.28,.1],C.gray);}
}
function lamp(p) {
  cyl(p,"lamp_base",[0,.12,0],[.55,.12,.55],C.dark);
  cyl(p,"lamp_stem",[0,.85,0],[.07,.8,.07],C.gray,[0,0,-12]);
  sphere(p,"lamp_joint",[.15,1.55,0],[.13,.13,.13],C.gray);
  cone(p,"lamp_shade",[.35,1.85,0],[.48,.45,.48],C.yellow,[0,0,0]);
  sphere(p,"bulb",[.35,1.55,0],[.16,.16,.16],C.white);
}
function sofa(p) {
  box(p,"sofa_base",[0,.45,0],[2.5,.55,1.1],C.purple);
  box(p,"sofa_back",[0,1.1,-.45],[2.5,1.1,.22],C.purple);
  for(const x of [-1.15,1.15])box(p,"sofa_arm",[x,.85,0],[.25,.85,1.1],C.purple);
  for(const x of [-.65,0,.65])box(p,"seat_cushion",[x,.78,.05],[.7,.18,.8],C.pink);
}
function bed(p) {
  box(p,"bed_frame",[0,.45,0],[2.6,.45,1.8],C.wood);
  box(p,"mattress",[0,.78,0],[2.5,.28,1.7],C.white);
  box(p,"headboard",[0,1.15,-.92],[2.65,1.0,.16],C.brown);
  for(const x of [-.7,.7])box(p,"pillow",[x,.98,-.55],[.7,.18,.48],C.lightBlue);
}
function bookshelf(p) {
  for(const x of [-1,1])box(p,"side_panel",[x,1.2,0],[.14,2.4,.55],C.wood);
  for(const y of [.1,.85,1.6,2.35])box(p,"shelf",[0,y,0],[2.1,.12,.65],C.brown);
  const colors=[C.red,C.blue,C.green,C.yellow,C.purple];
  for(let row=0;row<3;row++)for(let i=0;i<5;i++)box(p,"book_"+row+"_"+i,[-.78+i*.38,.48+row*.75,.02],[.28,.55,.4],colors[(i+row)%colors.length]);
}
function rocket(p) {
  cyl(p,"rocket_body",[0,1.2,0],[.45,1.25,.45],C.white);
  cone(p,"nose_cone",[0,2.65,0],[.45,.65,.45],C.red);
  for(const x of [-.48,.48])box(p,"fin",[x,.45,0],[.35,.85,.14],C.blue,[0,0,x<0?-20:20]);
  cyl(p,"engine",[0,-.12,0],[.27,.28,.27],C.gray);
  cone(p,"flame",[0,-.55,0],[.24,.55,.24],C.orange);
}
function airplane(p) {
  box(p,"fuselage",[0,.5,0],[3.4,.38,.42],C.white);
  box(p,"main_wing",[0,.48,0],[1.2,.12,3.4],C.gray);
  box(p,"tail_wing",[-1.35,.65,0],[.55,.1,1.25],C.gray);
  box(p,"tail_fin",[-1.4,.95,0],[.55,.65,.12],C.red);
  sphere(p,"cockpit",[1.05,.72,0],[.38,.22,.25],C.glass);
  for(const z of [-.7,.7]) cyl(p,"engine",[.1,.25,z],[.22,.4,.22],C.dark,[90,0,0]);
}
function bicycle(p) {
  for(const x of [-.9,.9])torus(p,"wheel",[x,.55,0],[.5,.5,.08],C.black,[90,0,0],{segments:24,rings:10});
  box(p,"frame_top",[0,1.05,0],[1.6,.07,.07],C.red,[0,0,0]);
  box(p,"frame_down",[-.1,.78,0],[1.1,.07,.07],C.red,[0,0,-35]);
  box(p,"seat_post",[-.35,1.0,0],[.07,.5,.07],C.gray);
  box(p,"seat",[-.35,1.25,0],[.45,.1,.18],C.black);
  box(p,"handle_post",[.7,1.0,0],[.07,.5,.07],C.gray);
  box(p,"handle",[.7,1.25,0],[.5,.07,.07],C.black);
}
const generators = {
  laptop, car:(p,d)=>car(p,d,false), sports_car:(p,d)=>car(p,d,true),
  chair, table, mug, bottle, house, air_cooler:airCooler, water_cooler:waterCooler,
  refrigerator, washing_machine:washingMachine, tree, flower, robot, monster, smartphone,
  monitor, keyboard, mouse, headphones, desk_lamp:lamp, sofa, bed, bookshelf,
  rocket, airplane, bicycle
};
export const MODEL_TYPES = Object.keys(generators);

/**
 * Human- and agent-readable catalogue. This is exposed through MCP so an agent
 * can select a suitable complete-object recipe before allocating geometry.
 */
const MODEL_DETAILS = {
  laptop: ["electronics","Unibody notebook computer with keyboard, display, hinges, touchpad, ports, speakers and vents."],
  smartphone: ["electronics","Slim phone with rounded frame, front glass, rear camera island, controls and screen layers."],
  monitor: ["electronics","Desktop display with bezel, screen, camera, stand, vents and rear I/O."],
  air_cooler: ["home_appliance","Evaporative air cooler with intake pad, fan rotor, protective grille, directional louvers, water reservoir, controls and casters."],
  water_cooler: ["home_appliance","Bottle-fed water dispenser with hot/cold taps, dispensing niche, drip tray and storage cabinet."],
  refrigerator: ["home_appliance","Two-compartment refrigerator with doors, handles, dispenser, shelves, door bins, controls and compressor vents."],
  washing_machine: ["home_appliance","Front-load washing machine with control deck, porthole, glass, gasket, inner drum, detergent drawer and service hatch."],
  house: ["architecture","Small gabled house with separated facade walls, foundation, entrance, windows, glazing, shutters, roof panels, tiles, chimney and porch."],
  car: ["transport","Multi-part road car body with cabin glazing, wheels, lights, mirrors and bumpers."],
  sports_car: ["transport","Low-profile sports car body with wheels, glazing, lighting and rear aero details."],
  chair: ["furniture","Chair with seat, backrest, supports and legs."],
  table: ["furniture","Table with top, structural legs and drawer detail."],
  sofa: ["furniture","Sofa with base, back, arms and individual cushions."],
  bed: ["furniture","Bed frame, mattress, headboard and pillows."],
  bookshelf: ["furniture","Bookcase with side panels, shelves and individual books."],
  desk_lamp: ["home","Adjustable lamp with base, stem, joint, shade and bulb."],
  keyboard: ["electronics","Desktop keyboard with base, rows of individual keys and spacebar."],
  mouse: ["electronics","Computer mouse with shell, seam and scroll wheel."],
  headphones: ["electronics","Headphones with headband, ear cups and pads."],
  robot: ["character","Robot with torso, head, sensors, arms, hands and legs."],
  monster: ["character","Stylised creature with body, head, facial features, horns, limbs and spikes."],
  tree: ["nature","Tree trunk and layered foliage."],
  flower: ["nature","Stem, leaves, petals and central flower detail."],
  mug: ["household","Mug body, drink surface and handle."],
  bottle: ["household","Bottle body, neck and cap."],
  rocket: ["transport","Rocket body, nose cone, fins, engine and flame."],
  airplane: ["transport","Aircraft fuselage, wings, tail and engines."],
  bicycle: ["transport","Bicycle wheels, frame, seat and handlebars."]
};
export const MODEL_CATALOG = MODEL_TYPES.map(type => ({
  type,
  category: MODEL_DETAILS[type]?.[0] || "general",
  description: MODEL_DETAILS[type]?.[1] || type.replace(/_/g," ")+" procedural model.",
  recommendedDetail: "high"
}));

const PRESET_ALIASES = [
  ["air cooler","air_cooler"],["desert cooler","air_cooler"],["evaporative cooler","air_cooler"],["portable cooler","air_cooler"],["aircooler","air_cooler"],["cooler","air_cooler"],
  ["water cooler","water_cooler"],["water dispenser","water_cooler"],["bottle cooler","water_cooler"],
  ["washing machine","washing_machine"],["front load washer","washing_machine"],["washer","washing_machine"],
  ["refrigerator","refrigerator"],["fridge","refrigerator"],["double door fridge","refrigerator"],
  ["smartphone","smartphone"],["mobile phone","smartphone"],["cell phone","smartphone"],["phone","smartphone"],
  ["laptop","laptop"],["notebook computer","laptop"],["notebook","laptop"],
  ["computer monitor","monitor"],["desktop monitor","monitor"],["monitor","monitor"],
  ["sports car","sports_car"],["race car","sports_car"],["car","car"],["vehicle","car"],
  ["house","house"],["home","house"],["cottage","house"],
  ["office chair","chair"],["chair","chair"],["desk","table"],["table","table"],
  ["couch","sofa"],["sofa","sofa"],["bed","bed"],["bookshelf","bookshelf"],["bookcase","bookshelf"],
  ["headphones","headphones"],["headset","headphones"],["keyboard","keyboard"],["computer mouse","mouse"],
  ["desk lamp","desk_lamp"],["lamp","desk_lamp"],["mug","mug"],["bottle","bottle"],
  ["robot","robot"],["monster","monster"],["tree","tree"],["flower","flower"],
  ["rocket","rocket"],["airplane","airplane"],["bicycle","bicycle"]
].sort((a,b)=>b[0].length-a[0].length);

/** Route common natural-language object names to a complete preset recipe. */
export function resolvePresetType(prompt="", preferredType) {
  const normalize = value => String(value||"").toLowerCase().trim().replace(/[\s-]+/g,"_");
  const preferred = normalize(preferredType);
  if (MODEL_TYPES.includes(preferred)) return preferred;
  const text = " " + String(prompt||"").toLowerCase().replace(/[_-]+/g," ").replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim() + " ";
  for (const [alias,type] of PRESET_ALIASES) {
    if (text.includes(" "+alias+" ")) return type;
  }
  return null;
}

export function createPresetParts(type, detail="medium", options={}) {
  const key=String(type||"").toLowerCase().replace(/[\s-]+/g,"_");
  const fn=generators[key];
  if(!fn) throw new Error("Unknown model type '"+type+"'. Use list_model_types to see supported models.");
  const parts=[];
  fn(parts,detail,options);

  // Every preset component must have a stable unique name so targeted AI
  // refinement never accidentally edits only the first of several same-named parts.
  const usedNames=new Set();
  for(const item of parts){
    const base=String(item.name||item.primitive||"part").replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,48)||"part";
    let name=base,counter=2;
    while(usedNames.has(name)){
      const suffix="_"+counter++;
      name=base.slice(0,48-suffix.length)+suffix;
    }
    item.name=name;
    usedNames.add(name);
  }

  if(parts.length>180) throw new Error("Preset generated too many components; reduce detail level.");
  return parts;
}
