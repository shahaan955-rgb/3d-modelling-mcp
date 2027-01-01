const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const hexRgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const views=[
  {name:"ISOMETRIC",project:([x,y,z])=>({x:(x-z)*0.8660254,y:(x+z)*0.5-y*1.15,d:x+y+z}),light:unit([0.4,0.8,0.5])},
  {name:"FRONT",project:([x,y,z])=>({x,y:-y,d:z}),light:unit([0.2,0.5,1])},
  {name:"SIDE",project:([x,y,z])=>({x:z,y:-y,d:x}),light:unit([1,0.5,0.2])},
  {name:"TOP",project:([x,y,z])=>({x,y:-z,d:y}),light:unit([0.2,1,0.3])}
];
function esc(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));}
export function renderDetailedPreview(parts,title,getMesh,transformPoint){
  const records=[],worldPoints=[];
  let sourceFaces=0,faceCursor=0;
  const allParts=parts.map(part=>({part,mesh:getMesh(part),color:hexRgb(/^#[0-9a-fA-F]{6}$/.test(part.color||"")?part.color:"#9aa4b2")}));
  for(const entry of allParts){
    const {part,mesh,color}=entry;
    for(const vertex of mesh.vertices)worldPoints.push(transformPoint(vertex,part));
    sourceFaces+=mesh.faces.length;
  }
  const previewStride=Math.max(1,Math.ceil(sourceFaces/8000));
  for(const entry of allParts){
    const {part,mesh,color}=entry;
    for(const face of mesh.faces){
      const cursor=faceCursor++;
      if(face.length<3 || cursor%previewStride!==0)continue;
      const points=face.map(index=>transformPoint(mesh.vertices[index-1],part));
      const n=unit(cross(sub(points[1],points[0]),sub(points[2],points[0])));
      records.push({points,color,n});
    }
  }
  const W=1800,H=1800,pw=870,ph=850,margin=30;
  const panel=(view,index)=>{
    const col=index%2,row=Math.floor(index/2),x0=margin+col*(pw+30),y0=margin+row*(ph+30);
    const projected=records.map(f=>({...f,p:f.points.map(view.project)}));
    const all=worldPoints.map(view.project);
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const point of all){minX=Math.min(minX,point.x);maxX=Math.max(maxX,point.x);minY=Math.min(minY,point.y);maxY=Math.max(maxY,point.y);}
    const spanX=Math.max(0.001,maxX-minX),spanY=Math.max(0.001,maxY-minY);
    const scale=Math.min((pw-100)/spanX,(ph-145)/spanY),ox=x0+pw/2-(minX+maxX)*scale/2,oy=y0+ph/2+20-(minY+maxY)*scale/2;
    const chosen=projected.sort((a,b)=>a.p.reduce((s,p)=>s+p.d,0)-b.p.reduce((s,p)=>s+p.d,0));
    const polys=chosen.map(f=>{
      const diffuse=clamp(0.38+0.62*Math.max(0,Math.abs(f.n.reduce((s,v,i)=>s+v*view.light[i],0))),0.28,1);
      const fill="rgb("+f.color.map(v=>Math.round(v*255*diffuse)).join(",")+")";
      const points=f.p.map(p=>(ox+p.x*scale).toFixed(1)+","+(oy+p.y*scale).toFixed(1)).join(" ");
      return '<polygon points="'+points+'" fill="'+fill+'" stroke="#15202b" stroke-opacity=".56" stroke-width="1.05" stroke-linejoin="round"/>';
    }).join("");
    return '<g><rect x="'+x0+'" y="'+y0+'" width="'+pw+'" height="'+ph+'" rx="24" fill="#f7f9fc" stroke="#cbd5e1" stroke-width="2"/><text x="'+(x0+28)+'" y="'+(y0+48)+'" font-family="Arial,sans-serif" font-size="23" font-weight="700" letter-spacing="2" fill="#253244">'+view.name+'</text><text x="'+(x0+pw-28)+'" y="'+(y0+46)+'" text-anchor="end" font-family="Arial,sans-serif" font-size="15" fill="#64748b">'+chosen.length.toLocaleString()+" of "+sourceFaces.toLocaleString()+" faces"+'</text><ellipse cx="'+(x0+pw/2)+'" cy="'+(y0+ph-62)+'" rx="'+Math.min(pw*.28,Math.max(30,spanX*scale*.27)).toFixed(1)+'" ry="13" fill="#64748b" opacity=".13"/>'+polys+'</g>';
  };
  const panels=views.map(panel).join("");
  const titleSafe=esc(title).slice(0,96);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#dce6f1"/><stop offset="1" stop-color="#b9c8d8"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/><text x="40" y="42" font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#162234">'+titleSafe+'</text><text x="1760" y="42" text-anchor="end" font-family="Arial,sans-serif" font-size="16" fill="#334155">'+parts.length+' components · '+records.length.toLocaleString()+' source faces</text>'+panels+'</svg>';
}
