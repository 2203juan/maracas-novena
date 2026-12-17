const fs=require('fs');
const src=fs.readFileSync(process.argv[2]||__dirname+'/../index.html','utf8').match(/\/\*DET\*\/([\s\S]*?)\/\*END\*\//)[1];
const makeDet0=new Function(src+';return makeDet')();const OPT=process.env.OPT?JSON.parse(process.env.OPT):undefined;const makeDet=()=>makeDet0(OPT);
const FS=1200,SR=60,N=FS/SR;
let seed=7;const rnd=()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296-0.5};
// trayectoria por tramos de coseno alzado: [[duración s, desplazamiento m], ...] repetida
function traj(segs,reps,lead=0.5){const x=[],stops=[];let p=0,t=0;for(let i=0;i<lead*FS;i++)x.push(0);t=lead;
  for(let r=0;r<reps;r++)for(const [d,dx,mark] of segs){const n=Math.round(d*FS);for(let i=1;i<=n;i++)x.push(p+dx*(1-Math.cos(Math.PI*i/n))/2);p+=dx;t+=d;if(mark)stops.push(t*1000)}
  for(let i=0;i<0.4*FS;i++)x.push(p);return {x,stops}}
function run(name,{x,stops},o={}){
  const u=o.axis||[0,1,0],un=Math.hypot(...u),ax=u.map(v=>v/un),wr=o.wrist||0; // wrist: grados de giro por metro de recorrido
  const a=new Float64Array(x.length);for(let i=1;i<x.length-1;i++)a[i]=(x[i+1]-2*x[i]+x[i-1])*FS*FS;
  if(o.ring){for(const s of stops){const i0=Math.round(s/1000*FS);for(let i=0;i<0.25*FS&&i0+i<a.length;i++){const tt=i/FS;a[i0+i]+=o.ring*Math.exp(-tt/0.06)*Math.sin(2*Math.PI*14*tt)}}}
  const det=makeDet(),fires=[],vs=[];let grows=0;
  for(let k=0;k+N<x.length;k+=N){let s=0;for(let i=0;i<N;i++)s+=a[k+i];s/=N;
    const lin=ax.map(v=>v*s*(o.linScale??1)+rnd()*0.16);
    const vx=(x[Math.min(x.length-1,k+N)]-x[k])*SR; // m/s
    const rot=o.pivot?o.pivot.w.map(c=>c*o.pivot.share*vx/o.pivot.R*57.3+rnd()*2):[wr*vx+rnd()*2,rnd()*2,rnd()*2];
    if(o.extra)o.extra(k/FS,lin,rot);
    const ev=det.feed(lin,1/SR,(k+N)/FS*1000);
    if(ev&&ev.fire!=null){fires.push((k+N)/FS*1000);vs.push(ev.fire)}else if(ev){grows++;vs[vs.length-1]=ev.grow}}
  // empareja cada golpe con la frenada más cercana
  const offs=fires.map(f=>{let b=1e9;for(const s of stops)if(Math.abs(f-s)<Math.abs(b))b=f-s;return b});
  const good=offs.filter(d=>d>=-260&&d<=40).length,extra=fires.length-good,missed=stops.filter(s=>!fires.some(f=>f-s>=-260&&f-s<=40)).length;
  const mean=good?offs.filter(d=>d>=-260&&d<=40).reduce((p,c)=>p+c,0)/good:0;
  if(process.env.DBG)console.log('   golpes ms:',fires.slice(0,8).map(Math.round).join(' '),'| frenadas ms:',stops.slice(0,6).map(Math.round).join(' '));
  const ok=o.expect!=null?fires.length===o.expect:o.count!=null?(Math.abs(fires.length-o.count)<=1&&extra===0):(missed<=Math.max(0,o.tol||0)&&extra<=Math.max(0,o.tol||0));
  console.log((ok?'✓ ':'✗ ')+name.padEnd(44)+`frenadas ${String(stops.length).padStart(2)} · sonó ${String(fires.length).padStart(2)} · a tiempo ${String(good).padStart(2)} · de más ${extra} · faltó ${o.count!=null?'-':missed} · adelanto ${mean.toFixed(0).padStart(4)} ms · fuerza ${vs.length?Math.min(...vs).toFixed(2)+'–'+Math.max(...vs).toFixed(2):'-'}`);
  return ok}
