{
const $=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);
/* ---------- 絵の具 ---------- */
const PIG=[
 ['しろ','Titanium White','#f6f4ef'],['ライトヌード','Light Nude','#e7ddd2'],['レモンイエロー','Lemon Yellow','#f5e13a'],
 ['シトロン','Citron','#d8d65a'],['カドミウムイエロー','Cadmium Yellow','#f7b500'],['イエローオーカー','Yellow Ochre','#c99a3a'],
 ['オレンジ','Orange','#f26a1b'],['シノピア','Sinopia','#d8432a'],['カドミウムレッド','Cadmium Red','#d11f26'],
 ['クリムゾン','Crimson','#a8123a'],['ディープルビー','Deep Ruby','#8a0b36'],['ライトクリムゾン','Light Crimson','#e8679b'],
 ['ピーチ','Peach','#f4b28f'],['マゼンタ','Magenta','#c2187a'],['ラベンダー','Lavender','#b6a2d9'],
 ['マキシマムパープル','Maximum Purple','#6a2c8e'],['ウルトラマリン','Ultramarine','#263c9e'],['ミディアムサファイア','Medium Sapphire','#2f5ec0'],
 ['スティールブルー','Steel Blue','#4b8fd6'],['セルリアン','Cerulean','#22a0d8'],['フタロブルー','Phthalo Blue','#0f3a6b'],
 ['ターコイズ','Turquoise','#16a7a0'],['ミント','Mint','#8fd3b5'],['フタログリーン','Phthalo Green','#0b6b4e'],
 ['サップグリーン','Sap Green','#4f7a2a'],['バーントシエナ','Burnt Sienna','#a0522d'],['バーントアンバー','Burnt Umber','#6b3e1e'],
 ['ローアンバー','Raw Umber','#7a5b3a'],['ペインズグレー','Payne\'s Grey','#3c4752'],['ブラック','Ivory Black','#1e1e1e']
];
// かくれる力(散乱 S)。しろは強く、すきとおった絵の具は弱い
const SC=i=>i===0?2.5:i===1?1.6:[2,3,4,5,6,7,8,12,14,22,25,26,27].includes(i)?.6:[28,29].includes(i)?.45:.3;
const pigS=hex=>{const i=PIG.findIndex(p=>p[2]===hex);return i<0?.5:SC(i)};
// おだい(レシピ: [絵の具番号, こ数])
const ODAI=[
 ['セージグリーン',[[24,1],[0,2],[28,1]]],['みどり',[[2,2],[16,1]]],['オリーブ',[[4,2],[29,1]]],['テラコッタ',[[7,2],[26,1],[0,1]]],
 ['さくらいろ',[[8,1],[0,3]]],['ラベンダー',[[16,1],[13,1],[0,3]]],['そらいろ',[[19,1],[0,3]]],['ネイビー',[[16,2],[29,1]]],
 ['からしいろ',[[4,4],[26,1]]],['ミントグリーン',[[21,1],[2,1],[0,3]]],['あずきいろ',[[9,2],[26,1]]],['むらさき',[[13,1],[16,1]]],
 ['サーモンピンク',[[7,1],[0,2]]],['ももいろ',[[13,1],[0,2]]],['ココア',[[26,1],[0,2]]],['グレー',[[29,1],[0,3]]],['わかくさいろ',[[2,3],[19,1]]]
];
const DISTRACT=[0,2,4,8,13,16,19,24,26,29,7,9,21];
const SHAPES=[['maru','まる'],['heart','ハート'],['dia','ダイヤ'],['mix','いろいろ']];
const ICO={heart:'<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',maru:'<circle cx="12" cy="12" r="7.5"/>',
 dia:'<path d="M7 5h10l4 5-9 10L3 10z"/><path d="M3 10h18"/>',mix:'<circle cx="8" cy="9" r="4"/><path d="M14 13h7l-3.5 7z"/>'};

let S={mode:'free',n:3,shape:'maru',sound:true,slots:[[...PIG[10]],[...PIG[7]],[...PIG[26]],[...PIG[18]]],layout:null,odai:0,best:{},lv:'n',daily:{},palette:[]};
try{const o=JSON.parse(localStorage.getItem('enogu-maze2')||'null');if(o)S=Object.assign(S,o)}catch(e){}
// 前の版の記録には 新しい欄が無い。足りない物だけ足す (落とし穴の表「初期値は、保存があっても足す」)
if(!['e','n','h'].includes(S.lv))S.lv='n';if(!S.daily||typeof S.daily!=='object')S.daily={};if(!Array.isArray(S.palette))S.palette=[];if(!S.best)S.best={};
if(!['free','odai','daily'].includes(S.mode))S.mode='free';
const save=()=>{try{localStorage.setItem('enogu-maze2',JSON.stringify(S))}catch(e){}};

/* ---------- 色の計算(2定数 Kubelka-Munk) ---------- */
const s2l=c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4};
const l2s=c=>c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055;
const LUT=new Uint8ClampedArray(4096);for(let i=0;i<4096;i++)LUT[i]=Math.round(255*l2s(i/4095));
const toKS=r=>{r=Math.min(.985,Math.max(.025,r));return(1-r)*(1-r)/(2*r)};
const fromKS=k=>1+k-Math.sqrt(k*k+2*k);
const hexRGB=h=>[1,3,5].map(i=>parseInt(h.substr(i,2),16));
// [K_r,K_g,K_b,S] : K = (K/S)*S
const hexKS=h=>{const s=pigS(h);return[...hexRGB(h).map(c=>toKS(s2l(c))*s),s]};
const ksHex=k=>'#'+[0,1,2].map(c=>LUT[Math.min(4095,Math.round(fromKS(k[c]/k[3])*4095))].toString(16).padStart(2,'0')).join('');
function lab(hex){
  const [r,g,b]=hexRGB(hex).map(s2l);
  let x=(r*.4124+g*.3576+b*.1805)/.95047,y=r*.2126+g*.7152+b*.0722,z=(r*.0193+g*.1192+b*.9505)/1.08883;
  const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;x=f(x);y=f(y);z=f(z);
  return[116*y-16,500*(x-y),200*(y-z)];
}
const dE=(a,b)=>{const p=lab(a),q=lab(b);return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])};
const closeness=(a,b)=>Math.max(0,Math.min(100,Math.round(100-dE(a,b)*2)));
function recipeHex(r){const k=[0,0,0,0];for(const[i,u]of r){const q=hexKS(PIG[i][2]);for(let c=0;c<4;c++)k[c]+=q[c]*u}return ksHex(k)}

