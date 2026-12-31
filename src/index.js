import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "2mb" }));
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
    default: throw new Error("Unsupported primitive: "+p.primitive);
  }
}
function safeName(s, fallback) { return String(s||fallback).replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,48)||fallback; }
function colorHex(c) {
  const value=String(c||"#9aa4b2");
  return /^#[0-9a-fA-F]{6}$/.test(value)?value:"#9aa4b2";
}
function hexRgb(hex) { return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255); }
function buildScene(name, parts) {
  if(!parts.length)throw new Error("Add at least one part.");
  if(parts.length>60)throw new Error("A scene can contain at most 60 parts.");
  const idHint="scene";
  const obj=["# Created by 3d-modelling-mcp","mtllib MODEL_MATERIALS.mtl","o "+safeName(name,idHint)];
  const mtl=["# Materials generated by 3d-modelling-mcp"];
  let offset=0,faceCount=0;
  parts.forEach((part,i)=>{
    const m=makePartMesh(part);faceCount+=m.faces.length;
    if(faceCount>MAX_FACES)throw new Error("Model exceeds the face safety limit. Reduce segments, rings, or parts.");
    const objectName=safeName(part.name,"part_"+(i+1)),matName="mat_"+(i+1),rgb=hexRgb(colorHex(part.color));
    obj.push("g "+objectName,"usemtl "+matName,"s 1");
    for(const v of m.vertices){const p=transformPoint(v,part);obj.push("v "+p.map(n=>n.toFixed(6)).join(" "));}
    for(const f of m.faces)obj.push("f "+f.map(n=>n+offset).join(" "));
    offset+=m.vertices.length;
    mtl.push("newmtl "+matName,"Ka 0.08 0.08 0.08","Kd "+rgb.map(n=>n.toFixed(4)).join(" "),"Ks 0.18 0.18 0.18","Ns 32","illum 2","");
  });
  return {objText:obj.join("\n")+"\n",mtlText:mtl.join("\n")+"\n",stats:{parts:parts.length,vertices:offset,faces:faceCount}};
}
const partSchema=z.object({
  name:z.string().max(48).optional(),
  primitive:z.enum(["cube","sphere","ico_sphere","cylinder","cone","torus","plane"]),
  position:z.array(z.number()).length(3).optional(),
  rotation:z.array(z.number()).length(3).optional(),
  scale:z.array(z.number().positive().max(1000)).length(3).optional(),
  color:z.string().optional(),
  size:z.number().positive().max(1000).optional(),
  radius:z.number().positive().max(500).optional(),
  height:z.number().positive().max(1000).optional(),
  major_radius:z.number().positive().max(500).optional(),
  minor_radius:z.number().positive().max(100).optional(),
  segments:z.number().int().min(8).max(96).optional(),
  rings:z.number().int().min(4).max(64).optional(),
  subdivisions:z.number().int().min(0).max(4).optional()
});
function makeMcpServer() {
  const server=new McpServer({name:"3d-modelling-mcp",version:"1.0.0"});
  server.tool("list_3d_tools","List the available procedural 3D modelling and export tools.",{},async()=>({content:[{type:"text",text:"Tools: build_3d_scene, create_3d_primitive, get_integration_status. build_3d_scene creates multi-part coloured OBJ+MTL assets with transforms and adjustable mesh detail."}]}));
  server.tool("get_integration_status","Explain what this server can and cannot do with external 3D editors.",{},async()=>({content:[{type:"text",text:"This MCP server creates procedural multi-part 3D meshes and exports Wavefront OBJ plus MTL materials. AI clients should decompose a requested object into named mesh parts, choose proportions, transforms and colours, then call build_3d_scene once. Import the downloaded OBJ into an editor that supports OBJ/MTL. It does not directly control Blender or another installed Android app; no app API/plugin has been configured."}]}));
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
    return {content:[{type:"text",text:"Created "+args.primitive+". Geometry: "+result.stats.vertices+" vertices, "+result.stats.faces+" faces.\nOBJ: "+base+".obj\nMaterials: "+base+".mtl\nImport the OBJ and keep the MTL file beside it. The OBJ references the matching MTL filename."}]};
  });
  server.tool("build_3d_scene","Build a complete multi-part 3D model in ONE call. For a detailed object, plan its silhouette and components, then create 5–40 named parts using cubes, spheres, ico_spheres, cylinders, cones, toruses and planes. Set each part's position, rotation in degrees, scale and colour. Use higher segments/rings for curved hero parts and lower values for small details. The server assembles all geometry into one OBJ and matching MTL material file. This is procedural mesh construction, not a neural text-to-3D model or a Blender runtime.",{
    name:z.string().min(1).max(80).default("AI_3D_Model"),
    parts:z.array(partSchema).min(1).max(60)
  },async({name,parts})=>{
    try{
      const result=buildScene(name,parts),id=storeModel(result),base=publicBaseUrl()+"/models/"+id;
      return {content:[{type:"text",text:"Successfully built "+name+".\nParts: "+result.stats.parts+"\nVertices: "+result.stats.vertices+"\nFaces: "+result.stats.faces+"\n\nDownload OBJ: "+base+".obj\nDownload materials: "+base+".mtl\n\nImport the OBJ into your 3D editor and keep the MTL file in the same folder. Materials and colours are defined in the MTL. Model links expire after one hour or when the service restarts.\n\nModel construction summary: "+parts.map((p,i)=>(i+1)+". "+(p.name||p.primitive)+" ("+p.primitive+", position "+JSON.stringify(p.position||[0,0,0])+")").join("; ")}]};
    }catch(error){return {isError:true,content:[{type:"text",text:"Model generation failed: "+error.message}]}};
  });
  return server;
}
app.get("/health",(_req,res)=>res.json({ok:true,service:"3d-modelling-mcp",version:"1.0.0",tools:["build_3d_scene","create_3d_primitive"]}));
app.get("/models/:file", (req,res)=>{
  const match=req.params.file.match(/^([0-9a-f-]{36})\.(obj|mtl)$/i);
  if(!match)return res.status(404).send("Model not found");
  const item=generatedModels.get(match[1]);
  if(!item||Date.now()-item.createdAt>MODEL_TTL_MS){generatedModels.delete(match[1]);return res.status(404).send("Model link expired. Generate the model again.");}
  const ext=match[2].toLowerCase();
  res.setHeader("Content-Type",ext==="obj"?"text/plain; charset=utf-8":"text/plain; charset=utf-8");
  res.setHeader("Content-Disposition",'attachment; filename="model.'+ext+'"');
  res.setHeader("Cache-Control","no-store");
  return res.send((ext==="obj"?item.objText:item.mtlText).replace("MODEL_MATERIALS.mtl",match[1]+".mtl"));
});
app.all("/mcp",async(req,res)=>{
  const server=makeMcpServer(),transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined});
  res.on("close",()=>{void transport.close();void server.close();});
  try{await server.connect(transport);await transport.handleRequest(req,res,req.body);}
  catch(error){console.error("MCP request failed:",error);if(!res.headersSent)res.status(500).json({error:"MCP request failed"});}
});
const port=Number(process.env.PORT||3000);
app.listen(port,"0.0.0.0",()=>console.log("3d-modelling-mcp v1.0.0 listening on "+port));