const sine=(A,f,n)=>traj([[0.5/f,2*A,true],[0.5/f,-2*A,true]],n);           // suena un extremo
const accent=(A,f,d,n)=>traj([[d/f,2*A,true],[(1-d)/f,-2*A]],n);        // ida rápida con frenazo, vuelta lenta
const flick=(n,w=0.05,fw=0.10,tf=0.11)=>traj([[0.25,-w],[tf,fw,true],[0.35,-(fw-w)],[0.45,0]],n);
let all=[];const T=(...a)=>all.push(run(...a));
console.log('— Reposo y manejo (no debe sonar) —');
T('quieto',traj([[1,0]],3),{expect:0});
T('temblor de la mano',traj([[1,0]],3),{expect:0,extra:(t,l,r)=>{for(let j=0;j<3;j++){l[j]+=rnd()*0.9;r[j]+=rnd()*25}}});
T('acomodar el celular (20 cm lento)',traj([[0.7,0.2],[0.6,0],[0.7,-0.2],[0.5,0]],2),{expect:0});
T('girar el celular en la mano',traj([[1,0]],3),{expect:0,extra:(t,l,r)=>{r[1]+=120*Math.sin(2*Math.PI*0.8*t)}});
console.log('— Vaivén parejo: un golpe por sacudida —');
for(const [A,f] of [[0.02,2.5],[0.03,3],[0.05,2],[0.05,4],[0.04,5],[0.05,6],[0.08,1.5]])T(`vaivén ${A*200} cm a ${f}/s`,sine(A,f,10),{count:10});
T('vaivén en diagonal + muñeca',sine(0.03,3.5,10),{count:10,axis:[0.5,0.7,0.5],wrist:300});
T('solo giro de muñeca',sine(0.03,3,10),{count:10,linScale:0.5,axis:[0,0,1]});
console.log('— Acento: ida rápida con frenazo, vuelta suave —');
for(const [A,f,d] of [[0.04,2,0.3],[0.05,3,0.35],[0.03,4,0.4],[0.06,1.5,0.25]])T(`acento ${A*200} cm a ${f}/s (ida ${d*100}%)`,accent(A,f,d,10),{tol:1});
T('acento con rebote de la mano',accent(0.05,3,0.35,10),{tol:1,ring:5});
T('acento empezando por la vuelta',traj([[0.65/3,-0.1],[0.35/3,0.1,true]],10),{tol:1});
console.log('— Golpes sueltos con impulso previo —');
T('golpe suelto, impulso suave',flick(6,0.04),{tol:0});
T('golpe suelto, impulso fuerte',flick(6,0.09,0.14,0.10),{tol:0});
T('golpe suelto con rebote',flick(6,0.05),{tol:0,ring:6});
T('golpe suelto suave',flick(6,0.03,0.05,0.16),{tol:0});
console.log(all.filter(Boolean).length+'/'+all.length+' pruebas bien');
// lote aleatorio: ejes, tempos, amplitudes, acentos, rebotes y muñeca al azar
if(process.argv[3]==='rand'){const L=console.log;console.log=()=>{};let ok=0,n=0,bad=[];
 for(let i=0;i<300;i++){seed=1000+i;const f=1.5+Math.abs(rnd())*2*4.5,A=(0.025+Math.abs(rnd())*2*0.05)*Math.min(1,3/f)+0.012,d=0.28+Math.abs(rnd())*2*0.22,kind=i%3,ring=Math.abs(rnd())*2*6;let axis,pivot=null;
  if(i%10<3){axis=[rnd(),rnd(),rnd()]}
  else{const ph=rnd()*2*Math.PI,wv=[Math.cos(ph),0,Math.sin(ph)];axis=[wv[2]+rnd()*0.3,rnd()*0.3,-wv[0]+rnd()*0.3];
       pivot={w:wv,share:0.3+Math.abs(rnd())*1.4,R:0.1+Math.abs(rnd())*0.3}}
  if(process.argv[4]&&+process.argv[4]===i){console.log=L;console.log(JSON.stringify({f:+f.toFixed(2),A:+A.toFixed(3),d:+d.toFixed(2),axis:axis.map(v=>+v.toFixed(2)),ring:+ring.toFixed(1),pivot,kind}))}const tj=kind===0?traj([[0.5/f,2*A,true],[0.5/f,-2*A,true]],10):kind===1?traj([[d/f,2*A,true],[(1-d)/f,-2*A]],10):traj([[0.25,-A],[0.09+0.3*A,2.2*A,true],[0.35,-1.2*A],[0.45,0]],6);
  const r=run('x',tj,kind===0?{count:10,axis,ring:ring*0.3,pivot}:{tol:1,axis,ring,pivot});if(process.argv[4]&&+process.argv[4]===i)console.log=()=>{};n++;if(r)ok++;else bad.push('#'+i+' '+[['vaivén','acento','suelto'][kind],f.toFixed(1)+'/s',(A*200).toFixed(0)+'cm'].join(' '))}
 console.log=L;if(process.argv[4]){seed=+process.argv[4]}console.log(`Lote aleatorio: ${ok}/${n} bien`);console.log('fallas:',bad.slice(0,12).join(' | '))}
// lote "humano": cada sacudida varía en tempo y amplitud (±15%), con movimiento elíptico en un segundo eje y más ruido
if(process.argv[3]==='human'){const L=console.log;console.log=()=>{};let ok=0,n=0,hits=0,stopsN=0,good=0,extra=0;
 const _run=run;
 for(let i=0;i<300;i++){seed=5000+i;const f=1.6+Math.abs(rnd())*2*4,A=(0.025+Math.abs(rnd())*2*0.05)*Math.min(1,3/f)+0.012,d=0.3+Math.abs(rnd())*2*0.15,kind=i%2;
  const segs=[];for(let r=0;r<12;r++){const jf=f*(1+rnd()*0.3),ja=A*(1+rnd()*0.3);if(kind===0){segs.push([0.5/jf,2*ja,true],[0.5/jf,-2*ja,true])}else{segs.push([d/jf,2*ja,true],[(1-d)/jf,-2*ja])}}
  const tj=traj(segs,1);let p=0;for(const s of segs)p+=s[1];
  const ax=[rnd(),rnd(),rnd()],b=[rnd(),rnd(),rnd()],ph=rnd()*6.28,amp2=0.3*A*(2*Math.PI*f)**2*Math.abs(rnd())*2;
  const r=run('x',tj,{...(kind===0?{count:12}:{tol:1}),axis:ax,ring:Math.abs(rnd())*8,extra:(t,l)=>{for(let j=0;j<3;j++)l[j]+=b[j]*amp2*Math.sin(2*Math.PI*f*t+ph)+rnd()*0.5}});
  n++;if(r)ok++}
 console.log=L;console.log(`Lote humano: ${ok}/${n} bien`)}
