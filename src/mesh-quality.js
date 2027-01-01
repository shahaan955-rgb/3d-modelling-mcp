const cross=(a,b)=>[
  a[1]*b[2]-a[2]*b[1],
  a[2]*b[0]-a[0]*b[2],
  a[0]*b[1]-a[1]*b[0]
];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const finiteVec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);

export function analyzeMeshQuality(mesh){
  const vertices=Array.isArray(mesh?.vertices)?mesh.vertices:[];
  const faces=Array.isArray(mesh?.faces)?mesh.faces:[];
  let nonFiniteVertices=0;
  const validVertices=vertices.map((vertex)=>{const valid=finiteVec(vertex);if(!valid)nonFiniteVertices++;return valid;});
  const mins=[Infinity,Infinity,Infinity],maxs=[-Infinity,-Infinity,-Infinity];
  vertices.forEach((vertex,index)=>{
    if(!validVertices[index])return;
    for(let axis=0;axis<3;axis++){mins[axis]=Math.min(mins[axis],vertex[axis]);maxs[axis]=Math.max(maxs[axis],vertex[axis]);}
  });
  const bounds=vertices.length&&nonFiniteVertices<vertices.length
    ?{min:mins,max:maxs,dimensions:maxs.map((v,i)=>Number((v-mins[i]).toFixed(6)))}
    :null;
  const edges=new Map(),faceKeys=new Set();
  let invalidFaces=0,degenerateFaces=0,duplicateFaces=0,triangles=0,surfaceArea=0,signedVolume=0;
  for(const face of faces){
    if(!Array.isArray(face)||face.length<3||face.some(index=>!Number.isInteger(index)||index<1||index>vertices.length||!validVertices[index-1])){
      invalidFaces++;continue;
    }
    const canonical=[...face].sort((a,b)=>a-b).join(":");
    if(faceKeys.has(canonical))duplicateFaces++;else faceKeys.add(canonical);
    let area=0;
    const first=vertices[face[0]-1];
    for(let i=1;i<face.length-1;i++){
      const b=vertices[face[i]-1],c=vertices[face[i+1]-1];
      const normal=cross(sub(b,first),sub(c,first));
      const triangleArea=Math.hypot(...normal)*0.5;
      area+=triangleArea;
      signedVolume+=dot(first,cross(b,c))/6;
      triangles++;
    }
    surfaceArea+=area;
    if(area<1e-12)degenerateFaces++;
    for(let i=0;i<face.length;i++){
      const a=face[i],b=face[(i+1)%face.length];
      const low=Math.min(a,b),high=Math.max(a,b),key=low+":"+high;
      let entry=edges.get(key);
      if(!entry){entry={count:0,forward:0,reverse:0};edges.set(key,entry);}
      entry.count++;
      if(a===low)entry.forward++;else entry.reverse++;
    }
  }
  let boundaryEdges=0,nonManifoldEdges=0,inconsistentWindingEdges=0;
  for(const edge of edges.values()){
    if(edge.count===1)boundaryEdges++;
    if(edge.count>2)nonManifoldEdges++;
    if(edge.count===2&&(edge.forward!==1||edge.reverse!==1))inconsistentWindingEdges++;
  }
  const closedManifold=faces.length>0&&invalidFaces===0&&nonFiniteVertices===0&&degenerateFaces===0&&duplicateFaces===0&&boundaryEdges===0&&nonManifoldEdges===0&&inconsistentWindingEdges===0;
  const warnings=[];
  if(nonFiniteVertices)warnings.push(nonFiniteVertices+" non-finite vertex coordinate(s).");
  if(invalidFaces)warnings.push(invalidFaces+" face(s) contain invalid indices or invalid vertices.");
  if(degenerateFaces)warnings.push(degenerateFaces+" zero-area or degenerate face(s).");
  if(duplicateFaces)warnings.push(duplicateFaces+" duplicate face(s).");
  if(boundaryEdges)warnings.push(boundaryEdges+" boundary edge(s); the surface is open.");
  if(nonManifoldEdges)warnings.push(nonManifoldEdges+" non-manifold edge(s) shared by more than two faces.");
  if(inconsistentWindingEdges)warnings.push(inconsistentWindingEdges+" edge(s) have inconsistent adjacent-face winding.");
  if(!faces.length)warnings.push("The mesh has no faces.");
  return {
    vertices:vertices.length,faces:faces.length,triangles,
    surfaceArea:Number(surfaceArea.toFixed(6)),
    bounds,
    topology:{edges:edges.size,boundaryEdges,nonManifoldEdges,inconsistentWindingEdges,closedManifold},
    integrity:{nonFiniteVertices,invalidFaces,degenerateFaces,duplicateFaces},
    volume:closedManifold?Number(Math.abs(signedVolume).toFixed(6)):null,
    warnings
  };
}

export function analyzeModelQuality(parts){
  const reports=(parts||[]).map((part)=>{
    const mesh=part.mesh||{vertices:[],faces:[]};
    return {name:part.name||part.primitive||"unnamed",...analyzeMeshQuality(mesh)};
  });
  const total={parts:reports.length,vertices:0,faces:0,triangles:0,boundaryEdges:0,nonManifoldEdges:0,degenerateFaces:0,invalidFaces:0,duplicateFaces:0};
  for(const report of reports){
    total.vertices+=report.vertices;total.faces+=report.faces;total.triangles+=report.triangles;
    total.boundaryEdges+=report.topology.boundaryEdges;total.nonManifoldEdges+=report.topology.nonManifoldEdges;
    total.degenerateFaces+=report.integrity.degenerateFaces;total.invalidFaces+=report.integrity.invalidFaces;
    total.duplicateFaces+=report.integrity.duplicateFaces;
  }
  return {summary:total,parts:reports};
}