function colorName(hex){
  const [r,g,b]=hexRGB(hex).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2,d=mx-mn;
  const s=d===0?0:d/(1-Math.abs(2*l-1));let h=0;
  if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h=(h*60+360)%360}
  if(s<.13||d<.06){return l>.88?'しろ':l>.62?'あかるいはいいろ':l>.36?'はいいろ':l>.16?'こいはいいろ':'くろ'}
  let n;
  if(h<14||h>=345)n=l>.68?'ピンク':'あか';
  else if(h<40)n=l<.42?'ちゃいろ':'だいだい';
  else if(h<66)n=l<.38?'オリーブ':(l<.5&&s<.55?'こはくいろ':'きいろ');
  else if(h<95)n=l<.4?'オリーブ':'きみどり';
  else if(h<165)n='みどり';else if(h<195)n='あおみどり';else if(h<250)n=l>.7?'みずいろ':'あお';
  else if(h<285)n='むらさき';else n=l>.66?'ピンク':'あかむらさき';
  const pre=s<.3?'くすんだ ':l>.75?'うすい ':l<.22?'こい ':'';
  return pre+n;
}

/* ---------- キャンバス ---------- */
const stage=$('#stage'),cv=$('#paint'),ctx=cv.getContext('2d'),paper=$('#paper'),pctx=paper.getContext('2d');
let GW=0,GH=0,cell=1,A,K,img,data,R,OFF,LS,HB,RB,OFFC=new Map(),lastW=0;
let dirty=null;
const mark=(x0,y0,x1,y1)=>{if(!dirty)dirty=[x0,y0,x1,y1];else{dirty[0]=Math.min(dirty[0],x0);dirty[1]=Math.min(dirty[1],y0);dirty[2]=Math.max(dirty[2],x1);dirty[3]=Math.max(dirty[3],y1)}};

function setup(){
  const r=stage.getBoundingClientRect();if(r.width<10||r.height<10)return; // 大きさが 0 で渡ることがある (落とし穴の表)
  lastW=r.width;
  GW=Math.max(180,Math.min(300,Math.round(r.width/1.6)));cell=r.width/GW;GH=Math.round(r.height/cell);
  cv.width=GW;cv.height=GH;
  A=new Float32Array(GW*GH);K=new Float32Array(GW*GH*4);
  img=ctx.createImageData(GW,GH);data=img.data;
  R=Math.max(7,Math.min(16,Math.round(22/cell)));
  OFF=[];for(let dy=-R;dy<=R;dy++)for(let dx=-R;dx<=R;dx++){const d=Math.hypot(dx,dy);if(d<=R)OFF.push(dx,dy,Math.pow(1-(d/(R+.5))**2,.8))}
  buildBlade();
  const dpr=Math.min(2,devicePixelRatio||1);paper.width=r.width*dpr;paper.height=r.height*dpr;
  const pw=paper.width,ph=paper.height,vg=pctx.createRadialGradient(pw/2,ph*.45,Math.min(pw,ph)*.25,pw/2,ph*.45,Math.hypot(pw,ph)*.6);
  vg.addColorStop(0,'rgba(60,50,40,0)');vg.addColorStop(1,'rgba(60,50,40,.10)');pctx.clearRect(0,0,pw,ph);pctx.fillStyle=vg;pctx.fillRect(0,0,pw,ph);
  for(const kn of knives.values())kn.el&&kn.el.remove();
  knives.clear();
  if(gl)glSetup(r.width*dpr,r.height*dpr);
}
function addPaint(gi,v,k){const a0=A[gi],na=a0+v,g4=gi*4;for(let c=0;c<4;c++)K[g4+c]=(K[g4+c]*a0+k[c]*v)/na;A[gi]=na}

/* ---------- かたまりを置く ---------- */
function inShape(s,u,v){
  if(Math.abs(u)>1||Math.abs(v)>1)return false;
  if(s==='maru')return u*u+v*v<=1;
  if(s==='heart'){const x=u*1.15,y=-v*1.2+.15,q=x*x+y*y-1;return q*q*q-x*x*y*y*y<=0}
  if(v<-.5||v>.95)return false;
  return v<-.1?Math.abs(u)<=.62+(v+.5)/.4*.36:Math.abs(u)<=(.95-v)/1.05;
}
function placeBlob(b){
  const r=Math.max(6,Math.round(b.r*GW)),cx=Math.round(b.x*GW),cy=Math.round(b.y*GH),o=r+4,n=2*o+1,m=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)m[y*n+x]=inShape(b.shape,(x-o)/r,(y-o)/r)?1e6:0;
  for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){const i=y*n+x;if(m[i])m[i]=Math.min(m[i],m[i-1]+1,m[i-n]+1,m[i-n-1]+1.414,m[i-n+1]+1.414)}
  for(let y=n-2;y>0;y--)for(let x=n-2;x>0;x--){const i=y*n+x;if(m[i])m[i]=Math.min(m[i],m[i+1]+1,m[i+n]+1,m[i+n+1]+1.414,m[i+n-1]+1.414)}
  const D=r*.5,H=b.fixed?1:.88+Math.random()*.12,ks=hexKS(b.c);
  let h=new Float32Array(n*n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){const d=m[y*n+x];if(!d)continue;const u=(x-o)/r,v=(y-o)/r;
    h[y*n+x]=b.shape==='maru'?H*1.15*Math.sqrt(Math.max(0,1-u*u-v*v)):H*Math.sqrt(Math.min(1,d/D))*(.86+.14*Math.max(0,1-u*u-v*v))}
  for(let pass=0;pass<3;pass++){const t=new Float32Array(n*n);
    for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){const i=y*n+x;t[i]=(h[i]*4+h[i-1]+h[i+1]+h[i-n]+h[i+n])/8}h=t}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let v=h[y*n+x];if(v<.003)continue;if(!b.fixed)v+=(Math.random()-.5)*.006;
    const gx=cx+x-o,gy=cy+y-o;if(gx<0||gy<0||gx>=GW||gy>=GH)continue;addPaint(gy*GW+gx,v,ks);
  }
  mark(cx-o-6,cy-o-6,cx+o+6,cy+o+6);
  stamp(cx,cy,cx,cy,[1,0],r*1.25,1);
}
function makeLayout(scatter){
  const n=S.n,out=[],asp=GH/GW,pick=()=>S.shape==='mix'?['heart','maru','dia'][Math.random()*3|0]:S.shape;
  if(!scatter){
    const r=Math.min(.4/n,asp*.13);
    for(let i=0;i<n;i++)out.push({x:(i+.5)/n,y:.4,r,shape:pick(),i});
  }else{
    let tries=0;
    while(out.length<n&&tries++<500){
      const r=(n===4?.1:.12)*(.85+Math.random()*.3),x=r+.04+Math.random()*(1-2*r-.08),y=(r/asp)+.04+Math.random()*(1-2*r/asp-.08);
      if(out.every(o=>Math.hypot((o.x-x),(o.y-y)*asp)>(o.r+r)*1.05))out.push({x,y,r,shape:pick(),i:out.length});
    }
  }
  return out;
}
let placing=0,std0=0,revealed=false;
function clearBoard(){A.fill(0);K.fill(0);for(const kn of knives.values())kn.el&&kn.el.remove();knives.clear();clearDetail();mark(0,0,GW,GH);std0=0;revealed=false;placing++;mixVal=0;updateMeters(0)}
function place(scatter,keep){
  if(S.mode!=='free')return;
  if(!keep||!S.layout||S.layout.length!==S.n)S.layout=makeLayout(scatter);
  save();clearBoard();showRes();renderEq();
  const tok=placing;
  S.layout.forEach((b,k)=>setTimeout(()=>{if(tok!==placing)return;placeBlob({...b,c:S.slots[b.i][2]});thud(k)},150+k*170));
  setTimeout(()=>{if(tok===placing)std0=measure().std},250+S.n*170);
}

