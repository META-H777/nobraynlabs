const {readGLB,M,Q}=require('./glb.js');
const g=readGLB(__dirname+'/main-webxr-left.glb');const N=g.nodes;
const ID={};N.forEach((n,i)=>ID[n.name]=i);const J=g.skin.joints;// skin index -> node
const W0=N.map(n=>M.trs(n.translation||[0,0,0],n.rotation||[0,0,0,1],n.scale||[1,1,1]));
const T=nm=>N[ID[nm]].translation,w=T('wrist'),sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dt=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],nz=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);},cr=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const X=nz(sub(T('middle-finger-phalanx-proximal'),w)),t0=sub(T('index-finger-phalanx-proximal'),T('pinky-finger-phalanx-proximal')),Y=nz(sub(t0,X.map(v=>v*dt(t0,X)))),Zc=cr(X,Y);
const SC=+process.env.SC||10.5;
const toC=p=>{const d=sub(p,w);return [dt(d,X)*SC,dt(d,Y)*SC,dt(d,Zc)*SC];};
module.exports={g,N,ID,J,W0,toC,M,Q,SC,X,Y,Zc,w};
if(require.main===module){
 const f=nm=>toC(T(nm)).map(v=>v.toFixed(2)).join(',');
 ['thumb-metacarpal','thumb-phalanx-proximal','thumb-tip','index-finger-phalanx-proximal','index-finger-tip','middle-finger-tip','pinky-finger-phalanx-proximal','pinky-finger-tip'].forEach(n=>console.log(n,f(n)));
 const P=g.pos.map(toC);const sl=P.filter(p=>p[0]>.3&&p[0]<.8&&Math.abs(p[1])<.2).map(p=>p[2]);console.log('palm slab z',Math.min(...sl).toFixed(2),Math.max(...sl).toFixed(2));
 // which side is palm? thenar bulge: vertices near thumb base
 const th=P.filter(p=>p[0]>.1&&p[0]<.4&&p[1]>.25);console.log('thenar z mean',(th.reduce((a,p)=>a+p[2],0)/th.length).toFixed(2));
}
