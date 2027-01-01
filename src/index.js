import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { createPresetParts, MODEL_TYPES } from "./model-library.js";
import { createSculptMesh, sculptMesh, meshQuality } from "./ai-mesh.js";
import { buildStlText, buildGlbBuffer } from "./mesh-exports.js";

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static("public", { maxAge: "1h", fallthrough: true }));
const generatedModels = new Map();
const MODEL_TTL_MS = 60 * 60 * 1000;
const MAX_STORED_MODELS = 40;
const MAX_FACES = 180000;

function storeModel(model) {
  const now = Date.now();
  for (const [id, item] of generatedModels) if (now - item.createdAt > MODEL_TTL_MS) generatedModels.delete(id);
  while (generatedModels.size >= MAX_STORED_MODELS) generatedModels.delete(generatedModels.keys().next().value);
  const id = randomUUID();
  generatedModels.set(id, { ...model, createdAt: now });
  return id;
}
function publicBaseUrl() {
  const base = process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || "https://threed-modelling-mcp.onrender.com";
  return base.replace(/\/+$/, "");
}
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const vec3 = (v, fallback) => Array.isArray(v) && v.length === 3 ? v.map(Number) : fallback;
function mesh() { return { vertices: [], faces: [] }; }
function addV(m, p) { m.vertices.push(p); return m.vertices.length; }
function addF(m, ...idx) { m.faces.push(idx); }
function boxMesh(size) {
  const h=size/2, m=mesh();
  [[-h,-h,-h],[h,-h,-h],[h,h,-h],[-h,h,-h],[-h,-h,h],[h,-h,h],[h,h,h],[-h,h,h]].forEach(v=>addV(m,v));
  [[1,4,3,2],[5,6,7,8],[1,2,6,5],[2,3,7,6],[3,4,8,7],[4,1,5,8]].forEach(f=>addF(m,...f));
  return m;
}
function uvSphere(radius, segments, rings) {
  const m=mesh();
  for(let y=0;y<=rings;y++){const phi=Math.PI*y/rings;for(let x=0;x<=segments;x++){const t=2*Math.PI*x/segments;addV(m,[radius*Math.sin(phi)*Math.cos(t),radius*Math.cos(phi),radius*Math.sin(phi)*Math.sin(t)]);}}
  for(let y=0;y<rings;y++)for(let x=0;x<segments;x++){const a=y*(segments+1)+x+1,b=a+segments+1;addF(m,a,b,a+1);addF(m,a+1,b,b+1);}
  return m;
}
function cylinder(radius,height,segments,topRadius=radius) {
  const m=mesh(), h=height/2;
  for(const y of [-h,h]){const r=y<0?radius:topRadius;for(let i=0;i<segments;i++){const a=2*Math.PI*i/segments;addV(m,[r*Math.cos(a),y,r*Math.sin(a)]);}}
  const bottom=addV(m,[0,-h,0]), top=addV(m,[0,h,0]);
  for(let i=0;i<segments;i++){const j=(i+1)%segments;addF(m,i+1,j+1,segments+j+1,segments+i+1);addF(m,bottom,j+1,i+1);addF(m,top,segments+i+1,segments+j+1);}
  return m;
}
function torus(major,minor,segments,rings) {
  const m=mesh();
  for(let j=0;j<=rings;j++){const v=2*Math.PI*j/rings;for(let i=0;i<=segments;i++){const u=2*Math.PI*i/segments;const r=major+minor*Math.cos(v);addV(m,[r*Math.cos(u),minor*Math.sin(v),r*Math.sin(u)]);}}
  for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){const a=j*(segments+1)+i+1,b=a+segments+1;addF(m,a,a+1,b+1,b);}
  return m;
}
function planeMesh(size) {
  const h=size/2,m=mesh();[[-h,0,-h],[h,0,-h],[h,0,h],[-h,0,h]].forEach(v=>addV(m,v));addF(m,1,4,3,2);return m;
}
function icoSphere(radius, subdivisions) {
  const t=(1+Math.sqrt(5))/2,m=mesh();
  const points=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
  const faces=[[1,12,6],[1,6,2],[1,2,8],[1,8,11],[1,11,12],[2,6,10],[6,12,5],[12,11,3],[11,8,7],[8,2,9],[4,10,5],[4,5,3],[4,3,7],[4,7,9],[4,9,10],[5,10,6],[3,5,12],[7,3,11],[9,7,8],[10,9,2]];
  for(const p of points)addV(m,p);
  let fs=faces;
  for(let level=0;level<subdivisions;level++){
    const cache=new Map(), next=[];
    const mid=(a,b)=>{const key=[Math.min(a,b),Math.max(a,b)].join(":");if(cache.has(key))return cache.get(key);const p=m.vertices[a-1].map((v,i)=>(v+m.vertices[b-1][i])/2);const len=Math.hypot(...p);const id=addV(m,p.map(v=>v/len));cache.set(key,id);return id;};
    for(const [a,b,c] of fs){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}
    fs=next;
  }
  m.vertices=m.vertices.map(p=>{const l=Math.hypot(...p);return p.map(v=>v/l*radius);});m.faces=fs;return m;
}
function transformPoint(p, part) {
  let [x,y,z]=p;
  const s=vec3(part.scale,[1,1,1]);x*=s[0];y*=s[1];z*=s[2];
  const r=vec3(part.rotation,[0,0,0]).map(v=>v*Math.PI/180);
  let c=Math.cos(r[0]),q=Math.sin(r[0]);[y,z]=[y*c-z*q,y*q+z*c];
  c=Math.cos(r[1]);q=Math.sin(r[1]);[x,z]=[x*c+z*q,-x*q+z*c];
  c=Math.cos(r[2]);q=Math.sin(r[2]);[x,y]=[x*c-y*q,x*q+y*c];
  const pos=vec3(part.position,[0,0,0]);return [x+pos[0],y+pos[1],z+pos[2]];
}