/* ---------- WebGL ---------- */
const glc=$('#gl');let gl=null,PM,PS,tA,tK,tD,fbD,DW=0,DH=0,needDraw=false,VAO;
const VSF=`#version 300 es
out vec2 vUv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2))*2.-1.;vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0,1);}`;
const FSM=`#version 300 es
precision highp float;in vec2 vUv;out vec4 o;
uniform sampler2D uA,uK,uD;uniform vec2 uGrid,uRes,uSh;uniform float uCell,uDet;
float H(vec2 uv){vec2 t=uv*uGrid-.5,i=floor(t),f=t-i,f2=f*f,f3=f2*f;
 vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.;
 vec2 g0=w0+w1,g1=w2+w3,p0=(i-.5+w1/g0)/uGrid,p1=(i+1.5+w3/g1)/uGrid;
 return g0.y*(g0.x*texture(uA,p0).r+g1.x*texture(uA,vec2(p1.x,p0.y)).r)+g1.y*(g0.x*texture(uA,vec2(p0.x,p1.y)).r+g1.x*texture(uA,p1).r);}
vec3 srgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
 vec2 px=1./uRes;
 float a=H(vUv),as=H(vUv+uSh),sh=clamp((as-a)*1.3,0.,.28),al=smoothstep(.004,.06,a);
 if(al<.002){o=vec4(vec3(.235*sh),sh);return;}
 float ax=H(vUv+vec2(px.x,0.)),ay=H(vUv+vec2(0.,px.y));
 vec2 dv=vec2(vUv.x,1.-vUv.y);
 float d=texture(uD,dv).r,dx=texture(uD,dv+vec2(px.x,0.)).r,dy=texture(uD,dv-vec2(0.,px.y)).r;
 float th=clamp(a*2.5,0.,1.);
 vec2 g=vec2(ax-a,ay-a)*uCell*14.+vec2(dx-d,dy-d)*uDet*th;
 vec3 n=normalize(vec3(-g,1.)),LL=vec3(-.45,-.55,.7),HH=normalize(LL+vec3(0,0,1));
 float dif=max(dot(n,LL),0.),sp=max(dot(n,HH),0.);
 vec4 k=texture(uK,vUv);vec3 ks=max(k.rgb,0.)/max(k.a,1e-4);
 vec3 r=1.+ks-sqrt(ks*ks+2.*ks);
 float spec=(pow(sp,48.)*.9+pow(sp,8.)*.05)*th;
 vec3 c=srgb(r*(.56+.63*dif))+spec;
 o=vec4(c*al+vec3(.235*sh)*(1.-al),al+sh*(1.-al));
}`;
const VSS=`#version 300 es
uniform vec4 uRect;uniform vec2 uDRes;out vec2 vP;
void main(){vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));vP=mix(uRect.xy,uRect.zw,c);gl_Position=vec4(vP.x/uDRes.x*2.-1.,1.-vP.y/uDRes.y*2.,0,1);}`;
const FSS=`#version 300 es
precision highp float;in vec2 vP;out vec4 o;
uniform vec2 uP0,uP1,uDir;uniform float uW,uMode;uniform vec3 uSeed,uF;
void main(){
 vec2 d=uP1-uP0,q=vP-uP0;float L2=dot(d,d),h=L2>1e-4?clamp(dot(q,d)/L2,0.,1.):0.,dist=length(q-d*h)/uW;
 if(uMode>.5){o=vec4(.5,.5,.5,1.-smoothstep(.8,1.,dist));return;}
 vec2 n=vec2(-uDir.y,uDir.x);float ac=dot(vP-uP1,n);
 float s=sin(ac*uF.x+uSeed.x)*.55+sin(ac*uF.y+uSeed.y)*.3+sin(ac*uF.z+uSeed.z)*.15;
 float x=clamp(ac/uW,-1.,1.),v=.5+.42*s*(.55+.45*(1.-x*x));
 float cover=1.-smoothstep(.72,1.,dist),rim=exp(-pow((dist-1.04)*5.,2.));
 float val=mix(.9,v,cover/(cover+rim*.8+1e-4));
 o=vec4(val,val,val,clamp(max(cover*.85,rim*.45),0.,1.));
}`;
function glProg(vs,fs){const p=gl.createProgram();for(const[t,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const sh=gl.createShader(t);gl.shaderSource(sh,src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(sh);gl.attachShader(p,sh)}
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw gl.getProgramInfoLog(p);
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const nm=gl.getActiveUniform(p,i).name;u[nm]=gl.getUniformLocation(p,nm)}
  return{p,u}}
try{gl=glc.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false});
  if(gl){PM=glProg(VSF,FSM);PS=glProg(VSS,FSS);VAO=gl.createVertexArray()}}catch(e){console.warn(e);gl=null}
function glTex(ifmt,fmt,ty,w,h){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,ifmt,w,h,0,fmt,ty,null);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t}
function glSetup(w,h){
  glc.width=DW=Math.round(w);glc.height=DH=Math.round(h);
  for(const t of[tA,tK,tD])t&&gl.deleteTexture(t);fbD&&gl.deleteFramebuffer(fbD);
  tA=glTex(gl.R16F,gl.RED,gl.FLOAT,GW,GH);tK=glTex(gl.RGBA16F,gl.RGBA,gl.FLOAT,GW,GH);tD=glTex(gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,DW,DH);
  fbD=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbD);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tD,0);
  clearDetail();
}
function clearDetail(){if(!gl||!fbD)return;gl.bindFramebuffer(gl.FRAMEBUFFER,fbD);gl.viewport(0,0,DW,DH);gl.clearColor(.5,.5,.5,1);gl.clear(gl.COLOR_BUFFER_BIT);gl.bindFramebuffer(gl.FRAMEBUFFER,null);needDraw=true}
function glUpload(){
  if(!dirty)return;const y0=Math.max(0,dirty[1]|0),y1=Math.min(GH-1,dirty[3]|0);dirty=null;if(y1<y0)return;
  gl.bindTexture(gl.TEXTURE_2D,tA);gl.texSubImage2D(gl.TEXTURE_2D,0,0,y0,GW,y1-y0+1,gl.RED,gl.FLOAT,A.subarray(y0*GW,(y1+1)*GW));
  gl.bindTexture(gl.TEXTURE_2D,tK);gl.texSubImage2D(gl.TEXTURE_2D,0,0,y0,GW,y1-y0+1,gl.RGBA,gl.FLOAT,K.subarray(y0*GW*4,(y1+1)*GW*4));
  needDraw=true;
}
const DET=2.2;
function glDraw(){
  needDraw=false;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,DW,DH);gl.disable(gl.BLEND);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(PM.p);gl.bindVertexArray(VAO);
  [tA,tK,tD].forEach((t,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t)});
  const u=PM.u;gl.uniform1i(u.uA,0);gl.uniform1i(u.uK,1);gl.uniform1i(u.uD,2);
  gl.uniform2f(u.uGrid,GW,GH);gl.uniform2f(u.uRes,DW,DH);gl.uniform2f(u.uSh,-2/GW,-3/GH);
  gl.uniform1f(u.uCell,DW/GW);gl.uniform1f(u.uDet,DET);
  gl.drawArrays(gl.TRIANGLES,0,3);
}
// ナイフのすじ(座標はセル単位)
function stamp(x0,y0,x1,y1,dir,w,mode,seed,f){
  if(!gl||!fbD)return;const s=DW/GW,a=[x0*s,y0*s],b=[x1*s,y1*s],W=w*s,m=W*1.4;
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbD);gl.viewport(0,0,DW,DH);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(PS.p);gl.bindVertexArray(VAO);const u=PS.u;
  gl.uniform4f(u.uRect,Math.min(a[0],b[0])-m,Math.min(a[1],b[1])-m,Math.max(a[0],b[0])+m,Math.max(a[1],b[1])+m);
  gl.uniform2f(u.uDRes,DW,DH);gl.uniform2f(u.uP0,a[0],a[1]);gl.uniform2f(u.uP1,b[0],b[1]);gl.uniform2f(u.uDir,dir[0],dir[1]);
  gl.uniform1f(u.uW,W);gl.uniform1f(u.uMode,mode);
  if(seed){gl.uniform3f(u.uSeed,seed[0],seed[1],seed[2]);gl.uniform3f(u.uF,f[0]/s,f[1]/s,f[2]/s)}
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);needDraw=true;
}

