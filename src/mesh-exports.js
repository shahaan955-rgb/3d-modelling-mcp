const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
function normalsFor(mesh){
  const normals=mesh.vertices.map(()=>[0,0,0]);
  for(const face of mesh.faces){
    if(face.length<3)continue;
    const a=mesh.vertices[face[0]-1],b=mesh.vertices[face[1]-1],c=mesh.vertices[face[2]-1];
    let n=cross(sub(b,a),sub(c,a));
    for(const index of face)normals[index-1]=add(normals[index-1],n);
  }
  return normals.map(unit);
}
function rgb(hex){
  const value=String(hex||"#9aa4b2");
  const clean=/^#[0-9a-fA-F]{6}$/.test(value)?value:"#9aa4b2";
  return [1,3,5].map(i=>parseInt(clean.slice(i,i+2),16)/255);
}
export function buildStlText(parts,getMesh,transformPoint){
  const lines=["solid MORPHIX"];
  for(const part of parts){
    const mesh=getMesh(part);
    for(const face of mesh.faces)for(let i=1;i<face.length-1;i++){
      const p=[face[0],face[i],face[i+1]].map(index=>transformPoint(mesh.vertices[index-1],part));
      const n=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));
      lines.push(" facet normal "+n.map(v=>v.toFixed(6)).join(" "),"  outer loop");
      for(const v of p)lines.push("   vertex "+v.map(x=>x.toFixed(6)).join(" "));
      lines.push("  endloop"," endfacet");
    }
  }
  lines.push("endsolid MORPHIX");
  return lines.join("\n")+"\n";
}
export function buildGlbBuffer(parts,getMesh,transformPoint){
  const chunks=[],views=[],accessors=[],materials=[],meshes=[],nodes=[];
  let byteOffset=0;
  const append=(buffer,target)=>{
    const pad=(4-byteOffset%4)%4;
    if(pad){chunks.push(Buffer.alloc(pad));byteOffset+=pad;}
    const offset=byteOffset;chunks.push(buffer);byteOffset+=buffer.length;
    const view={buffer:0,byteOffset:offset,byteLength:buffer.length};if(target)view.target=target;
    views.push(view);return views.length-1;
  };
  for(let pi=0;pi<parts.length;pi++){
    const part=parts[pi],source=getMesh(part);
    const world={vertices:source.vertices.map(v=>transformPoint(v,part)),faces:source.faces};
    const normals=normalsFor(world);
    const pos=Buffer.alloc(world.vertices.length*12),nor=Buffer.alloc(world.vertices.length*12);
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    world.vertices.forEach((v,i)=>{for(let k=0;k<3;k++){pos.writeFloatLE(v[k],i*12+k*4);nor.writeFloatLE(normals[i][k],i*12+k*4);min[k]=Math.min(min[k],v[k]);max[k]=Math.max(max[k],v[k]);}});
    const ids=[];for(const face of world.faces)for(let i=1;i<face.length-1;i++)ids.push(face[0]-1,face[i]-1,face[i+1]-1);
    const idx=Buffer.alloc(ids.length*4);ids.forEach((v,i)=>idx.writeUInt32LE(v,i*4));
    const pv=append(pos,34962),nv=append(nor,34962),iv=append(idx,34963);
    const pa=accessors.length;accessors.push({bufferView:pv,componentType:5126,count:world.vertices.length,type:"VEC3",min,max});
    const na=accessors.length;accessors.push({bufferView:nv,componentType:5126,count:world.vertices.length,type:"VEC3"});
    const ia=accessors.length;accessors.push({bufferView:iv,componentType:5125,count:ids.length,type:"SCALAR",min:[0],max:[Math.max(0,world.vertices.length-1)]});
    const color=rgb(part.color),mat=part.material||{};
    materials.push({name:String(part.name||"material_"+pi),pbrMetallicRoughness:{baseColorFactor:[color[0],color[1],color[2],clamp(Number(mat.opacity??1),0.05,1)],metallicFactor:clamp(Number(mat.metallic??0),0,1),roughnessFactor:clamp(Number(mat.roughness??0.65),0.02,1)},emissiveFactor:rgb(mat.emissive||"#000000")});
    meshes.push({name:String(part.name||"mesh_"+pi),primitives:[{attributes:{POSITION:pa,NORMAL:na},indices:ia,material:pi,mode:4}]});
    nodes.push({name:String(part.name||"part_"+pi),mesh:pi,extras:{morphix:{component:String(part.name||"part_"+pi),group:part.group||null}}});
  }
  const binary=Buffer.concat(chunks);
  // Preserve semantic assembly groups as parent nodes in the exported glTF scene.
  const roots=[];
  const groups=new Map();
  for(let index=0;index<nodes.length;index++){
    const group=parts[index].group;
    if(!group){roots.push(index);continue;}
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push(index);
  }
  for(const [group,children] of groups){
    const nodeIndex=nodes.length;
    nodes.push({name:group,children,extras:{morphix:{group:true}}});
    roots.push(nodeIndex);
  }
  const gltf={asset:{version:"2.0",generator:"MORPHIX AI 3D Model Engine"},scene:0,scenes:[{nodes:roots}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:binary.length}]};
  let json=Buffer.from(JSON.stringify(gltf));const jp=(4-json.length%4)%4;if(jp)json=Buffer.concat([json,Buffer.alloc(jp,0x20)]);
  const bp=(4-binary.length%4)%4,bin=bp?Buffer.concat([binary,Buffer.alloc(bp)]):binary;
  const total=12+8+json.length+8+bin.length,glb=Buffer.alloc(total);
  glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(total,8);
  glb.writeUInt32LE(json.length,12);glb.writeUInt32LE(0x4e4f534a,16);json.copy(glb,20);
  const at=20+json.length;glb.writeUInt32LE(bin.length,at);glb.writeUInt32LE(0x004e4942,at+4);bin.copy(glb,at+8);
  return glb;
}
