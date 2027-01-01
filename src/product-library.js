const clamp=(n,lo,hi)=>Math.max(0,Math.min(1,n));

function roundedBoxMesh(width,height,depth,radius,steps=4) {
  const half=[width/2,height/2,depth/2];
  const r=Math.min(radius,half[0]*0.45,half[1]*0.45,half[2]*0.45);
  const vertices=[],faces=[],lookup=new Map();
  const getVertex=(p)=>{
    const key=p.map(v=>v.toFixed(6)).join(",");
    if(lookup.has(key))return lookup.get(key);
    vertices.push(p);const id=vertices.length;lookup.set(key,id);return id;
  };
  const sides=[
    {axis:0,sign:1,u:1,v:2},{axis:0,sign:-1,u:2,v:1},
    {axis:1,sign:1,u:2,v:0},{axis:1,sign:-1,u:0,v:2},
    {axis:2,sign:1,u:0,v:1},{axis:2,sign:-1,u:1,v:0}
  ];
  for(const side of sides){
    const grid=[];
    for(let j=0;j<=steps;j++){
      const row=[];
      for(let i=0;i<=steps;i++){
        const p=[0,0,0];
        p[side.axis]=side.sign*half[side.axis];
        p[side.u]=-half[side.u]+2*half[side.u]*i/steps;
        p[side.v]=-half[side.v]+2*half[side.v]*j/steps;
        const inner=p.map((value,k)=>Math.max(-half[k]+r,Math.min(half[k]-r,value)));
        const delta=p.map((value,k)=>value-inner[k]);
        const length=Math.hypot(...delta)||1;
        const rounded=inner.map((value,k)=>value+delta[k]*r/length);
        row.push(getVertex(rounded));
      }
      grid.push(row);
    }
    for(let j=0;j<steps;j++)for(let i=0;i<steps;i++){
      faces.push([grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]]);
    }
  }
  return {vertices,faces};
}

function mergeRoundedBoxes(items,steps=2){
  const vertices=[],faces=[];
  for(const item of items){
    const mesh=roundedBoxMesh(item.size[0],item.size[1],item.size[2],item.radius??0.015,steps);
    const offset=vertices.length,center=item.center||[0,0,0];
    for(const vertex of mesh.vertices)vertices.push(vertex.map((v,i)=>v+center[i]));
    for(const face of mesh.faces)faces.push(face.map(index=>index+offset));
  }
  return {vertices,faces};
}

function part(name,position,scale,color,mesh,material={metallic:0.25,roughness:0.32}){
  return {name,primitive:"cube",position,rotation:[0,0,0],scale,color,material,mesh};
}
function roundedPart(name,position,size,color,radius,detail=4,material){
  return part(name,position,[1,1,1],color,roundedBoxMesh(...size,radius,detail),material);
}
function arrayPart(name,position,boxes,color,detail=2,material){
  return part(name,position,[1,1,1],color,mergeRoundedBoxes(boxes,detail),material);
}