/* ---------- 描画 ---------- */
const LX=-.45,LY=-.55,LZ=.70,HN=Math.hypot(LX,LY,LZ+1),HX=LX/HN,HY=LY/HN,HZ=(LZ+1)/HN,SL=7;
function render(){
  if(gl){glUpload();if(needDraw)glDraw();return}
  if(!dirty)return;
  const x0=Math.max(0,dirty[0]|0),y0=Math.max(0,dirty[1]|0),x1=Math.min(GW-1,dirty[2]|0),y1=Math.min(GH-1,dirty[3]|0);dirty=null;
  if(x1<x0||y1<y0)return;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const i=y*GW+x,p=i*4,a=A[i];
    const xs=x-2,ys=y-3,as=(xs>=0&&ys>=0)?A[ys*GW+xs]:0;
    let sh=(as-a)*1.3;sh=sh<0?0:sh>.28?.28:sh;
    if(a<.004){if(sh>.004){data[p]=data[p+1]=data[p+2]=60;data[p+3]=sh*255}else data[p+3]=0;continue}
    const gx=((x<GW-1?A[i+1]:a)-(x>0?A[i-1]:a))*SL,gy=((y<GH-1?A[i+GW]:a)-(y>0?A[i-GW]:a))*SL;
    const inv=1/Math.sqrt(gx*gx+gy*gy+1),nx=-gx*inv,ny=-gy*inv,nz=inv;
    let dif=nx*LX+ny*LY+nz*LZ;if(dif<0)dif=0;
    let sp=nx*HX+ny*HY+nz*HZ;if(sp<0)sp=0;
    const s2=sp*sp,s4=s2*s2,s8=s4*s4,s16=s8*s8,s48=s16*s16*s16;
    const al=a>=.07?1:(a-.004)/.066,thin=Math.min(1,a*4);
    const spec=(s48*.9+s8*.05)*thin*255,shade=.56+.63*dif;
    const k=i*4,iS=1/K[k+3],oa=al+sh*(1-al);
    for(let c=0;c<3;c++){
      const v=LUT[Math.min(4095,(fromKS(K[k+c]*iS)*shade*4095)|0)]+spec;
      data[p+c]=(v*al+60*sh*(1-al))/oa;
    }
    data[p+3]=oa*255;
  }
  ctx.putImageData(img,0,0,x0,y0,x1-x0+1,y1-y0+1);
}

/* ---------- ゆび(パレットナイフ) ---------- */
const knives=new Map();
let act=0,dist=0;
const PICK=.16,DEP=.11;
// 刃の形(しずく形)の当たり。指は刃のいちばん広いところ。u=刃先方向
const BW=t=>t<0?Math.max(0,1-.75*(t/2.5)**2):Math.max(0,1-t/8.6);
function buildBlade(){
  HB=R*.62;LS=[];OFFC.clear();const sp=.9;
  for(let u=-2.4*HB;u<=8.5*HB;u+=sp){const t=u/HB,hw=Math.max(.35,BW(t)*HB),K=Math.floor(hw/sp);
    const aw=t<0?.45+.55*(1+t/2.4):t>6?Math.max(.15,(8.6-t)/2.6):1;
    for(let k=-K;k<=K;k++){const v=k*sp,ac=Math.max(0,1-(v/(hw+sp*.5))**2);LS.push(u,v,Math.pow(ac,.8)*aw*.81)}}
  RB=Math.ceil(8.6*HB)+3;
}
function bladeOff(deg){
  const b=((Math.round(deg/4)%90)+90)%90;let o=OFFC.get(b);if(o)return o;
  const a=b*4*Math.PI/180,c=Math.cos(a),s=Math.sin(a);o=new Float32Array(LS.length);
  for(let i=0;i<LS.length;i+=3){const u=LS[i],v=LS[i+1];o[i]=Math.round(u*c-v*s);o[i+1]=Math.round(u*s+v*c);o[i+2]=LS[i+2]}
  OFFC.set(b,o);return o}
