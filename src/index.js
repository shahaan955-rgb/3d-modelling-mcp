import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { createPresetParts, MODEL_TYPES, MODEL_CATALOG, resolvePresetType } from "./model-library.js";
import { createSculptMesh, sculptMesh, meshQuality } from "./ai-mesh.js";
import { buildStlText, buildGlbBuffer } from "./mesh-exports.js";
import { renderDetailedPreview } from "./preview.js";
import { roundedBoxMesh, uvSphereMesh, extrudePolygonMesh, validateMesh } from "./geometry.js";

const app = express();
app.use(express.json({ limit: "2mb" }));
app.use(express.static("public", { maxAge: "1h", fallthrough: true }));
const generatedModels = new Map();
const MODEL_TTL_MS = 60 * 60 * 1000;
const MAX_STORED_MODELS = 2;
const MAX_FACES = 180000;
const MAX_PARTS = 180;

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
function uvSphere(radius, segments, rings) { return uvSphereMesh(radius, segments, rings); }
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
    case "extrude": return extrudePolygonMesh(p.outline, height);
    case "rounded_box": return roundedBoxMesh(
      clamp(Number(p.width ?? size), 0.001, 1000),
      clamp(Number(p.height ?? height), 0.001, 1000),
      clamp(Number(p.depth ?? size), 0.001, 1000),
      clamp(Number(p.bevel_radius ?? 0.04), 0, 500),
      clamp(Math.floor(p.bevel_segments ?? 3), 1, 8)
    );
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
  if(parts.length>MAX_PARTS)throw new Error("A scene can contain at most "+MAX_PARTS+" parts.");

  // Materialise every component mesh once. All exports, diagnostics and previews
  // reuse this immutable snapshot instead of rebuilding procedural geometry.
  const modelParts=[];
  const idHint="scene";
  const obj=["# Created by 3d-modelling-mcp","mtllib MODEL_MATERIALS.mtl","o "+safeName(name,idHint)];
  const mtl=["# Materials generated by 3d-modelling-mcp"];
  let offset=0,faceCount=0,totalTriangles=0,degenerateTriangles=0,duplicateFaces=0,nonManifoldEdges=0,boundaryEdges=0;
  parts.forEach((sourcePart,i)=>{
    const part={...sourcePart,mesh:sourcePart.mesh||makePartMesh(sourcePart)};
    const m=part.mesh;
    const quality=validateMesh(m);
    if(!quality.valid)throw new Error("Invalid mesh in part "+(part.name||i+1)+": "+quality.invalidIndices+" invalid face indices and "+quality.nonFiniteVertices+" non-finite vertices.");
    modelParts.push(part);
    totalTriangles+=quality.triangles;
    degenerateTriangles+=quality.degenerateTriangles;duplicateFaces+=quality.duplicateFaces;
    nonManifoldEdges+=quality.nonManifoldEdges;boundaryEdges+=quality.boundaryEdges;
    faceCount+=m.faces.length;
    if(faceCount>MAX_FACES)throw new Error("Model exceeds the face safety limit. Reduce segments, rings, or parts.");
    const objectName=safeName(part.name,"part_"+(i+1)),matName="mat_"+(i+1),rgb=hexRgb(colorHex(part.color));
    const material=part.material||{},metallic=clamp(Number(material.metallic??0),0,1),roughness=clamp(Number(material.roughness??0.65),0.02,1),opacity=clamp(Number(material.opacity??1),0.05,1),emissive=hexRgb(colorHex(material.emissive||"#000000"));
    obj.push("g "+objectName,"usemtl "+matName,"s 1");
    for(const v of m.vertices){const p=transformPoint(v,part);obj.push("v "+p.map(n=>n.toFixed(6)).join(" "));}
    for(const face of m.faces)obj.push("f "+face.map(n=>n+offset).join(" "));
    offset+=m.vertices.length;
    mtl.push("newmtl "+matName,"Ka 0.04 0.04 0.04","Kd "+rgb.map(n=>n.toFixed(4)).join(" "),"Ks "+[0.12+metallic*0.78,0.12+metallic*0.78,0.12+metallic*0.78].map(n=>n.toFixed(4)).join(" "),"Ns "+Math.round(8+(1-roughness)*992),"d "+opacity,"Ke "+emissive.map(n=>n.toFixed(4)).join(" "),"illum "+(metallic>0.5?3:2),"");
  });
  const meshQuality={
    degenerateTriangles,duplicateFaces,nonManifoldEdges,boundaryEdges,
    valid:true
  };
  return {
    objText:obj.join("\n")+"\n",
    mtlText:mtl.join("\n")+"\n",
    stlText:buildStlText(modelParts,p=>p.mesh,transformPoint),
    glbBuffer:buildGlbBuffer(modelParts,p=>p.mesh,transformPoint),
    previewSvg:renderDetailedPreview(modelParts,name,p=>p.mesh,transformPoint),
    name,parts:structuredClone(modelParts),
    stats:{
      parts:modelParts.length,vertices:offset,faces:faceCount,
      triangles:totalTriangles,
      quality:meshQuality
    }
  };
}
const partSchema=z.object({
  name:z.string().max(48).optional(),
  group:z.string().max(64).optional(),
  primitive:z.enum(["cube","rounded_box","extrude","sphere","ico_sphere","cylinder","cone","torus","plane","lathe","tube"]),
  position:z.array(z.number()).length(3).optional(),
  rotation:z.array(z.number()).length(3).optional(),
  scale:z.array(z.number().positive().max(1000)).length(3).optional(),
  color:z.string().optional(),
  material:z.object({metallic:z.number().min(0).max(1).optional(),roughness:z.number().min(0.02).max(1).optional(),opacity:z.number().min(0.05).max(1).optional(),emissive:z.string().optional()}).optional(),
  size:z.number().positive().max(1000).optional(),
  radius:z.number().positive().max(500).optional(),
  height:z.number().positive().max(1000).optional(),
  width:z.number().positive().max(1000).optional(),
  depth:z.number().positive().max(1000).optional(),
  bevel_radius:z.number().min(0).max(500).optional(),
  bevel_segments:z.number().int().min(1).max(8).optional(),
  major_radius:z.number().positive().max(500).optional(),
  minor_radius:z.number().positive().max(100).optional(),
  segments:z.number().int().min(8).max(96).optional(),
  rings:z.number().int().min(4).max(64).optional(),
  subdivisions:z.number().int().min(0).max(4).optional(),
  profile:z.array(z.array(z.number()).length(2)).min(2).max(40).optional(),
  outline:z.array(z.array(z.number()).length(2)).min(3).max(128).optional(),
  path:z.array(z.array(z.number()).length(3)).min(2).max(40).optional(),
  tube_radius:z.number().positive().max(100).optional()
});
function modelContent(text,result,id) {
  const base=publicBaseUrl()+"/models/"+id;
  const quality=result.stats.quality||{};
  return [
    {type:"text",text:text+"\n\nMesh diagnostics: "+(result.stats.triangles||0)+" triangles; "+(quality.degenerateTriangles||0)+" degenerate triangles; "+(quality.duplicateFaces||0)+" duplicate faces; "+(quality.nonManifoldEdges||0)+" non-manifold edges.\n\nHigh-detail four-angle preview: "+base+".svg\nInteractive mobile 3D viewer: "+publicBaseUrl()+"/viewer/"+id+"\nGLB: "+base+".glb\nSTL: "+base+".stl\nOBJ: "+base+".obj\nMTL: "+base+".mtl"},
    {type:"image",data:Buffer.from(result.previewSvg).toString("base64"),mimeType:"image/svg+xml"}
  ];
}
function makeMcpServer() {
  const base=publicBaseUrl();
  const server=new McpServer({name:"MORPHIX — AI 3D Model Engine",title:"MORPHIX — AI 3D Model Engine",version:"1.5.0",description:"AI-first procedural 3D modelling with an agent-readable object catalogue, architectural and appliance presets, extruded geometry, vertex sculpting and mesh validation.",websiteUrl:base,icons:[{src:base+"/morphix.svg",mimeType:"image/svg+xml",sizes:["any"],theme:"dark"}]});
  server.tool("get_model_preview","Return a detailed four-angle image preview and touch-friendly interactive 3D viewer for any generated MORPHIX model. Call this after creating or refining an asset so the AI can inspect the whole model, not a primitive thumbnail.",{
    model_id:z.string().uuid()
  },async({model_id})=>{
    const item=generatedModels.get(model_id);
    if(!item||Date.now()-item.createdAt>MODEL_TTL_MS)return {isError:true,content:[{type:"text",text:"Model ID not found or expired. Generate the model again and request its preview."}]};
    return {content:modelContent("MORPHIX detailed preview: "+(item.name||"3D model")+"\nParts: "+item.stats.parts+" | Vertices: "+item.stats.vertices+" | Faces: "+item.stats.faces,item,model_id)};
  });
  server.tool("get_model_structure","Return the semantic assembly hierarchy and exact component names for an existing model. Use this to choose the correct named component before targeted refinement.",{
    model_id:z.string().uuid()
  },async({model_id})=>{
    const item=generatedModels.get(model_id);
    if(!item||Date.now()-item.createdAt>MODEL_TTL_MS)return {isError:true,content:[{type:"text",text:"Model ID not found or expired. Generate the model again."}]};
    const groups=new Map();
    for(const part of item.parts){
      const key=part.group||"Ungrouped";
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(part.name||part.primitive);
    }
    const text=Array.from(groups.entries()).map(([group,names])=>group+" ("+names.length+")\n  "+names.join("\n  ")).join("\n\n");
    return {content:[{type:"text",text:"MORPHIX MODEL STRUCTURE\nModel: "+item.name+"\nParts: "+item.stats.parts+" | Vertices: "+item.stats.vertices+" | Faces: "+item.stats.faces+"\n\n"+text+"\n\nUse an exact component name with refine_3d_model. GLB exports preserve these groups as parent nodes."}]};
  });
  server.tool("validate_3d_model","Run mesh-integrity diagnostics on every component of an existing model. Reports invalid indices, non-finite vertices, degenerate triangles, duplicate faces, open boundaries and non-manifold edges.",{
    model_id:z.string().uuid()
  },async({model_id})=>{
    const item=generatedModels.get(model_id);
    if(!item||Date.now()-item.createdAt>MODEL_TTL_MS)return {isError:true,content:[{type:"text",text:"Model ID not found or expired. Generate the model again."}]};
    const reports=item.parts.map(part=>({name:part.name||part.primitive,report:validateMesh(part.mesh||makePartMesh(part))}));
    const totals=reports.reduce((sum,item)=>{
      for(const key of ["vertices","faces","triangles","nonFiniteVertices","invalidIndices","degenerateFaces","degenerateTriangles","duplicateFaces","boundaryEdges","nonManifoldEdges"])sum[key]=(sum[key]||0)+item.report[key];
      return sum;
    },{});
    const invalid=reports.filter(item=>!item.report.valid).map(item=>item.name);
    return {content:[{type:"text",text:"MORPHIX MESH VALIDATION\nModel: "+item.name+"\nParts: "+reports.length+"\n"+JSON.stringify(totals,null,2)+"\nInvalid components: "+(invalid.join(", ")||"none")+"\nBoundary edges may be intentional for open surfaces; inspect part context before treating them as defects."}]};
  });
  server.tool("list_3d_tools","List the AI-first modelling, sculpting, preview and export tools.",{},async()=>({content:[{type:"text",text:"Tools: get_modeling_catalog, generate_asset, create_model, build_3d_scene, create_sculpted_model, refine_3d_model, get_model_structure, analyze_3d_scene, validate_3d_model, get_model_preview, create_3d_primitive, list_model_types, get_ai_modeling_guide and get_integration_status. Geometry includes bevelled rounded boxes, procedural primitives, curved profiles and vertex sculpting. Builds return detailed inline four-angle previews, interactive mobile GLB viewer links, GLB, STL, OBJ and MTL exports. Sculpt brushes include clay, draw, inflate, move, pull, smooth, flatten, crease and pinch."}]}));
  server.tool("get_integration_status","Explain what this server can and cannot do with external 3D editors.",{},async()=>({content:[{type:"text",text:"MORPHIX is an AI-first procedural modeling and vertex-sculpt engine with clay brushes, symmetry, iterative targeted refinement, scene-plan checks, detailed four-angle previews, a touch-friendly GLB viewer and GLB/STL/OBJ/MTL exports. It is not a neural text-to-3D model or a full Blender runtime. The connected AI interprets requests and calls MORPHIX tools; the viewer lets people inspect and rotate the actual GLB on mobile."}]}));

  server.tool("get_ai_modeling_guide","Return the MORPHIX workflow and detailed modelling standards for AI agents before they generate an asset.",{},async()=>({
    content:[{type:"text",text:[
      "MORPHIX AI-FIRST MODELLING PLAYBOOK",
      "MANDATORY COMPLETE-ASSET RULE: if the user asks for a laptop, phone, house, cooler, refrigerator, vehicle, chair or other whole object, never substitute one primitive. Call get_modeling_catalog to find the nearest full-object recipe, then create_model at high detail. If no matching recipe exists, plan a complete assembly with build_3d_scene and purposeful named components. Inspect the actual preview, validate geometry and refine visible defects before replying.",
      "FAST WORKFLOW: for a common object, call generate_asset with the full brief in one request; it routes the name to a complete preset and returns an inspectable model. For extra design details, inspect the returned preview and use refine_3d_model for named parts. For a custom/unlisted object, call get_modeling_catalog, plan the complete assembly, analyze the plan, build it once and inspect/validate the result. Avoid unnecessary tool round trips.",
      "1. Plan proportions, silhouette, axes, main forms, secondary structures and purposeful details. Do not use random extra parts to imitate detail. For product-like assets, explicitly create the chassis/body, structural forms, functional components, controls, fasteners, openings and accents as appropriate.",
      "2. For the fastest preset workflow, call generate_asset(prompt=the full object request, detail=high). It resolves names like air cooler, phone, house, fridge and laptop. If a preset matches, it creates the full object; if not, it returns a clear instruction to use custom scene planning. You can also use create_model directly when the type is already known. Call get_modeling_catalog first when the requested object might match a preset. House: use create_model(model_type=house, detail=high) for separated walls, windows, shutters, a gabled roof, chimney, porch and foundation; colour options are wall_color, roof_color and trim_color. Air cooler: use create_model(model_type=air_cooler, detail=high) for an evaporative pad, guarded fan, louvers, water reservoir, controls, exhaust and casters. Water cooler, refrigerator and washing machine presets also include their recognisable functional assemblies. Laptop: call create_model(model_type=laptop, detail=high, style=ultrabook|workstation|gaming, screen_angle=95..135) for individual keycaps, screen layers, hinge, ports, speakers, cooling and feet. High detail is the default; choose medium or low only when latency or memory is more important than model detail. For products without a preset, plan a complete named assembly using build_3d_scene. Available geometry includes bevelled rounded boxes, polygon extrusions, cubes, spheres, cylinders, cones, toruses, planes, rotational lathe profiles and curved tube paths.",
      "3. For organic surfaces use create_sculpted_model with base sphere, head, torso, blob, stone or cube. Send many brush strokes in one call to reduce round trips. Brushes: clay, draw, inflate, move, pull, smooth, flatten, crease and pinch.",
      "4. Sculpt stroke fields: brush, center [x,y,z], radius, strength and optional direction [x,y,z]. Use local coordinates around the base mesh. Enable x/y/z symmetry for mirrored forms. Build volume with clay/draw, inflate silhouettes, smooth rough transitions, flatten planes, crease grooves and pinch narrow features.",
      "5. Use tube paths for curved handles, horns, branches, cables, pipes and tentacles. Use lathe profiles for vases, bottles, knobs and rotationally symmetric shapes.",
      "6. Use analyze_3d_scene for duplicate names, estimated mesh cost and basic plan warnings before a complex build. Keep the scene under 180 parts and 180,000 faces. Use validate_3d_model on a saved model ID to inspect mesh integrity; boundary edges can be intentional on open surfaces.",
      "7. Every build returns a model_id. Use refine_3d_model for targeted move, rotate, scale, recolor, material, duplicate, mirror, delete or sculpt operations. Each refinement creates a new version; keep the previous version until the new preview is checked.",
      "8. Prefer GLB for modern scene interchange, STL for triangle-mesh and 3D-print workflows, and OBJ+MTL for compatibility. Inspect the SVG preview and dimensions/counts before delivery.",
      "MORPHIX is a procedural geometry and vertex-sculpt engine, not an LLM, neural text-to-3D model, Blender runtime or interactive touch-screen viewport. The connected AI translates the user's prompt into tool calls. Full voxel remeshing, dynamic topology, UV painting, rigging, animation and photorealistic PBR rendering are not implemented yet."
    ].join("\n")}]
  }));
  server.tool("get_modeling_catalog","Return the complete AI-readable asset catalogue with categories, descriptions and the major components each preset generates. Use this before designing an unfamiliar object so the right full-object recipe is selected.",{},async()=>({
    content:[{type:"text",text:"MORPHIX AI MODEL CATALOG\n"+MODEL_CATALOG.map(item=>item.type+" ["+item.category+"] — "+item.description+" Recommended detail: "+item.recommendedDetail+".").join("\n")+"\n\nFor an object not in the catalogue, use build_3d_scene with named components or create_3d_primitive for reusable custom geometry."}]
  }));
  server.tool("generate_asset","Single-call AI entry point for complete-object generation. Send the natural-language asset brief; MORPHIX routes common names such as laptop, phone, house, air cooler, water cooler, refrigerator, washing machine, car and furniture to a complete procedural recipe, then returns the actual model, validation stats, preview and exports. For an unrecognised custom object, use the catalogue and build_3d_scene instead of pretending a preset exists.",{
    prompt:z.string().min(3).max(2500),
    preferred_type:z.string().max(40).optional(),
    detail:z.enum(["low","medium","high"]).default("high"),
    style:z.string().max(30).default("ultrabook"),
    screen_angle:z.number().min(95).max(135).default(110),
    body_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    accent_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    wall_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    roof_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    trim_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    name:z.string().max(80).optional()
  },async(args)=>{
    try {
      const modelType=resolvePresetType(args.prompt,args.preferred_type);
      if(!modelType) return {isError:true,content:[{type:"text",text:"No complete preset matches this brief yet. Call get_modeling_catalog to review available recipes. For an unlisted/custom object, create a purposeful component plan and call build_3d_scene; use rounded_box, extrude, lathe, tube and other geometry tools rather than substituting one primitive."}]};
      const startedAt=process.hrtime.bigint();
      const parts=createPresetParts(modelType,args.detail,args);
      const modelName=args.name||modelType;
      const result=buildScene(modelName,parts);
      result.stats.generationMs=Number((Number(process.hrtime.bigint()-startedAt)/1e6).toFixed(2));
      const id=storeModel(result);
      return {content:modelContent("MORPHIX matched the brief to the complete "+modelType+" recipe. This deterministic router selects a preset; the connected AI should still use targeted refinements to satisfy any additional design details in the brief.\nMeasured generation, validation, preview and export time: "+result.stats.generationMs+" ms\nComponents: "+result.stats.parts+" | Vertices: "+result.stats.vertices+" | Triangles: "+result.stats.triangles+"\nModel ID: "+id,result,id)};
    } catch(error) {
      return {isError:true,content:[{type:"text",text:"Asset generation failed: "+error.message}]};
    }
  });
  server.tool("list_model_types","List all built-in procedural model presets grouped by practical use.",{},async()=>({
    content:[{type:"text",text:"Available model types: "+MODEL_TYPES.join(", ")+". Categories: architecture, home_appliance, electronics, transport, furniture, household, home, nature and character. Use get_modeling_catalog for full component descriptions and create_model for a complete preset in one call."}]
  }));
  server.tool("create_model","Generate a complete, named multi-component object in one call. Available architectural and appliance recipes include a detailed house, air cooler, water cooler, refrigerator and washing machine, plus laptops, phones, monitors, vehicles, furniture, characters and household objects. High detail is the default. For laptops use style=ultrabook|workstation|gaming and screen_angle. For houses use wall_color, roof_color and trim_color. For coolers and other appliances use body_color and accent_color. The result is real geometry with diagnostics, four-angle preview, mobile viewer and downloadable GLB/STL/OBJ.",{
    model_type:z.string().min(2).max(40),
    detail:z.enum(["low","medium","high"]).default("high"),
    style:z.string().max(30).default("ultrabook"),
    screen_angle:z.number().min(95).max(135).default(110),
    body_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    accent_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    wall_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    roof_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    trim_color:z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    name:z.string().max(80).optional()
  },async({model_type,detail,style,screen_angle,body_color,accent_color,wall_color,roof_color,trim_color,name})=>{
    try {
      const startedAt=process.hrtime.bigint();
      const parts=createPresetParts(model_type,detail,{style,screen_angle,body_color,accent_color,wall_color,roof_color,trim_color});
      const modelName=name||model_type;
      const result=buildScene(modelName,parts);
      result.stats.generationMs=Number((Number(process.hrtime.bigint()-startedAt)/1e6).toFixed(2));
      const id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
      return {content:modelContent("Created complete preset "+modelName+" ("+detail+" detail).\nMeasured generation, validation, preview and export time: "+result.stats.generationMs+" ms\nComponents: "+result.stats.parts+"\nVertices: "+result.stats.vertices+"\nTriangles: "+result.stats.triangles+"\nFaces: "+result.stats.faces+"\nModel ID: "+id+"\nInspect the actual model preview before delivery. Use refine_3d_model to edit individual components.",result,id)};
    } catch(error) {
      return {isError:true,content:[{type:"text",text:"Model generation failed: "+error.message}]};
    }
  });
  server.tool("create_3d_primitive","Create one detailed primitive, bevelled rounded box, polygon extrusion or curved lathe/tube mesh and return GLB, STL, OBJ/MTL and preview.",{
    primitive:partSchema.shape.primitive,
    name:z.string().max(48).optional(),
    size:z.number().positive().max(1000).optional(),
    radius:z.number().positive().max(500).optional(),
    height:z.number().positive().max(1000).optional(),
    width:z.number().positive().max(1000).optional(),
    depth:z.number().positive().max(1000).optional(),
    bevel_radius:z.number().min(0).max(500).optional(),
    bevel_segments:z.number().int().min(1).max(8).optional(),
    segments:z.number().int().min(8).max(96).default(32),
    rings:z.number().int().min(4).max(64).default(20),
    color:z.string().optional(),
    path:partSchema.shape.path,
    profile:partSchema.shape.profile,
    tube_radius:partSchema.shape.tube_radius
  },async(args)=>{
    const result=buildScene(args.name||args.primitive,[{...args,position:[0,0,0]}]);
    const id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
    return {content:modelContent("Created "+args.primitive+". Geometry: "+result.stats.vertices+" vertices, "+result.stats.faces+" faces.\nModel ID: "+id+"\nInspect the full-model preview. Use GLB for scene interchange, STL for mesh workflows, or OBJ with its matching MTL.",result,id)};
  });
  server.tool("build_3d_scene","Build a complete multi-part AI-designed 3D model in one call. Use rounded boxes, polygon extrusions, cubes, spheres, cylinders, cones, toruses, planes, lathe profiles and curved tubes. Set named parts, semantic group names, transforms, colour, material and resolution. Returns GLB, STL, OBJ/MTL and a geometry preview. Use analyze_3d_scene to review a complex plan first; use refine_3d_model to revise the returned model ID. This is procedural geometry, not neural text-to-3D or a Blender runtime.",{
    name:z.string().min(1).max(80).default("AI_3D_Model"),
    parts:z.array(partSchema).min(1).max(MAX_PARTS)
  },async({name,parts})=>{
    try{
      const result=buildScene(name,parts),id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
      return {content:modelContent("Successfully built "+name+".\nParts: "+result.stats.parts+"\nVertices: "+result.stats.vertices+"\nFaces: "+result.stats.faces+"\nModel ID: "+id+"\nInspect the four-angle preview and interactive 3D viewer.\n\nModel construction summary: "+parts.map((p,i)=>(i+1)+". "+(p.name||p.primitive)+" ("+p.primitive+", position "+JSON.stringify(p.position||[0,0,0])+")").join("; "),result,id)};
    }catch(error){return {isError:true,content:[{type:"text",text:"Model generation failed: "+error.message}]}};
  });

  const sculptStrokeSchema=z.object({
    brush:z.enum(["clay","draw","inflate","move","pull","smooth","flatten","crease","pinch"]),
    center:z.array(z.number()).length(3).default([0,0,0]),
    direction:z.array(z.number()).length(3).optional(),
    radius:z.number().positive().max(5).default(0.35),
    strength:z.number().min(-1.5).max(1.5).default(0.2)
  });
  server.tool("create_sculpted_model","Create and sculpt an organic triangle mesh using clay-style brushes in one AI call. Returns GLB, STL, OBJ/MTL, preview and a model_id for later refinement.",{
    name:z.string().min(1).max(80).default("AI_Sculpt"),
    base:z.enum(["sphere","head","torso","blob","stone","cube"]).default("sphere"),
    detail:z.enum(["low","medium","high"]).default("medium"),
    color:z.string().default("#9aa4b2"),
    symmetry:z.enum(["none","x","y","z"]).default("x"),
    material:z.object({metallic:z.number().min(0).max(1).optional(),roughness:z.number().min(0.02).max(1).optional(),opacity:z.number().min(0.05).max(1).optional(),emissive:z.string().optional()}).optional(),
    strokes:z.array(sculptStrokeSchema).max(120).default([])
  },async(args)=>{
    try{
      const baseMesh=createSculptMesh(args.base,args.detail);
      const sculpted=sculptMesh(baseMesh,args.strokes,args.symmetry);
      const part={name:"sculpted_surface",primitive:"ico_sphere",subdivisions:args.detail==="low"?2:args.detail==="high"?4:3,position:[0,0,0],scale:[1,1,1],color:args.color,material:args.material,mesh:sculpted};
      const result=buildScene(args.name,[part]),id=storeModel(result),url=publicBaseUrl()+"/models/"+id;
      const quality=meshQuality(sculpted);
      return {content:modelContent("Created sculpted model: "+args.name+"\nBase: "+args.base+" | Detail: "+args.detail+" | Symmetry: "+args.symmetry+"\nBrush strokes: "+args.strokes.length+"\nVertices: "+quality.vertices+" | Faces: "+quality.faces+"\nModel ID for refinements: "+id+"\nThis is a deformed triangle mesh. Review the full preview before adding more strokes.",result,id)};
    }catch(error){return {isError:true,content:[{type:"text",text:"Sculpt generation failed: "+error.message}]};}
  });
  server.tool("analyze_3d_scene","Review an AI-generated component plan before building. Reports duplicate names, estimated mesh cost and basic resolution warnings.",{
    parts:z.array(partSchema).min(1).max(MAX_PARTS)
  },async({parts})=>{
    try{
      const names=new Set(),duplicates=[],warnings=[];let vertices=0,faces=0,curvedLow=0;
      for(const p of parts){
        const name=p.name||p.primitive;if(names.has(name))duplicates.push(name);names.add(name);
        const m=makePartMesh(p);vertices+=m.vertices.length;faces+=m.faces.length;
        const quality=validateMesh(m);
        if(!quality.valid)warnings.push((p.name||p.primitive)+" contains invalid mesh data.");
        if(quality.degenerateTriangles)warnings.push((p.name||p.primitive)+" contains "+quality.degenerateTriangles+" degenerate triangles.");
        if(["sphere","ico_sphere","cylinder","cone","torus","lathe","tube"].includes(p.primitive)&&(p.segments??32)<24)curvedLow++;
      }
      if(duplicates.length)warnings.push("Duplicate part names: "+Array.from(new Set(duplicates)).join(", ")+". Give parts unique names for reliable refinement.");
      if(parts.length<4)warnings.push("Fewer than four parts: complex objects may need separate primary, secondary and functional components.");
      if(faces>140000)warnings.push("Estimated face count is close to the 180,000-face limit. Reduce segments or low-value details.");
      if(curvedLow)warnings.push(curvedLow+" curved part(s) have fewer than 24 segments. Increase resolution on prominent curves.");
      if(!warnings.length)warnings.push("No obvious plan-level issues found. Inspect the geometry preview after building.");
      return {content:[{type:"text",text:"MORPHIX SCENE PLAN REVIEW\nParts: "+parts.length+"\nEstimated vertices: "+vertices+"\nEstimated faces: "+faces+"\nWarnings:\n- "+warnings.join("\n- ")+"\n\nThese are structural checks, not a visual collision or realism guarantee."}]};
    }catch(error){return {isError:true,content:[{type:"text",text:"Scene analysis failed: "+error.message}]};}
  });
  const refinementOperation=z.object({
    op:z.enum(["move","rotate","scale","recolor","material","duplicate","mirror","delete","sculpt"]),
    part:z.string().min(1).max(48),
    vector:z.array(z.number()).length(3).optional(),
    value:z.string().optional(),
    axis:z.enum(["x","y","z","none"]).optional(),
    new_name:z.string().max(48).optional(),
    material:z.object({metallic:z.number().min(0).max(1).optional(),roughness:z.number().min(0.02).max(1).optional(),opacity:z.number().min(0.05).max(1).optional(),emissive:z.string().optional()}).optional(),
    strokes:z.array(sculptStrokeSchema).max(120).optional()
  });
  server.tool("refine_3d_model","Apply targeted changes to an earlier MORPHIX model without rebuilding the entire object. Each refinement creates a new version and returns GLB/STL/OBJ/MTL and preview links.",{
    model_id:z.string().uuid(),
    operations:z.array(refinementOperation).min(1).max(100)
  },async({model_id,operations})=>{
    try{
      const original=generatedModels.get(model_id);
      if(!original||Date.now()-original.createdAt>MODEL_TTL_MS)return {isError:true,content:[{type:"text",text:"Model ID not found or expired. Generate the model again and use its returned model_id."}]};
      const parts=structuredClone(original.parts||[]);
      for(const operation of operations){
        const index=parts.findIndex(p=>p.name===operation.part);
        if(index<0)throw new Error("Part not found: "+operation.part);
        const selected=parts[index],axis=operation.axis||"x",axisIndex=axis==="x"?0:axis==="y"?1:2;
        if(["move","rotate","scale"].includes(operation.op)){
          if(!operation.vector)throw new Error(operation.op+" requires vector [x,y,z].");
          const key=operation.op==="move"?"position":operation.op==="rotate"?"rotation":"scale";
          const current=vec3(selected[key],operation.op==="scale"?[1,1,1]:[0,0,0]);
          selected[key]=operation.op==="scale"?current.map((v,i)=>clamp(v*operation.vector[i],0.001,1000)):current.map((v,i)=>v+operation.vector[i]);
        }else if(operation.op==="recolor"){
          if(!operation.value||!/^#[0-9a-fA-F]{6}$/.test(operation.value))throw new Error("recolor requires a hex value such as #8ab4f8.");
          selected.color=operation.value;
        }else if(operation.op==="material"){
          selected.material={...(selected.material||{}),...(operation.material||{})};
        }else if(operation.op==="duplicate"){
          const copy=structuredClone(selected);copy.name=operation.new_name||selected.name+"_copy";
          const offset=operation.vector||[0.25,0,0],position=vec3(copy.position,[0,0,0]);copy.position=position.map((v,i)=>v+offset[i]);parts.push(copy);
        }else if(operation.op==="mirror"){
          const copy=structuredClone(selected),source=selected.mesh||makePartMesh(selected);
          copy.mesh={vertices:source.vertices.map(v=>{const q=[...v];q[axisIndex]*=-1;return q;}),faces:source.faces.map(face=>[...face].reverse())};
          copy.name=operation.new_name||selected.name+"_mirror";
          const position=vec3(copy.position,[0,0,0]);position[axisIndex]*=-1;copy.position=position;parts.push(copy);
        }else if(operation.op==="delete"){
          parts.splice(index,1);
        }else if(operation.op==="sculpt"){
          if(!operation.strokes?.length)throw new Error("sculpt requires at least one stroke.");
          selected.mesh=sculptMesh(selected.mesh||makePartMesh(selected),operation.strokes,axis);
        }
        if(parts.length>MAX_PARTS)throw new Error("Refinement exceeds the "+MAX_PARTS+"-part limit.");
      }
      if(!parts.length)throw new Error("A model must retain at least one part.");
      const result=buildScene((original.name||"MORPHIX_Model")+"_refined",parts),id=storeModel(result),url=publicBaseUrl()+"/models/"+id;
      return {content:modelContent("Refined model created. Operations: "+operations.length+"\nParts: "+result.stats.parts+" | Vertices: "+result.stats.vertices+" | Faces: "+result.stats.faces+"\nNew model ID: "+id+"\nThe previous version is unchanged. Use this new model_id for the next refinement.",result,id)};
    }catch(error){return {isError:true,content:[{type:"text",text:"Model refinement failed: "+error.message}]};}
  });
  return server;
}
app.get("/health",(_req,res)=>res.json({ok:true,service:"morphix",name:"MORPHIX",version:"1.5.0",logo:publicBaseUrl()+"/morphix.svg",tools:["get_modeling_catalog","generate_asset","build_3d_scene","create_3d_primitive","create_model","create_sculpted_model","refine_3d_model","get_model_structure","analyze_3d_scene","validate_3d_model","get_model_preview","list_model_types","get_ai_modeling_guide"]}));
app.get("/models/:file", (req,res)=>{
  const match=req.params.file.match(/^([0-9a-f-]{36})\.(obj|mtl|svg|stl|glb)$/i);
  if(!match)return res.status(404).send("Model not found");
  const item=generatedModels.get(match[1]);
  if(!item||Date.now()-item.createdAt>MODEL_TTL_MS){generatedModels.delete(match[1]);return res.status(404).send("Model link expired. Generate the model again.");}
  const ext=match[2].toLowerCase();
  const contentType=ext==="svg"?"image/svg+xml; charset=utf-8":ext==="glb"?"model/gltf-binary":ext==="stl"?"model/stl":"text/plain; charset=utf-8";
  res.setHeader("Content-Type",contentType);
  if(ext!=="svg")res.setHeader("Content-Disposition",'attachment; filename="model.'+ext+'"');
  res.setHeader("Cache-Control","no-store");
  const output=ext==="obj"?item.objText:ext==="mtl"?item.mtlText:ext==="stl"?item.stlText:ext==="glb"?item.glbBuffer:item.previewSvg;
  return res.send(ext==="obj"?output.replace("MODEL_MATERIALS.mtl",match[1]+".mtl"):output);
});

function escapeHtml(value){
  return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
app.get("/viewer/:id",(req,res)=>{
  const id=String(req.params.id||"");
  if(!/^[0-9a-f-]{36}$/i.test(id))return res.status(404).send("Model not found.");
  const item=generatedModels.get(id);
  if(!item||Date.now()-item.createdAt>MODEL_TTL_MS)return res.status(404).send("This model preview expired. Generate the model again.");
  const title=escapeHtml(item.name||"MORPHIX model");
  const base=publicBaseUrl();
  const glb=base+"/models/"+id+".glb",preview=base+"/models/"+id+".svg";
  const page=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#101722"><title>${title} — MORPHIX Viewer</title>
<script type="module" src="https://ajax.googleapis.com/ajax/libs/model-viewer/4.4.0/model-viewer.min.js"></script>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;background:#101722;color:#eef4ff}
*{box-sizing:border-box}body{margin:0;min-height:100svh;background:radial-gradient(circle at 50% 0,#1d3047,#101722 55%)}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px max(16px,env(safe-area-inset-right)) 12px max(16px,env(safe-area-inset-left))}
.brand{font-size:13px;font-weight:800;letter-spacing:.16em;color:#8edbff}.name{font-size:18px;font-weight:700;overflow-wrap:anywhere}
main{max-width:1100px;margin:auto;padding:0 14px 24px}
.stage{height:min(68svh,720px);min-height:360px;border:1px solid #34465c;border-radius:22px;overflow:hidden;background:linear-gradient(145deg,#e8edf4,#b8c5d4);box-shadow:0 20px 70px #0006}
model-viewer{width:100%;height:100%;--poster-color:transparent;background:transparent;touch-action:pan-y}
.controls{display:flex;flex-wrap:wrap;gap:9px;justify-content:center;padding:16px 4px}
button,.download{border:1px solid #40536a;background:#1d2a3a;color:#eef4ff;border-radius:999px;padding:11px 16px;font-size:14px;font-weight:650;text-decoration:none}
button:active,.download:active{transform:scale(.98)}.hint{text-align:center;color:#aab9ca;font-size:13px;padding:0 8px}.details{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:18px 0}.stat{background:#192638;border:1px solid #2b3c50;border-radius:14px;padding:12px;text-align:center}.stat b{display:block;font-size:18px}.stat span{font-size:11px;color:#9fb0c3}
.views{margin-top:18px}.views img{width:100%;height:auto;border-radius:16px;border:1px solid #34465c}
@media(max-width:560px){.stage{height:62svh;min-height:330px}.details{gap:6px}.stat{padding:10px 5px}.stat b{font-size:16px}.stat span{font-size:10px}}
</style></head>
<body><header><div><div class="brand">MORPHIX · AI 3D MODEL ENGINE</div><div class="name">${title}</div></div><a class="download" href="${glb}">GLB</a></header>
<main><section class="stage">
<model-viewer id="model" src="${glb}" alt="Interactive 3D model: ${title}" camera-controls auto-rotate rotation-per-second="18deg" shadow-intensity="1" exposure="1" environment-image="neutral" interaction-prompt="auto" camera-orbit="45deg 70deg auto" min-camera-orbit="auto 5deg auto" max-camera-orbit="auto 175deg auto" loading="eager"></model-viewer>
</section>
<div class="controls"><button id="rotate">Pause rotation</button><button id="reset">Reset view</button><button id="full">Fullscreen</button><a class="download" href="${preview}" target="_blank" rel="noopener">4-angle preview</a><a class="download" href="${base}/models/${id}.stl">STL</a><a class="download" href="${base}/models/${id}.obj">OBJ</a></div>
<p class="hint">Drag to rotate · Pinch or scroll to zoom · Use two fingers to pan on supported devices.</p>
<section class="details"><div class="stat"><b>${item.stats.parts}</b><span>PARTS</span></div><div class="stat"><b>${item.stats.vertices.toLocaleString()}</b><span>VERTICES</span></div><div class="stat"><b>${item.stats.faces.toLocaleString()}</b><span>FACES</span></div></section>
<section class="views"><img src="${preview}" alt="MORPHIX high-detail isometric, front, side and top model preview"></section>
</main>
<script>
const viewer=document.querySelector('#model'),rotate=document.querySelector('#rotate');
rotate.addEventListener('click',()=>{viewer.autoRotate=!viewer.autoRotate;rotate.textContent=viewer.autoRotate?'Pause rotation':'Auto rotate';});
document.querySelector('#reset').addEventListener('click',()=>viewer.resetTurntableRotation());
document.querySelector('#full').addEventListener('click',()=>{const target=document.querySelector('.stage');if(document.fullscreenElement)document.exitFullscreen?.();else target.requestFullscreen?.();});
</script></body></html>`;
  res.setHeader("Content-Type","text/html; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  return res.send(page);
});

app.all("/mcp",async(req,res)=>{
  const server=makeMcpServer(),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
  res.on("close",()=>{void transport.close();void server.close();});
  try{await server.connect(transport);await transport.handleRequest(req,res,req.body);}
  catch(error){console.error("MCP request failed:",error);if(!res.headersSent)res.status(500).json({error:"MCP request failed"});}
});
const port=Number(process.env.PORT||3000);
app.listen(port,"0.0.0.0",()=>console.log("MORPHIX v1.5.0 listening on "+port));
