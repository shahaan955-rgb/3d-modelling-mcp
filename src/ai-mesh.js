const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const mul = (a, s) => [a[0]*s, a[1]*s, a[2]*s];
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const unit = (v) => { const l=Math.hypot(...v)||1; return v.map(x=>x/l); };

function icoSphere(radius, subdivisions) {
  const t=(1+Math.sqrt(5))/2;
  const vertices=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
  let faces=[[1,12,6],[1,6,2],[1,2,8],[1,8,11],[1,11,12],[2,6,10],[6,12,5],[12,11,3],[11,8,7],[8,2,9],[4,10,5],[4,5,3],[4,3,7],[4,7,9],[4,9,10],[5,10,6],[3,5,12],[7,3,11],[9,7,8],[10,9,2]];
  const addVertex=(p)=>{vertices.push(p);return vertices.length;};
  for(let level=0;level<subdivisions;level++){
    const cache=new Map(),next=[];
    const mid=(a,b)=>{
      const key=[Math.min(a,b),Math.max(a,b)].join(":");
      if(cache.has(key))return cache.get(key);
      const p=unit(vertices[a-1].map((v,i)=>(v+vertices[b-1][i])/2));
      const id=addVertex(p);cache.set(key,id);return id;
    };
    for(const [a,b,c] of faces){const ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}
    faces=next;
  }
  return {vertices:vertices.map(p=>mul(unit(p),radius)),faces};
}

export function createSculptMesh(base="sphere", detail="medium") {
  const levels={low:2,medium:3,high:4};
  const mesh=icoSphere(1,levels[detail]??3);
  for(const p of mesh.vertices){
    const y=p[1];
    if(base==="head"){
      const jaw=0.78+0.22*clamp((y+0.85)/1.1,0,1);
      p[0]*=0.82*jaw;p[1]*=1.2;p[2]*=0.9;
    } else if(base==="torso"){
      const shoulder=0.82+0.22*clamp((y+0.1)/1.1,0,1);
      const waist=1-0.18*Math.exp(-Math.pow(y*2,2));
      p[0]*=0.72*shoulder*waist;p[1]*=1.45;p[2]*=0.43;
    } else if(base==="blob" || base==="stone"){
      const wave=1+0.075*Math.sin(p[0]*7+0.4)*Math.sin(p[1]*6-0.2)*Math.sin(p[2]*8);
      p[0]*=wave;p[1]*=wave;p[2]*=wave;
    } else if(base==="cube"){
      for(let i=0;i<3;i++)p[i]=Math.tanh(p[i]*1.7)/Math.tanh(1.7);
    } else if(base!=="sphere"){
      throw new Error("Unsupported sculpt base: "+base);
    }
  }
  return mesh;
}

function adjacencyFor(mesh) {
  const neighbors=mesh.vertices.map(()=>new Set());
  for(const face of mesh.faces){
    for(let i=0;i<face.length;i++){
      const a=face[i]-1,b=face[(i+1)%face.length]-1;
      neighbors[a].add(b);neighbors[b].add(a);
    }
  }
  return neighbors.map(s=>Array.from(s));
}

export function computeVertexNormals(mesh) {
  const normals=mesh.vertices.map(()=>[0,0,0]);
  const center=mesh.vertices.reduce((sum,p)=>add(sum,p),[0,0,0]).map(v=>v/mesh.vertices.length);
  for(const face of mesh.faces){
    if(face.length<3)continue;
    const a=mesh.vertices[face[0]-1],b=mesh.vertices[face[1]-1],c=mesh.vertices[face[2]-1];
    let n=cross(sub(b,a),sub(c,a));
    const centroid=face.reduce((sum,index)=>add(sum,mesh.vertices[index-1]),[0,0,0]).map(v=>v/face.length);
    if(dot(n,sub(centroid,center))<0)n=mul(n,-1);
    for(const index of face)normals[index-1]=add(normals[index-1],n);
  }
  return normals.map(unit);
}