function newKnife(x,y){const n=LS.length/3;return{x,y,cx:Math.round(x),cy:Math.round(y),BA:new Float32Array(n),BK:new Float32Array(n*4)}}
function step(kn,cx,cy){
  const BA=kn.BA,BK=kn.BK;let moved=0,tw=0;const m=[0,0,0,0],c=[0,0,0,0];
  const OF=kn.off;
  for(let j=0,o=0;o<OF.length;j++,o+=3){
    const x=cx+OF[o],y=cy+OF[o+1];if(x<0||y<0||x>=GW||y>=GH)continue;
    const i=y*GW+x,ca=A[i],ka=BA[j];if(ca<1e-4&&ka<1e-4)continue;
    const w=OF[o+2],p=ca*PICK*w,d=ka*DEP*w,i4=i*4,j4=j*4;
    for(let q=0;q<4;q++)c[q]=K[i4+q];
    const rest=ca-p,nc=rest+d;
    if(nc>1e-6)for(let q=0;q<4;q++)K[i4+q]=(c[q]*rest+BK[j4+q]*d)/nc;
    A[i]=nc;
    const rk=ka-d,nk=rk+p;
    if(nk>1e-6)for(let q=0;q<4;q++)BK[j4+q]=(BK[j4+q]*rk+c[q]*p)/nk;
    BA[j]=nk;moved+=p+d;
    tw+=nk;for(let q=0;q<4;q++)m[q]+=BK[j4+q]*nk;
  }
  if(tw>1e-4){for(let q=0;q<4;q++)m[q]/=tw;
    for(let j=0;j<BA.length;j++)if(BA[j]>1e-4){const j4=j*4;for(let q=0;q<4;q++)BK[j4+q]+=(m[q]-BK[j4+q])*.012}}
  act+=moved;mark(cx-RB,cy-RB,cx+RB,cy+RB);
}
function moveKnife(kn,x,y){
  const dx=x-kn.x,dy=y-kn.y,d=Math.hypot(dx,dy),n=Math.ceil(d);dist+=d;
  for(let s=1;s<=n;s++){const cx=Math.round(kn.x+dx*s/n),cy=Math.round(kn.y+dy*s/n);if(cx!==kn.cx||cy!==kn.cy){kn.cx=cx;kn.cy=cy;step(kn,cx,cy)}}
  kn.x=x;kn.y=y;
}
let SPR=[];
function dropKnife(kn){
  if(SPR.sr!==R){SPR=[];const st=R/6;for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)SPR.push(Math.round(dx*st),Math.round(dy*st),Math.exp(-(dx*dx+dy*dy)/4.5));
    let t=0;for(let q=2;q<SPR.length;q+=3)t+=SPR[q];for(let q=2;q<SPR.length;q+=3)SPR[q]/=t;SPR.sr=R}
  const k=[0,0,0,0];
  const OF=kn.off;
  for(let j=0,o=0;o<OF.length;j++,o+=3){
    const ka=kn.BA[j];if(ka<1e-5)continue;for(let q=0;q<4;q++)k[q]=kn.BK[j*4+q];
    for(let q=0;q<SPR.length;q+=3){
      const x=Math.min(GW-1,Math.max(0,kn.cx+OF[o]+SPR[q])),y=Math.min(GH-1,Math.max(0,kn.cy+OF[o+1]+SPR[q+1]));
      addPaint(y*GW+x,ka*SPR[q+2],k);
    }
  }
  mark(kn.cx-RB-4,kn.cy-RB-4,kn.cx+RB+4,kn.cy+RB+4);
}
const toCell=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*GW,(e.clientY-r.top)/r.height*GH]};
const KIMG="data:image/webp;base64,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",KW=1300,KH=126,KPX=841,KPY=65,KBLADE=105;
function knifeEl(){const d=document.createElement('div');d.className='knife';const im=new Image();im.src=KIMG;im.draggable=false;d.appendChild(im);$('#knives').appendChild(d);
  const sc=R*cell*2*.62/KBLADE;Object.assign(im.style,{left:-KPX*sc+'px',top:-KPY*sc+'px',width:KW*sc+'px',height:KH*sc+'px'});
  requestAnimationFrame(()=>d.classList.add('on'));return d}
const KDEG=-128,STP=[-1,1.5,4,6.5];
function bladePts(kn){const a=(KDEG+kn.tilt)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return STP.map(t=>[kn.x+c*t*HB,kn.y+s*t*HB,Math.max(.3,BW(t))*HB*1.05])}
function placeKnifeEl(kn){kn.el.style.transform=`translate(${kn.x*cell}px,${kn.y*cell}px) rotate(${KDEG+kn.tilt}deg)`}
cv.addEventListener('pointerdown',e=>{
  e.preventDefault();initAudio();cv.setPointerCapture(e.pointerId);
  const[x,y]=toCell(e),kn=newKnife(x,y);
  kn.ang=Math.random()*Math.PI;kn.tilt=0;kn.off=bladeOff(KDEG);kn.sp=bladePts(kn);kn.lx=x;kn.ly=y;
  kn.seed=[Math.random()*6.28,Math.random()*6.28,Math.random()*6.28];
  const fb=.9+Math.random()*.3;kn.f=[6.28/(R*.8)*fb,6.28/(R*.36)*fb,6.28/(R*.16)*fb];
  kn.el=knifeEl();placeKnifeEl(kn);knives.set(e.pointerId,kn);$('#hint').style.opacity=0;
});
cv.addEventListener('pointermove',e=>{
  const kn=knives.get(e.pointerId);if(!kn)return;
  const evs=e.getCoalescedEvents?e.getCoalescedEvents():[e];
  for(const ev of (evs.length?evs:[e])){
    const[x,y]=toCell(ev),dx=x-kn.x,dy=y-kn.y,dd=Math.hypot(dx,dy);
    if(dd>.25){const t=Math.atan2(dy,dx);let df=t-kn.ang;df=((df%Math.PI)+Math.PI*1.5)%Math.PI-Math.PI/2;kn.ang+=df*Math.min(1,dd*.08)}
    kn.tilt+=(Math.max(-1,Math.min(1,dx/3))*22-kn.tilt)*.15;
    kn.off=bladeOff(KDEG+kn.tilt);moveKnife(kn,x,y);
    if(Math.hypot(x-kn.lx,y-kn.ly)>.35){kn.lx=x;kn.ly=y;
      const np=bladePts(kn),dir=[Math.cos(kn.ang),Math.sin(kn.ang)];
      np.forEach((p,i)=>stamp(kn.sp[i][0],kn.sp[i][1],p[0],p[1],dir,p[2],0,kn.seed,kn.f));kn.sp=np}
  }
  placeKnifeEl(kn);
});
const up=e=>{const kn=knives.get(e.pointerId);if(kn){dropKnife(kn);knives.delete(e.pointerId);const el=kn.el;el.classList.remove('on');setTimeout(()=>el.remove(),250)}};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);

/* ---------- まざりぐあい ---------- */
function measure(){
  let tw=0;const m=[0,0,0],smp=[];
  for(let y=1;y<GH;y+=3)for(let x=1;x<GW;x+=3){const i=y*GW+x,a=A[i];if(a<.04)continue;const w=Math.min(a,1),i4=i*4,iS=1/K[i4+3];
    const c0=Math.sqrt(fromKS(K[i4]*iS)),c1=Math.sqrt(fromKS(K[i4+1]*iS)),c2=Math.sqrt(fromKS(K[i4+2]*iS));
    smp.push(w,c0,c1,c2);tw+=w;m[0]+=c0*w;m[1]+=c1*w;m[2]+=c2*w}
  if(!tw)return{std:0};
  for(let c=0;c<3;c++)m[c]/=tw;let v=0;
  for(let s=0;s<smp.length;s+=4)v+=smp[s]*((smp[s+1]-m[0])**2+(smp[s+2]-m[1])**2+(smp[s+3]-m[2])**2);
  return{std:Math.sqrt(v/tw)};
}
function totalHex(){let a=0;const k=[0,0,0,0];for(let i=0;i<A.length;i++){const w=A[i];if(w<.01)continue;a+=w;for(let c=0;c<4;c++)k[c]+=K[i*4+c]*w}return a?ksHex(k):null}
let mixVal=0,mixPc=0;
function updateMeters(pc){if(!pc)mixPc=0;$('#bar').style.width=pc+'%';$('#pct').textContent=pc+'%'}
setInterval(()=>{
  if(!GW)return;
  if(S.mode!=='free')updateOdaiLive();
  if(!std0)return;const m=measure();
  mixVal=std0<.02?1:Math.max(0,Math.min(1,1-m.std/std0));
  const pc=Math.min(100,Math.round(mixVal/.9*100));mixPc=pc;updateMeters(pc);
  if(S.mode==='free'&&!revealed&&pc>=100){revealed=true;showRes();chime()}
},450);
function showRes(){
  const el=$('#res');if(!el)return;
  $('#bSave').classList.toggle('on',revealed);
  if(revealed){const h=totalHex()||'#cccccc';el.classList.add('on');el.querySelector('.dot').style.background=h;el.querySelector('.lab').textContent=colorName(h);
    $('#name').textContent=colorName(h)+'  '+h.toUpperCase();$('#name').style.opacity=1}
  else{el.classList.remove('on');el.querySelector('.dot').style.background='transparent';el.querySelector('.lab').textContent='';$('#name').style.opacity=0}
}
let toastT;
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),1500)}

