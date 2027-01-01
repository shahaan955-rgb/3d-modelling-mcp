const C = {
  dark: "#202733", black: "#111827", silver: "#aeb8c4", white: "#e8edf2",
  blue: "#3978c8", lightBlue: "#83c5f4", red: "#c63b3b", orange: "#e58b35",
  yellow: "#e8c34a", green: "#4e9364", brown: "#80583d", wood: "#a8794f",
  glass: "#75b9d8", gray: "#747f8c", pink: "#d982a6", purple: "#8059b5"
};
const part = (parts, primitive, name, position, scale, color, extra={}) =>
  parts.push({primitive,name,position,scale,color,...extra});
const box = (p,n,pos,scale,color,extra={}) => part(p,"cube",n,pos,scale,color,Array.isArray(extra)?{rotation:extra}:extra);
const cyl = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"cylinder",n,pos,scale,color,{rotation,...extra});
const sphere = (p,n,pos,scale,color,extra={}) => part(p,"sphere",n,pos,scale,color,extra);
const torus = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"torus",n,pos,scale,color,{rotation,...extra});
const cone = (p,n,pos,scale,color,rotation=[0,0,0],extra={}) =>
  part(p,"cone",n,pos,scale,color,{rotation,...extra});

function laptop(p,d) {
  const keyRows=d==="low"?3:d==="high"?5:4, cols=d==="low"?7:9;
  box(p,"lower_chassis",[0,0,0],[2.5,.16,1.65],C.silver);
  box(p,"keyboard_deck",[0,.09,-.18],[2.12,.025,.82],C.dark);
  box(p,"trackpad",[0,.105,.73],[.72,.025,.42],C.gray);
  box(p,"screen_back",[0,1.05,-.72],[2.5,1.78,.13],C.silver);
  box(p,"display_glass",[0,1.05,-.645],[2.28,1.55,.018],C.black);
  box(p,"screen_content",[0,1.05,-.63],[2.12,1.4,.012],C.blue);
  sphere(p,"webcam",[0,1.91,-.62],[.035,.035,.02],C.black);
  for(let r=0;r<keyRows;r++) for(let c=0;c<cols;c++)
    box(p,"key_"+(r+1)+"_"+(c+1),[-.88+c*(1.76/(cols-1)),.13,-.47+r*.15],[.135,.045,.105],r===keyRows-1&&c===Math.floor(cols/2)?C.blue:C.gray);
  for(const x of [-1.05,1.05]) box(p,"speaker_grille",[x,.12,.05],[.12,.025,.55],C.gray);
  for(const x of [-.82,.82]) cyl(p,"hinge",[x,.18,-.72],[.16,.09,.09],C.dark,[90,0,0]);
  for(let i=0;i<3;i++) box(p,"side_port_"+i,[-1.255,.015,-.45+i*.22],[.015,.055,.12],C.black);
}
function car(p,d,sport=false) {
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
function house(p) {
  box(p,"house_walls",[0,1,0],[2.5,2,2],C.orange);
  cone(p,"roof",[0,2.35,0],[1.85,1.05,1.85],C.red,[0,0,0],{segments:4});
  box(p,"front_door",[0,.65,1.02],[.55,1.3,.08],C.brown);
  sphere(p,"door_knob",[.18,.65,1.1],[.06,.06,.06],C.yellow);
  for(const x of [-.78,.78]) {
    box(p,"front_window",[x,1.35,1.04],[.5,.5,.06],C.glass);
    box(p,"window_cross_v",[x,1.35,1.09],[.045,.55,.025],C.white);
    box(p,"window_cross_h",[x,1.35,1.09],[.55,.045,.025],C.white);
  }
  box(p,"chimney",[-.75,2.65,-.45],[.3,.85,.3],C.brown);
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
  box(p,"phone_body",[0,.1,0],[.85,.12,1.65],C.dark);
  box(p,"glass_screen",[0,.17,0],[.75,.025,1.48],C.black);
  box(p,"screen_ui",[0,.19,0],[.68,.012,1.3],C.blue);
  sphere(p,"camera",[0,.19,-.75],[.045,.025,.045],C.black);
  box(p,"home_bar",[0,.205,.68],[.22,.015,.025],C.white);
  for(const z of [-.3,0,.3]) box(p,"side_button",[.44,.1,z],[.04,.07,.13],C.gray);
}
function monitor(p) {
  box(p,"monitor_frame",[0,1.5,0],[2.5,1.55,.14],C.dark);
  box(p,"display",[0,1.5,.08],[2.28,1.32,.02],C.blue);
  box(p,"stand_neck",[0,.55,0],[.22,.8,.22],C.gray);
  box(p,"stand_base",[0,.12,.05],[1.1,.12,.65],C.dark);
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
  chair, table, mug, bottle, house, tree, flower, robot, monster, smartphone,
  monitor, keyboard, mouse, headphones, desk_lamp:lamp, sofa, bed, bookshelf,
  rocket, airplane, bicycle
};
export const MODEL_TYPES = Object.keys(generators);
export function createPresetParts(type, detail="medium") {
  const key=String(type||"").toLowerCase().replace(/[\s-]+/g,"_");
  const fn=generators[key];
  if(!fn) throw new Error("Unknown model type '"+type+"'. Use list_model_types to see supported models.");
  const parts=[];
  fn(parts,detail);
  if(parts.length>60) throw new Error("Preset generated too many components; reduce detail level.");
  return parts;
}