export function createPremiumLaptopParts(detail="high"){
  const high=detail==="high",medium=detail==="medium";
  const parts=[];
  const aluminum="#aeb9c7",edge="#738194",dark="#111827",key="#354255";
  const glass="#172c43",accent="#3989d8",black="#080d14";
  const metal={metallic:0.72,roughness:0.24},screen={metallic:0.12,roughness:0.08};
  // Precision-rounded lower shell and the upper palm-rest surface.
  parts.push(roundedPart("unibody_lower_chassis",[0,-0.015,0],[2.76,0.18,1.94],aluminum,0.085,10,metal));
  parts.push(roundedPart("palm_rest_top",[0,0.086,0.015],[2.69,0.035,1.88],aluminum,0.07,8,metal));
  parts.push(roundedPart("keyboard_well",[0,0.108,-0.33],[2.26,0.018,0.88],dark,0.045,6,{metallic:0.28,roughness:0.4}));
  parts.push(roundedPart("trackpad_bezel",[0,0.112,0.62],[0.91,0.025,0.53],edge,0.065,8));
  parts.push(roundedPart("precision_glass_trackpad",[0,0.129,0.62],[0.85,0.014,0.47],"#c2ccd7",0.055,8,{metallic:0.18,roughness:0.2}));
  parts.push(roundedPart("trackpad_active_surface",[0,0.138,0.62],[0.79,0.006,0.41],"#a8b5c4",0.045,8,{metallic:0.12,roughness:0.28}));
  // One fused mesh holds individually modeled, raised keycaps for fast generation.
  const rowCounts=high?[14,14,13,12,10]:medium?[13,13,12,11,9]:[12,12,11,10,8],keyBoxes=[];
  rowCounts.forEach((count,row)=>{
    const spacing=2.0/(count-1),width=Math.min(0.137,spacing*0.86);
    for(let col=0;col<count;col++){
      const x=-1+col*spacing;
      const z=-0.66+row*0.165;
      keyBoxes.push({center:[x,0,z],size:[width,0.045,0.105],radius:0.018});
    }
  });
  // Replace a few ordinary caps with wider modifier and space keys.
  keyBoxes.push({center:[0,0,0.115],size:[0.64,0.045,0.105],radius:0.018});
  parts.push(arrayPart("individual_sculpted_keycap_array",[0,0.166,0],keyBoxes,"#46566a",2,{metallic:0.18,roughness:0.3}));
  // Function-row legends are small geometry accents, not a texture baked onto the keys.
  const legends=[];
  const legendCount=high?14:medium?12:10;
  for(let i=0;i<legendCount;i++){
    const x=-0.98+i*(1.96/(legendCount-1));
    legends.push({center:[x,0,0],size:[0.045,0.004,0.012],radius:0.003});
  }
  parts.push(arrayPart("function_key_legend_accents",[0,0.191,-0.66],legends,"#9cabbc",1,{metallic:0.05,roughness:0.45}));
  // Separate power / fingerprint control and front status light.
  parts.push(roundedPart("power_fingerprint_button",[1.09,0.139,-0.61],[0.14,0.025,0.12],dark,0.035,5));
  parts.push(roundedPart("front_status_led",[0,0.103,0.975],[0.09,0.012,0.018],accent,0.008,3,{emissive:"#1c70db",roughness:0.18}));
  // Stereo speaker grilles use a single efficient mesh containing many real openings/slots.
  const speakerSlots=[];
  const slotCount=high?23:medium?19:15;
  for(const side of [-1,1])for(let i=0;i<slotCount;i++){
    speakerSlots.push({center:[side*1.18,0,(i-(slotCount-1)/2)*0.025],size:[0.009,0.006,0.014],radius:0.003});
  }
  parts.push(arrayPart("left_right_precision_speaker_grilles",[0,0.132,0.0],speakerSlots,"#253243",1,{metallic:0.25,roughness:0.42}));
  // Screen lid is a separate rounded assembly with narrow bezel and real display depth.
  const lidRotation=[0,0,-2];
  const lid=(name,position,size,color,radius,meshDetail=7,mat)=> {
    parts.push(roundedPart(name,position,size,color,radius,meshDetail,mat));
    parts[parts.length-1].rotation=lidRotation;
  };
  lid("display_lid_rounded_unibody",[0,1.105,-0.835],[2.72,1.9,0.145],aluminum,0.095,10,metal);
  lid("inner_display_black_bezel",[0,1.105,-0.748],[2.48,1.65,0.018],black,0.052,8,{metallic:0.16,roughness:0.16});
  lid("high_resolution_display_glass",[0,1.115,-0.734],[2.31,1.48,0.012],glass,0.035,8,screen);
  lid("active_display_panel",[0,1.115,-0.726],[2.22,1.39,0.006],"#203d5d",0.026,7,{metallic:0.08,roughness:0.12,emissive:"#07101b"});
  // Camera island: webcam, privacy indicator and paired microphones.
  parts.push(roundedPart("camera_island",[0,1.995,-0.722],[0.26,0.055,0.018],black,0.026,5));
  parts.push(roundedPart("1080p_webcam_lens",[0,1.994,-0.71],[0.036,0.036,0.012],"#152a40",0.017,6,{metallic:0.55,roughness:0.08}));
  parts.push(roundedPart("camera_privacy_indicator",[0.075,1.994,-0.71],[0.012,0.012,0.008],accent,0.005,3,{emissive:"#2464aa"}));
  for(const x of [-0.12,0.12])parts.push(roundedPart("dual_microphone_aperture_"+(x<0?"left":"right"),[x,1.994,-0.71],[0.009,0.009,0.008],black,0.004,3));
  // Hinges and hinge caps.
  for(const x of [-0.78,0.78]){
    parts.push(roundedPart("display_hinge_barrel_"+(x<0?"left":"right"),[x,0.16,-0.78],[0.48,0.12,0.13],edge,0.055,7,metal));
    parts.push(roundedPart("hinge_end_cap_"+(x<0?"left":"right"),[x+(x<0?-0.22:0.22),0.16,-0.78],[0.055,0.12,0.13],aluminum,0.025,5,metal));
  }
  // Side I/O: USB-C, USB-A, HDMI, card reader and audio port details.
  const ports=[
    ["left_usb_c_front",[-1.382,0.005,-0.52],[0.012,0.052,0.12]],
    ["left_usb_c_rear",[-1.382,0.005,-0.25],[0.012,0.052,0.12]],
    ["left_audio_jack",[-1.382,0.005,0.28],[0.012,0.06,0.09]],
    ["right_usb_a",[1.382,0.005,-0.43],[0.012,0.075,0.17]],
    ["right_hdmi",[1.382,0.005,-0.08],[0.012,0.07,0.15]],
    ["right_card_reader",[1.382,0.005,0.27],[0.012,0.038,0.12]]
  ];
  for(const [name,pos,size] of ports)parts.push(roundedPart(name,pos,size,black,0.018,4,{metallic:0.38,roughness:0.32}));
  // Bottom ventilation slot bank and service hatch.
  const vents=[];
  for(let row=0;row<3;row++)for(let col=0;col<(high?19:medium?16:13);col++){
    vents.push({center:[-0.82+col*0.091,0,-0.2+row*0.12],size:[0.052,0.006,0.026],radius:0.009});
  }
  parts.push(arrayPart("underside_thermal_vent_array",[0,-0.108,0],vents,"#34404f",2));
  parts.push(roundedPart("underside_service_panel",[0,-0.108,0.49],[1.2,0.018,0.58],edge,0.05,7));
  parts.push(roundedPart("underside_battery_label",[0,-0.119,0.49],[0.62,0.006,0.18],"#d4dbe3",0.02,4));
  // Rubber feet and visible precision fasteners.
  for(const [i,x] of [-1,1].entries())for(const [j,z] of [-1,1].entries()){
    parts.push(roundedPart("rubber_foot_"+i+"_"+j,[x*1.05,-0.116,z*0.7],[0.36,0.045,0.18],dark,0.045,5,{metallic:0.02,roughness:0.86}));
  }
  for(const [i,x] of [-1,1].entries())for(const [j,z] of [-1,1].entries()){
    parts.push(roundedPart("chassis_precision_screw_"+i+"_"+j,[x*1.21,-0.112,z*0.78],[0.035,0.008,0.035],"#7e8c9d",0.016,4,metal));
  }
  // Rear lid badge and restrained decorative antenna band.
  parts.push(roundedPart("rear_lid_brand_badge",[0,1.1,-0.912],[0.2,0.12,0.012],"#d8e0e9",0.045,7,{metallic:0.78,roughness:0.22}));
  parts.push(roundedPart("rear_antenna_band",[0,1.97,-0.91],[1.2,0.012,0.008],"#7d8997",0.004,3,metal));
  if(parts.length>60)throw new Error("Premium laptop preset exceeded the 60-part scene limit: "+parts.length);
  return parts;
}