/* ---------- じゆうモードの式 ---------- */
function renderEq(){
  const eq=$('#eq');eq.classList.toggle('four',S.n===4);
  let h='';for(let i=0;i<S.n;i++){const s=S.slots[i];
    h+=(i?'<span class="op">+</span>':'')+`<button class="slot" data-i="${i}"><span class="lab"${s[0].length>6?' style="font-size:10px"':''}>${s[0]}</span><span class="dot" style="background:${s[2]}"></span></button>`}
  h+='<span class="op">=</span><button class="slot" id="res"><span class="lab"></span><span class="dot">?</span></button>';
  eq.innerHTML=h;
  eq.querySelectorAll('.slot[data-i]').forEach(b=>b.onclick=()=>openSheet(+b.dataset.i));
  $('#res').onclick=()=>{initAudio();if(!revealed){revealed=true;showRes();chime()}else showRes()};
  if(revealed)showRes();
  $('#numL').textContent=S.n+'しょく';
  const sh=SHAPES.find(s=>s[0]===S.shape)||SHAPES[0];$('#shapeL').textContent=sh[1];$('#shapeIco').innerHTML=ICO[sh[0]];
  $$('.bSnd').forEach(b=>b.classList.toggle('off',!S.sound));
}
let editing=0;
function openSheet(i){
  editing=i;$('#sheetT').textContent=(i+1)+'ばんめの いろ';
  const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const mine=S.palette.length?'<h3 class="gh">じぶんの いろ</h3>'+S.palette.map((p,k)=>`<div class="pgw"><button class="pg mine${p.h===S.slots[i][2]?' sel':''}" data-m="${k}"><span class="dot" style="background:${p.h}"></span><span>${esc(p.n)}</span></button><button class="del" data-d="${k}" aria-label="けす">×</button></div>`).join('')+'<h3 class="gh">えのぐ</h3>':'';
  $('#grid').innerHTML=mine+PIG.map((p,k)=>`<button class="pg${p[2]===S.slots[i][2]?' sel':''}" data-k="${k}"><span class="dot" style="background:${p[2]}"></span><span>${p[0]}<small>${p[1]}</small></span></button>`).join('');
  $('#grid').querySelectorAll('.pg[data-k]').forEach(b=>b.onclick=()=>{setSlot([...PIG[+b.dataset.k]])});
  $('#grid').querySelectorAll('.pg[data-m]').forEach(b=>b.onclick=()=>{const p=S.palette[+b.dataset.m];setSlot([p.n,'Mine',p.h])});
  $('#grid').querySelectorAll('.del').forEach(b=>b.onclick=()=>{S.palette.splice(+b.dataset.d,1);save();toast('けしたよ');openSheet(i)});
  $('#cpick').value=S.slots[i][2];$('#sheet').classList.add('open');
}
function setSlot(p){S.slots[editing]=p;$('#sheet').classList.remove('open');place(false,true)}
$('#cpick').addEventListener('change',e=>{const h=e.target.value;setSlot([colorName(h),'Custom',h])});
$('#bClose').onclick=()=>$('#sheet').classList.remove('open');
$$('.sheet').forEach(s=>s.addEventListener('click',e=>{if(e.target===s)s.classList.remove('open')}));

$('#bRand').onclick=()=>{initAudio();const pool=[...PIG].sort(()=>Math.random()-.5);
  if(Math.random()<.5)S.n=Math.random()<.5?3:4;for(let i=0;i<4;i++)S.slots[i]=[...pool[i]];S.layout=null;place(true,false)};
$('#bNum').onclick=()=>{initAudio();S.n=S.n===3?4:3;S.layout=null;place(false,false)};
$('#bShape').onclick=()=>{initAudio();const k=SHAPES.findIndex(s=>s[0]===S.shape);S.shape=SHAPES[(k+1)%SHAPES.length][0];S.layout=null;place(false,false)};
$('#bAgain').onclick=()=>{initAudio();place(false,true)};
$$('.bSnd').forEach(b=>b.onclick=()=>{S.sound=!S.sound;save();renderEq();if(master)master.gain.value=S.sound?1:0});