function unitVec(v){const l=Math.hypot(...v)||1;return v.map(x=>x/l);}
function crossVec(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function latheMesh(profile,segments){
  if(!Array.isArray(profile)||profile.length<2)throw new Error("Lathe profile needs at least two [radius,height] points.");
  const rings=profile.map(p=>[Math.max(0.001,Number(p[0])),Number(p[1])]),m=mesh();
  for(const [radius,y] of rings)for(let i=0;i<segments;i++){const a=2*Math.PI*i/segments;addV(m,[radius*Math.cos(a),y,radius*Math.sin(a)]);}
  for(let r=0;r<rings.length-1;r++)for(let i=0;i<segments;i++){const j=(i+1)%segments,a=r*segments+i+1,b=r*segments+j+1,c=(r+1)*segments+j+1,d=(r+1)*segments+i+1;addF(m,a,b,c,d);}
  const bottom=addV(m,[0,rings[0][1],0]),top=addV(m,[0,rings[rings.length-1][1],0]);
  for(let i=0;i<segments;i++){const j=(i+1)%segments;addF(m,bottom,j+1,i+1);const a=(rings.length-1)*segments+i+1,b=(rings.length-1)*segments+j+1;addF(m,top,a,b);}
  return m;
}
function tubeMesh(path,radius,segments){
  if(!Array.isArray(path)||path.length<2)throw new Error("Tube path needs at least two 3D points.");
  const points=path.map(p=>vec3(p,[0,0,0])),m=mesh(),frames=[];
  for(let i=0;i<points.length;i++){
    const tangent=unitVec(points[Math.min(i+1,points.length-1)].map((v,k)=>v-points[Math.max(i-1,0)][k]));
    const ref=Math.abs(tangent[1])<0.9?[0,1,0]:[1,0,0];
    const normal=unitVec(crossVec(tangent,ref)),binormal=unitVec(crossVec(tangent,normal));
    frames.push({normal,binormal});
  }
  for(let j=0;j<points.length;j++)for(let i=0;i<segments;i++){
    const a=2*Math.PI*i/segments,frame=frames[j],offset=frame.normal.map((v,k)=>(v*Math.cos(a)+frame.binormal[k]*Math.sin(a))*radius);
    addV(m,points[j].map((v,k)=>v+offset[k]));
  }
  for(let j=0;j<points.length-1;j++)for(let i=0;i<segments;i++){
    const k=(i+1)%segments,a=j*segments+i+1,b=j*segments+k+1,c=(j+1)*segments+k+1,d=(j+1)*segments+i+1;addF(m,a,b,c,d);
  }
  const start=addV(m,points[0]),end=addV(m,points[points.length-1]);
  for(let i=0;i<segments;i++){const j=(i+1)%segments;addF(m,start,j+1,i+1);const a=(points.length-1)*segments+i+1,b=(points.length-1)*segments+j+1;addF(m,end,a,b);}
  return m;
}

function makePartMesh(p) {
  const seg=clamp(Math.floor(p.segments??32),8,96), rings=clamp(Math.floor(p.rings??16),4,64);
  const size=clamp(Number(p.size??1),0.001,1000), radius=clamp(Number(p.radius??0.5),0.001,500), height=clamp(Number(p.height??1),0.001,1000);
  switch(p.primitive){
    case "cube": return boxMesh(size);
    case "sphere": return uvSphere(radius,seg,rings);
    case "ico_sphere": return icoSphere(radius,clamp(Math.floor(p.subdivisions??2),0,4));
    case "cylinder": return cylinder(radius,height,seg);
    case "cone": return cylinder(radius,height,seg,0.001);
    case "torus": return torus(clamp(Number(p.major_radius??0.7),0.01,500),clamp(Number(p.minor_radius??0.2),0.005,100),seg,rings);
    case "plane": return planeMesh(size);
    case "lathe": return latheMesh(p.profile||[[radius*0.65,0],[radius,height*0.2],[radius*0.7,height*0.8],[radius*0.45,height]],seg);
    case "tube": return tubeMesh(p.path||[[0,0,0],[0,height,0]],Number(p.tube_radius??radius*0.18),seg);
    default: throw new Error("Unsupported primitive: "+p.primitive);
  }
}
function safeName(s, fallback) { return String(s||fallback).replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,48)||fallback; }
function colorHex(c) {
  const value=String(c||"#9aa4b2");
  return /^#[0-9a-fA-F]{6}$/.test(value)?value:"#9aa4b2";
}
function hexRgb(hex) { return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255); }