function mirroredStroke(stroke, axis) {
  const copy={...stroke,center:[...stroke.center],direction:stroke.direction?[...stroke.direction]:undefined};
  const i=axis==="x"?0:axis==="y"?1:2;
  copy.center[i]*=-1;
  if(copy.direction)copy.direction[i]*=-1;
  return copy;
}

export function sculptMesh(inputMesh, strokes=[], symmetry="x") {
  const mesh={vertices:inputMesh.vertices.map(p=>[...p]),faces:inputMesh.faces.map(f=>[...f])};
  const neighbors=adjacencyFor(mesh);
  for(const raw of strokes){
    const stroke={radius:0.35,strength:0.2,center:[0,0,0],...raw};
    const allowedBrushes=new Set(["clay","draw","inflate","move","pull","smooth","flatten","crease","pinch"]);
    if(!allowedBrushes.has(stroke.brush))throw new Error("Unsupported sculpt brush: "+stroke.brush);
    const passes=[stroke];
    if(symmetry!=="none" && Math.abs(stroke.center[symmetry==="x"?0:symmetry==="y"?1:2])>1e-6)passes.push(mirroredStroke(stroke,symmetry));
    for(const s of passes){
      const center=s.center||[0,0,0],radius=Math.max(0.001,Number(s.radius)||0.35);
      const strength=clamp(Number(s.strength)||0,-1.5,1.5);
      const direction=unit(s.direction||[0,0,1]);
      const normals=computeVertexNormals(mesh);
      const before=mesh.vertices.map(p=>[...p]);
      for(let i=0;i<mesh.vertices.length;i++){
        const p=before[i],delta=sub(p,center),distance=Math.hypot(...delta);
        if(distance>=radius)continue;
        const t=1-distance/radius,falloff=t*t*(3-2*t);
        const weight=falloff*Math.abs(strength);
        let next=p;
        switch(s.brush){
          case "clay":
          case "draw":
            next=add(p,mul(normals[i],strength*falloff));
            break;
          case "inflate":
            next=add(p,mul(unit(p),strength*falloff));
            break;
          case "move":
          case "pull":
            next=add(p,mul(direction,strength*falloff));
            break;
          case "smooth": {
            const list=neighbors[i];
            if(list.length){const average=list.reduce((sum,j)=>add(sum,before[j]),[0,0,0]).map(v=>v/list.length);next=add(mul(p,1-clamp(weight,0,1)),mul(average,clamp(weight,0,1)));}
            break;
          }
          case "flatten": {
            const signed=dot(delta,direction);
            next=sub(p,mul(direction,signed*clamp(weight,0,1)));
            break;
          }
          case "crease":
            next=add(p,mul(normals[i],-Math.abs(strength)*falloff));
            break;
          case "pinch": {
            const toward=sub(center,p);
            next=add(p,mul(unit(toward),Math.abs(strength)*falloff*0.35));
            break;
          }
          default:
            throw new Error("Unsupported sculpt brush: "+s.brush);
        }
        mesh.vertices[i]=next;
      }
    }
  }
  return mesh;
}

export function meshQuality(mesh) {
  const vertices=mesh.vertices.length,faces=mesh.faces.length;
  let degenerateFaces=0,triangleEstimate=0;
  for(const face of mesh.faces){
    triangleEstimate+=Math.max(0,face.length-2);
    if(face.length<3 || new Set(face).size<3)degenerateFaces++;
  }
  const mins=[0,1,2].map(axis=>Math.min(...mesh.vertices.map(p=>p[axis])));
  const maxs=[0,1,2].map(axis=>Math.max(...mesh.vertices.map(p=>p[axis])));
  return {vertices,faces,triangles:triangleEstimate,degenerateFaces,bounds:{min:mins,max:maxs},dimensions:maxs.map((v,i)=>Number((v-mins[i]).toFixed(4)))};
}