/* ---------- おだいモード ---------- */
let OD={tubes:[],counts:{},target:'#888888'};
// むずかしさの段: やさしい = 絵の具が少ない / ふつう / むずかしい = 絵の具が多く、ちかさが できたまで かくれる
// どの段も 答えの絵の具は 必ず 入れるので、どれも 解ける
const LV={e:['やさしい',4],n:['ふつう',6],h:['むずかしい',8]};
const bestKey=(name,lv=S.lv)=>lv==='n'?name:name+'@'+lv;
const starOf=sc=>sc>=95?3:sc>=85?2:sc>=70?1:0;
function makeTubes(rec,n,rnd){
  const sh=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
  const set=rec.map(r=>r[0]);if(!set.includes(0))set.push(0);
  // まぎらわしい絵の具は 入っていない物から えらぶ (前は しろを 足したあとで しろが もう1本 まざることがあった)
  const pool=sh(DISTRACT.filter(i=>!set.includes(i)));
  while(set.length<n&&pool.length)set.push(pool.shift());
  return sh(set);
}
function startRound(name,rec,tubes,label){
  OD={tubes,counts:{},target:recipeHex(rec),drops:0,rec,name};
  $('#tgDot').style.background=OD.target;$('#tgName').textContent=name;$('#tgSmall').textContent=label;
  clearBoard();renderTubes();updateOdaiLive();
  $('#hint').textContent='えのぐを えらんで のせよう';$('#hint').style.opacity=1;
}
function startOdai(idx){
  S.odai=idx;save();
  const [name,rec]=ODAI[idx];
  startRound(name,rec,makeTubes(rec,LV[S.lv][1],Math.random),S.lv==='n'?'おだい':'おだい・'+LV[S.lv][0]);
}
/* ---------- 今日の一色 ---------- */
const dayKey=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function seedRng(str){let h=2166136261;for(const c of str)h=Math.imul(h^c.charCodeAt(0),16777619);
  return()=>{h=h+0x6D2B79F5|0;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}
// 日付から レシピを決める (答えから作るので 必ず 作れる)。明るすぎ・暗すぎ・絵の具 1 本と ほぼ同じ色は 引きなおす
function dailyRecipe(day){
  const r=seedRng('enogu-'+day);
  for(let t=0;t<300;t++){
    const k=r()<.55?2:3,pick=[];while(pick.length<k){const i=2+Math.floor(r()*28);if(!pick.includes(i))pick.push(i)}
    const rec=pick.map(i=>[i,1+Math.floor(r()*3)]);if(r()<.5)rec.push([0,1+Math.floor(r()*3)]);
    const h=recipeHex(rec),L=lab(h)[0];
    if(L<28||L>88||PIG.some(p=>closeness(h,p[2])>=80))continue;
    return rec;
  }
  return ODAI[0][1];
}
function startDaily(){
  const day=dayKey(),rec=dailyRecipe(day),[,m,d]=day.split('-');
  startRound('きょうの いろ',rec,makeTubes(rec,6,seedRng('tubes-'+day)),(+m)+'がつ'+(+d)+'にち');OD.day=day;
}
function dailyStreak(){let n=0;const d=new Date();if(!(S.daily[dayKey(d)]?.st>=1))d.setDate(d.getDate()-1);
  while(S.daily[dayKey(d)]?.st>=1){n++;d.setDate(d.getDate()-1)}return n}
/* ---------- おだい帳 ---------- */
function openBook(){
  const tot=ODAI.reduce((a,[n])=>a+starOf(S.best[bestKey(n)]||0),0);
  $('#lvSeg').querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.lv===S.lv));
  $('#bookSum').textContent=`★ ${tot} / ${ODAI.length*3}`;
  $('#bookList').innerHTML=ODAI.map(([n,rec],k)=>{const sc=S.best[bestKey(n)],st=starOf(sc||0);
    return `<button class="bk${k===S.odai?' sel':''}" data-k="${k}"><span class="dot" style="background:${recipeHex(rec)}"></span><b>${n}</b><span class="st">${'★'.repeat(st)}<i>${'★'.repeat(3-st)}</i></span><small>${sc==null?'まだ':sc+'%'}</small></button>`}).join('');
  $('#bookList').querySelectorAll('.bk').forEach(b=>b.onclick=()=>{$('#book').classList.remove('open');startOdai(+b.dataset.k)});
  $('#book').classList.add('open');
}
$('#lvSeg').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(S.lv===b.dataset.lv)return;S.lv=b.dataset.lv;save();openBook();startOdai(S.odai)});
$('#bBook').onclick=()=>{initAudio();openBook()};
$('#bBookClose').onclick=()=>$('#book').classList.remove('open');
function renderTubes(){
  $('#tubes').innerHTML=OD.tubes.map(i=>`<button class="tube" data-i="${i}"><em>${OD.counts[i]||''}</em><span class="dot" style="background:${PIG[i][2]}"></span><span>${PIG[i][0]}</span></button>`).join('');
  $$('.tube').forEach(b=>b.onclick=()=>dropDab(+b.dataset.i));
}
function dropDab(i){
  initAudio();
  if(OD.drops>=16){toast('もう いっぱいだよ');return}
  const asp=GH/GW,r=.1;let best=null,bs=1e9;
  for(let t=0;t<14;t++){const x=.2+Math.random()*.6,y=.18+Math.random()*.55;let s=0;
    for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const gx=Math.round(x*GW+dx*r*GW/3),gy=Math.round(y*GH+dy*r*GW/3);if(gx>=0&&gy>=0&&gx<GW&&gy<GH)s+=A[gy*GW+gx]}
    s+=Math.hypot(x-.5,(y-.45)*asp)*.8;if(s<bs){bs=s;best=[x,y]}}
  const[x,y]=best;
  placeBlob({x,y,r,shape:'maru',c:PIG[i][2],fixed:true});
  OD.counts[i]=(OD.counts[i]||0)+1;OD.drops++;renderTubes();thud(OD.drops%5);
  $('#hint').textContent='ゆびで まぜまぜ';
  setTimeout(()=>{std0=Math.max(std0,measure().std);updateOdaiLive()},60);
}
function updateOdaiLive(){
  const h=totalHex(),d=$('#nowDot');
  const hide=h&&OD.drops>1&&mixPc<60;
  const blind=S.mode==='odai'&&S.lv==='h'; // むずかしい: ちかさは できた まで かくすd.classList.toggle('q',!!hide);d.textContent=hide?'?':'';
  if(hide){d.style.background='transparent';d.classList.remove('has');$('#nowName').textContent='まぜると わかる';$('#closeBar').style.width='0';$('#closeP').textContent='?';return}
  if(!h){d.style.background='transparent';d.classList.remove('has');$('#nowName').textContent='—';$('#closeBar').style.width='0';$('#closeP').textContent='0%';return}
  const c=closeness(h,OD.target);
  d.style.background=h;d.classList.add('has');$('#nowName').textContent=colorName(h);
  $('#closeBar').style.width=blind?'0':c+'%';$('#closeP').textContent=blind?'?':c+'%';
}
const recipeText=list=>list.map(([i,u])=>`${PIG[i][0]} ×${u}`).join(' ＋ ');
$('#bDone').onclick=()=>{
  initAudio();const h=totalHex();
  if(!h){toast('えのぐを のせてね');return}
  if(OD.drops>1&&mixPc<80){toast('もっと まぜてね');return}
  const sc=closeness(h,OD.target),st=starOf(sc),rec=OD.rec,ans=rec.reduce((a,r)=>a+r[1],0);let extra;
  if(S.mode==='daily'){
    const o=S.daily[OD.day],better=!o||sc>o.sc||(sc===o.sc&&OD.drops<o.drops);
    if(better)S.daily[OD.day]={sc,drops:OD.drops,st};save();const b=S.daily[OD.day];
    extra=`${OD.drops}てき で つくった (こたえの れいは ${ans}てき)<br>きょうの さいこう ${b.sc}%・${b.drops}てき`+(dailyStreak()?`・れんぞく ${dailyStreak()}にち`:'');
  }else{
    const k=bestKey(OD.name),prev=S.best[k];S.best[k]=Math.max(prev||0,sc);save();
    extra=`${LV[S.lv][0]} の さいこう ${S.best[k]}%`+(prev!=null&&sc>prev?' (こうしん!)':'');
  }
  $('#rExtra').innerHTML=extra;
  $('#rT').style.background=OD.target;$('#rY').style.background=h;
  $('#rScore').innerHTML=sc+'<small>%</small>';
  $('#rStars').innerHTML='★'.repeat(st)+'<i>'+'★'.repeat(3-st)+'</i>';
  $('#rMsg').textContent=st===3?'ぴったり! めいじん!':st===2?'おしい! かなり ちかい!':st===1?'いい かんじ!':'もうすこし がんばろう';
  $('#rMine').textContent=recipeText(Object.entries(OD.counts).map(([i,u])=>[+i,u]));
  $('#rAns').textContent=recipeText(rec);
  $('#result').classList.add('open');if(st>=2)chime();
};
const restart=()=>S.mode==='daily'?startDaily():startOdai(S.odai);
$('#rRetry').onclick=()=>{$('#result').classList.remove('open');restart()};
const nextOdai=()=>{let n;do n=Math.random()*ODAI.length|0;while(n===S.odai&&ODAI.length>1);startOdai(n)};
$('#rNext').onclick=()=>{$('#result').classList.remove('open');if(S.mode==='daily')setMode('odai');else nextOdai()};
$('#bNext').onclick=()=>{initAudio();nextOdai()};
$('#bClear').onclick=()=>{initAudio();restart()};