function renderPreviewSvg(parts, title="3D model") {
  const faces=[];
  let faceSeen=0;
  const totalFaces=parts.reduce((sum,part)=>sum+(part.mesh||makePartMesh(part)).faces.length,0);
  const previewStride=Math.max(1,Math.ceil(totalFaces/6000));
  for (const part of parts) {
    const m=part.mesh||makePartMesh(part);
    for (const face of m.faces) {
      if ((faceSeen++ % previewStride)!==0) continue;
      const points=face.map(index=>transformPoint(m.vertices[index-1],part));
      if(points.length<3) continue;
      const projected=points.map(([x,y,z])=>({x:(x-z)*0.8660254,y:(x+z)*0.5-y*1.15,depth:x+y+z}));
      const a=points[0],b=points[1],c=points[2];
      const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2];
      const vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
      const normal=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
      const len=Math.hypot(...normal)||1;
      const light=Math.max(0.28,Math.min(1,0.55+0.45*Math.abs((normal[0]*0.35+normal[1]*0.8+normal[2]*0.45)/len)));
      const rgb=hexRgb(colorHex(part.color)).map(v=>Math.round(v*255*light));
      faces.push({projected,depth:projected.reduce((sum,p)=>sum+p.depth,0)/projected.length,fill:"rgb("+rgb.join(",")+")"});
    }
  }
  if(!faces.length) return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><text x="20" y="40">No geometry</text></svg>';
  const all=faces.flatMap(f=>f.projected);
  const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x));
  const minY=Math.min(...all.map(p=>p.y)),maxY=Math.max(...all.map(p=>p.y));
  const width=Math.max(0.001,maxX-minX),height=Math.max(0.001,maxY-minY);
  const scale=Math.min(540/width,360/height);
  const ox=320-(minX+maxX)*scale/2,oy=235-(minY+maxY)*scale/2;
  faces.sort((a,b)=>a.depth-b.depth);
  const polygons=faces.map(f=>{
    const pts=f.projected.map(p=>(ox+p.x*scale).toFixed(2)+","+(oy+p.y*scale).toFixed(2)).join(" ");
    return '<polygon points="'+pts+'" fill="'+f.fill+'" stroke="#202733" stroke-opacity=".48" stroke-width=".8" stroke-linejoin="round"/>';
  }).join("");
  const safeTitle=String(title).replace(/[<>&"]/g,"").slice(0,80);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f7f9fc"/><stop offset="1" stop-color="#dce3ed"/></linearGradient></defs><rect width="640" height="480" rx="18" fill="url(#bg)"/><ellipse cx="320" cy="405" rx="190" ry="22" fill="#7d8999" opacity=".18"/>'+polygons+'<text x="24" y="34" font-family="Arial,sans-serif" font-size="16" fill="#344054">'+safeTitle+'</text></svg>';
}

function buildScene(name, parts) {
  if(!parts.length)throw new Error("Add at least one part.");
  if(parts.length>60)throw new Error("A scene can contain at most 60 parts.");
  const idHint="scene";
  const obj=["# Created by 3d-modelling-mcp","mtllib MODEL_MATERIALS.mtl","o "+safeName(name,idHint)];
  const mtl=["# Materials generated by 3d-modelling-mcp"];
  let offset=0,faceCount=0;
  parts.forEach((part,i)=>{
    const m=part.mesh||makePartMesh(part);faceCount+=m.faces.length;
    if(faceCount>MAX_FACES)throw new Error("Model exceeds the face safety limit. Reduce segments, rings, or parts.");
    const objectName=safeName(part.name,"part_"+(i+1)),matName="mat_"+(i+1),rgb=hexRgb(colorHex(part.color));
    const material=part.material||{},metallic=clamp(Number(material.metallic??0),0,1),roughness=clamp(Number(material.roughness??0.65),0.02,1),opacity=clamp(Number(material.opacity??1),0.05,1),emissive=hexRgb(colorHex(material.emissive||"#000000"));
    obj.push("g "+objectName,"usemtl "+matName,"s 1");
    for(const v of m.vertices){const p=transformPoint(v,part);obj.push("v "+p.map(n=>n.toFixed(6)).join(" "));}
    for(const f of m.faces)obj.push("f "+f.map(n=>n+offset).join(" "));
    offset+=m.vertices.length;
    mtl.push("newmtl "+matName,"Ka 0.04 0.04 0.04","Kd "+rgb.map(n=>n.toFixed(4)).join(" "),"Ks "+[0.12+metallic*0.78,0.12+metallic*0.78,0.12+metallic*0.78].map(n=>n.toFixed(4)).join(" "),"Ns "+Math.round(8+(1-roughness)*992),"d "+opacity,"Ke "+emissive.map(n=>n.toFixed(4)).join(" "),"illum "+(metallic>0.5?3:2),"");
  });
  return {objText:obj.join("\n")+"\n",mtlText:mtl.join("\n")+"\n",stlText:buildStlText(parts,p=>p.mesh||makePartMesh(p),transformPoint),glbBuffer:buildGlbBuffer(parts,p=>p.mesh||makePartMesh(p),transformPoint),previewSvg:renderPreviewSvg(parts,name),parts:structuredClone(parts),stats:{parts:parts.length,vertices:offset,faces:faceCount}};
}
const partSchema=z.object({
  name:z.string().max(48).optional(),
  primitive:z.enum(["cube","sphere","ico_sphere","cylinder","cone","torus","plane","lathe","tube"]),
  position:z.array(z.number()).length(3).optional(),
  rotation:z.array(z.number()).length(3).optional(),
  scale:z.array(z.number().positive().max(1000)).length(3).optional(),
  color:z.string().optional(),
  material:z.object({metallic:z.number().min(0).max(1).optional(),roughness:z.number().min(0.02).max(1).optional(),opacity:z.number().min(0.05).max(1).optional(),emissive:z.string().optional()}).optional(),
  size:z.number().positive().max(1000).optional(),
  radius:z.number().positive().max(500).optional(),
  height:z.number().positive().max(1000).optional(),
  major_radius:z.number().positive().max(500).optional(),
  minor_radius:z.number().positive().max(100).optional(),
  segments:z.number().int().min(8).max(96).optional(),
  rings:z.number().int().min(4).max(64).optional(),
  subdivisions:z.number().int().min(0).max(4).optional(),
  profile:z.array(z.array(z.number()).length(2)).min(2).max(40).optional(),
  path:z.array(z.array(z.number()).length(3)).min(2).max(40).optional(),
  tube_radius:z.number().positive().max(100).optional()
});
function makeMcpServer() {
  const base=publicBaseUrl();
  const server=new McpServer({name:"MORPHIX — AI 3D Model Engine",title:"MORPHIX — AI 3D Model Engine",version:"1.2.0",description:"AI-first procedural 3D modelling engine for detailed multi-part assets, scene planning and mesh exports.",websiteUrl:base,icons:[{src:base+"/morphix.svg",mimeType:"image/svg+xml",sizes:["any"],theme:"dark"}]});
  server.tool("list_3d_tools","List the available procedural 3D modelling and export tools.",{},async()=>({content:[{type:"text",text:"Tools: build_3d_scene, create_3d_primitive, create_model, list_model_types, get_ai_modeling_guide, get_integration_status. MORPHIX exposes its name and logo through MCP server metadata when the client supports server icons. Models export as OBJ+MTL and include a geometry-derived SVG preview."}]}));
  server.tool("get_integration_status","Explain what this server can and cannot do with external 3D editors.",{},async()=>({content:[{type:"text",text:"MORPHIX (AI 3D Model Engine) creates procedural multi-part 3D meshes and exports Wavefront OBJ plus MTL materials with a geometry-derived SVG preview. It is not a Blender runtime or neural text-to-3D system. AI clients should call get_ai_modeling_guide first, then use create_model for presets or build_3d_scene for custom part plans."}]}));

  server.tool("get_ai_modeling_guide","Return the MORPHIX workflow and detailed modelling standards for AI agents before they generate an asset.",{},async()=>({
    content:[{type:"text",text:[
      "MORPHIX AI MODELLING PLAYBOOK",
      "1. Understand the brief: identify object category, intended use, style, camera view, proportions, primary materials and must-have details. Do not invent hidden details when unspecified.",
      "2. Plan before building: define overall dimensions and axes; establish a clear silhouette; split the asset into named components; plan each part position, rotation, scale, primitive, colour and resolution.",
      "3. Build in layers: primary silhouette first, secondary structures second, functional details third, accents last. Keep symmetry deliberate. Avoid floating parts, intersections, duplicates and inconsistent scale.",
      "4. Geometry choices: cubes for hard-surface blocks, cylinders for shafts and wheels, toruses for rings, spheres or ico_spheres for rounded forms, cones for tapered forms and planes for flat panels. Use higher segments/rings on prominent curves.",
      "5. Detail strategy: add purposeful seams, panel breaks, buttons, vents, handles, hinges, trim and layered surfaces where appropriate. Avoid random decoration.",
      "6. Materials: use coherent per-part colours and functional names. OBJ/MTL currently carries basic diffuse colour and simple specular values; it does not yet provide physically based metallic/roughness maps, texture maps, HDRI lighting or true reflections.",
      "7. Quality budget: stay within 60 parts and 180,000 faces. Spend detail on hero components. Check proportions, symmetry, contact points, scale, naming and silhouette before building.",
      "8. Validate and iterate: inspect the returned SVG preview and geometry counts. Revise the plan if the silhouette or proportions are wrong. SVG is a lightweight geometry preview, not a photorealistic render.",
      "9. Deliver the OBJ and matching MTL together with the SVG preview, and clearly state any approximations.",
      "Recommended sequence: get_ai_modeling_guide → list_model_types (if relevant) → create_model for a close preset or build_3d_scene for a custom design → inspect preview → revise.",
      "Current limits: primitive-based procedural meshes, 60 parts, 180,000 faces, OBJ/MTL and temporary SVG previews. No native Blender runtime, sculpting, UVs, texture painting, rigging, animation, GLB, STL or BLEND export yet."
    ].join("\n")}]
  }));
  server.tool("list_model_types","List all built-in procedural model presets grouped by practical use.",{},async()=>({
    content:[{type:"text",text:"Available model types: "+MODEL_TYPES.join(", ")+". Use create_model with a model_type and detail level. Presets create actual multi-part geometry; use build_3d_scene for custom assemblies."}]
  }));
  server.tool("create_model","Create a complete predefined multi-part 3D object in one call. Supports laptops, cars, sports cars, chairs, tables, mugs, bottles, houses, trees, flowers, robots, monsters, phones, monitors, keyboards, mice, headphones, lamps, sofas, beds, bookshelves, rockets, airplanes and bicycles. Returns OBJ, MTL and a geometry-derived SVG preview.",{
    model_type:z.string().min(2).max(40),
    detail:z.enum(["low","medium","high"]).default("medium"),
    name:z.string().max(80).optional()
  },async({model_type,detail,name})=>{
    try {
      const parts=createPresetParts(model_type,detail);
      const modelName=name||model_type;
      const result=buildScene(modelName,parts);
      const id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
      return {content:[{type:"text",text:"Created "+modelName+" ("+detail+" detail).\nComponents: "+result.stats.parts+"\nVertices: "+result.stats.vertices+"\nFaces: "+result.stats.faces+"\n\nOBJ: "+base+".obj\nMTL: "+base+".mtl\nActual geometry preview: "+base+".svg\n\nThe SVG preview is rendered from the generated mesh geometry. Download the OBJ and MTL together."}]};
    } catch(error) {
      return {isError:true,content:[{type:"text",text:"Model generation failed: "+error.message}]};
    }
  });
  server.tool("create_3d_primitive","Create one detailed primitive mesh and return downloadable OBJ and MTL files.",{
    primitive:partSchema.shape.primitive,
    name:z.string().max(48).optional(),
    size:z.number().positive().max(1000).optional(),
    radius:z.number().positive().max(500).optional(),
    height:z.number().positive().max(1000).optional(),
    segments:z.number().int().min(8).max(96).default(32),
    rings:z.number().int().min(4).max(64).default(20),
    color:z.string().optional()
  },async(args)=>{
    const result=buildScene(args.name||args.primitive,[{...args,position:[0,0,0]}]);
    const id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
    return {content:[{type:"text",text:"Created "+args.primitive+". Geometry: "+result.stats.vertices+" vertices, "+result.stats.faces+" faces.\nOBJ: "+base+".obj\nMaterials: "+base+".mtl\nPreview: "+base+".svg\nImport the OBJ and keep the MTL file beside it. The OBJ references the matching MTL filename."}]};
  });
  server.tool("build_3d_scene","Build a complete multi-part 3D model in ONE call. For a detailed object, plan its silhouette and components, then create 5–40 named parts using cubes, spheres, ico_spheres, cylinders, cones, toruses and planes. Set each part's position, rotation in degrees, scale, colour and optional material settings (metallic, roughness, opacity, emissive). Use higher segments/rings for curved hero parts and lower values for small details. The server assembles all geometry into one OBJ and matching MTL material file. This is procedural mesh construction, not a neural text-to-3D model or a Blender runtime.",{
    name:z.string().min(1).max(80).default("AI_3D_Model"),
    parts:z.array(partSchema).min(1).max(60)
  },async({name,parts})=>{
    try{
      const result=buildScene(name,parts),id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
      return {content:[{type:"text",text:"Successfully built "+name+".\nParts: "+result.stats.parts+"\nVertices: "+result.stats.vertices+"\nFaces: "+result.stats.faces+"\n\nDownload OBJ: "+base+".obj\nDownload materials: "+base+".mtl\nPreview: "+base+".svg\n\nImport the OBJ into your 3D editor and keep the MTL file in the same folder. Colours and basic specular, roughness-derived shininess, opacity and emissive hints are written to MTL; support varies by OBJ importer and this is not a full PBR pipeline. Model links expire after one hour or when the service restarts.\n\nModel construction summary: "+parts.map((p,i)=>(i+1)+". "+(p.name||p.primitive)+" ("+p.primitive+", position "+JSON.stringify(p.position||[0,0,0])+")").join("; ")}]};
    }catch(error){return {isError:true,content:[{type:"text",text:"Model generation failed: "+error.message}]}};
  });
  return server;
}
app.get("/health",(_req,res)=>res.json({ok:true,service:"morphix",name:"MORPHIX",version:"1.2.0",logo:publicBaseUrl()+"/morphix.svg",tools:["build_3d_scene","create_3d_primitive","create_model","list_model_types","get_ai_modeling_guide"]}));
app.get("/models/:file", (req,res)=>{
  const match=req.params.file.match(/^([0-9a-f-]{36})\.(obj|mtl|svg)$/i);
  if(!match)return res.status(404).send("Model not found");
  const item=generatedModels.get(match[1]);
  if(!item||Date.now()-item.createdAt>MODEL_TTL_MS){generatedModels.delete(match[1]);return res.status(404).send("Model link expired. Generate the model again.");}
  const ext=match[2].toLowerCase();
  res.setHeader("Content-Type",ext==="svg"?"image/svg+xml; charset=utf-8":"text/plain; charset=utf-8");
  if(ext!=="svg") res.setHeader("Content-Disposition",'attachment; filename="model.'+ext+'"');
  res.setHeader("Cache-Control","no-store");
  return res.send((ext==="obj"?item.objText:ext==="mtl"?item.mtlText:item.previewSvg).replace("MODEL_MATERIALS.mtl",match[1]+".mtl"));
});
app.all("/mcp",async(req,res)=>{
  const server=makeMcpServer(),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
  res.on("close",()=>{void transport.close();void server.close();});
  try{await server.connect(transport);await transport.handleRequest(req,res,req.body);}
  catch(error){console.error("MCP request failed:",error);if(!res.headersSent)res.status(500).json({error:"MCP request failed"});}
});
const port=Number(process.env.PORT||3000);
app.listen(port,"0.0.0.0",()=>console.log("MORPHIX v1.2.0 listening on "+port));