function modeUI(m){
  document.body.classList.toggle('odai',m!=='free');document.body.classList.toggle('daily',m==='daily');
  $('#mFree').classList.toggle('on',m==='free');$('#mOdai').classList.toggle('on',m==='odai');$('#mDaily').classList.toggle('on',m==='daily');
  $('#rNext').textContent=m==='daily'?'おだいで あそぶ':'つぎのおだい';
}
function startMode(){if(S.mode==='odai')startOdai(S.odai||0);else if(S.mode==='daily')startDaily();else place(false,true)}
function setMode(m){
  S.mode=m;save();modeUI(m);
  requestAnimationFrame(()=>{setup();if(m!=='free')startMode();else{$('#hint').textContent='ゆびで まぜまぜ';$('#hint').style.opacity=1;place(false,true)}});
}
$('#mFree').onclick=()=>{if(S.mode!=='free')setMode('free')};
$('#mOdai').onclick=()=>{if(S.mode!=='odai')setMode('odai')};
$('#mDaily').onclick=()=>{if(S.mode!=='daily')setMode('daily')};
// パレットに いれる (じゆうモードで できた色に 名前を つけて のこす)
$('#bSave').onclick=()=>{const h=totalHex();if(!h)return;
  let n=prompt('いろの なまえ',colorName(h));if(n==null)return;n=n.trim().slice(0,12)||colorName(h);
  S.palette=[{n,h},...S.palette.filter(p=>p.h!==h)].slice(0,24);save();toast('パレットに いれたよ');};

/* ---------- おと ---------- */
let AC,master,noise,wetG,wetBP,sqG,sqBP;
function initAudio(){
  if(AC){if(AC.state!=='running')AC.resume();return}
  try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return}
  master=AC.createGain();master.gain.value=S.sound?1:0;master.connect(AC.destination);
  const len=AC.sampleRate*2;noise=AC.createBuffer(1,len,AC.sampleRate);const d=noise.getChannelData(0);
  let b0=0,b1=0,b2=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;b0=.997*b0+w*.029;b1=.985*b1+w*.032;b2=.95*b2+w*.048;d[i]=(b0+b1+b2+w*.02)*.9}
  const src=AC.createBufferSource();src.buffer=noise;src.loop=true;
  wetBP=AC.createBiquadFilter();wetBP.type='bandpass';wetBP.frequency.value=500;wetBP.Q.value=1.1;
  const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2400;
  wetG=AC.createGain();wetG.gain.value=0;src.connect(wetBP).connect(lp).connect(wetG).connect(master);
  sqBP=AC.createBiquadFilter();sqBP.type='bandpass';sqBP.Q.value=9;sqBP.frequency.value=900;
  sqG=AC.createGain();sqG.gain.value=0;src.connect(sqBP).connect(sqG).connect(master);
  src.start();
}
function bubble(lv){
  const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain(),f=220+Math.random()*380;
  o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*1.9,t+.05);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.07*lv+.02,t+.004);g.gain.exponentialRampToValueAtTime(.0005,t+.08);
  o.connect(g).connect(master);o.start(t);o.stop(t+.1);
}
function thud(k){
  if(!AC||!S.sound)return;const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();
  o.frequency.setValueAtTime(150-k*8,t);o.frequency.exponentialRampToValueAtTime(55,t+.16);
  g.gain.setValueAtTime(.32,t);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.connect(g).connect(master);o.start(t);o.stop(t+.25);
  const n=AC.createBufferSource(),f=AC.createBiquadFilter(),ng=AC.createGain();n.buffer=noise;f.type='lowpass';f.frequency.value=700;
  ng.gain.setValueAtTime(.5,t);ng.gain.exponentialRampToValueAtTime(.001,t+.09);n.connect(f).connect(ng).connect(master);n.start(t,Math.random());n.stop(t+.1);
  setTimeout(()=>bubble(.6),60);
  navigator.vibrate&&navigator.vibrate(8);
}
function chime(){
  if(!AC||!S.sound)return;const t=AC.currentTime;
  [[784,0],[1175,.09],[1568,.18]].forEach(([f,dt])=>{const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.value=f;
    g.gain.setValueAtTime(0,t+dt);g.gain.linearRampToValueAtTime(.12,t+dt+.01);g.gain.exponentialRampToValueAtTime(.0008,t+dt+1.4);
    o.connect(g).connect(master);o.start(t+dt);o.stop(t+dt+1.5)});
  navigator.vibrate&&navigator.vibrate([10,40,10]);
}
let lvl=0,vibT=0;
function audioFrame(){
  if(!AC)return;const t=AC.currentTime,target=knives.size?1-Math.exp(-act/120):0;
  lvl+=(target-lvl)*.35;const sp=Math.min(1,dist/14);
  wetG.gain.setTargetAtTime(lvl*.55*(.4+.6*sp),t,.03);
  wetBP.frequency.setTargetAtTime(280+sp*900+Math.random()*180,t,.02);
  sqBP.frequency.setTargetAtTime(500+Math.random()*1100,t,.01);
  sqG.gain.setTargetAtTime(lvl*.22*(Math.random()<.5?1:.25)*sp,t,.015);
  if(lvl>.15&&Math.random()<lvl*.22*sp+.02*lvl){bubble(lvl);if(navigator.vibrate&&t-vibT>.12){navigator.vibrate(4);vibT=t}}
}

/* ---------- ループ ---------- */
function frame(){render();audioFrame();act=0;dist=0;requestAnimationFrame(frame)}
new ResizeObserver(()=>{const w=stage.getBoundingClientRect().width;if(GW&&Math.abs(w-lastW)>2){setup();startMode()}}).observe(stage);
renderEq();
modeUI(S.mode);
if('serviceWorker'in navigator&&(location.protocol==='https:'||location.hostname==='localhost'))navigator.serviceWorker.register('sw.js').catch(()=>{});
requestAnimationFrame(()=>{setup();startMode();frame()});
// テストから中をのぞく入口
window.__app={S:()=>S,OD:()=>OD,startOdai,dailyRecipe,recipeHex,closeness,lab,dayKey,ODAI,PIG,grid:()=>({GW,GH,cell}),mix:()=>mixPc,total:()=>totalHex(),ready:()=>!!A&&A.length>0};
}
