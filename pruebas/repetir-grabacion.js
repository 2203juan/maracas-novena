const fs=require('fs');
const src=fs.readFileSync(process.argv[2]||__dirname+'/../index.html','utf8').match(/\/\*DET\*\/([\s\S]*?)\/\*END\*\//)[1];
const makeDet=new Function(src+';return makeDet')();
function load(f){const t=fs.readFileSync(f,'utf8').split('\n');return t.slice(1).join('').trim().split(';').map(r=>{const c=r.split(',');return {dt:+c[0]/1000,a:[+c[1]/100,+c[2]/100,+c[3]/100]}})}
function evalRec(f,verbose,opts,quiet){
  const R=load(f),n=R.length;let T=0;const t=[];for(const r of R){T+=r.dt*1000;t.push(T)}
  // eje principal (potencias) y proyección
  let u=[1,0,0];for(let it=0;it<30;it++){const v=[0,0,0];for(const r of R){const d=r.a[0]*u[0]+r.a[1]*u[1]+r.a[2]*u[2];for(let j=0;j<3;j++)v[j]+=d*r.a[j]}const l=Math.hypot(...v);u=v.map(x=>x/l)}
  let p=R.map(r=>r.a[0]*u[0]+r.a[1]*u[1]+r.a[2]*u[2]);if(Math.max(...p)<-Math.min(...p)){p=p.map(x=>-x)}
  // verdad: el frenazo seco de cada sacudida = máximo local fuerte de la proyección
  const big=[...p].sort((a,b)=>b-a)[Math.floor(n*0.03)]*0.55,pk=[];
  for(let i=0;i<n;i++){if(p[i]<big)continue;let ok=true;for(let k=Math.max(0,i-14);k<Math.min(n,i+15);k++)if(p[k]>p[i]||(p[k]===p[i]&&k<i))ok=false;if(ok)pk.push(i)}
  // referencia de tiempo estable: instante en que el frenazo llega a la mitad de su pico (flanco de subida)
  const half={};for(const i of pk){let k=i;while(k>0&&p[k-1]>=0.5*p[i])k--;const k0=Math.max(1,k);const fr=(0.5*p[i]-p[k0-1])/((p[k0]-p[k0-1])||1);half[i]=t[k0-1]+(t[k0]-t[k0-1])*Math.min(1,Math.max(0,fr))}
  const det=makeDet(opts),fires=[];
  R.forEach((r,i)=>{const ev=det.feed(r.a,r.dt,t[i]);if(ev&&ev.fire!=null)fires.push({i,t:t[i],v:ev.fire,p:p[i]});else if(ev&&fires.length)fires[fires.length-1].v=ev.grow});
  const usable=pk.filter(i=>t[i]>500); // tras el arranque del detector
  let matched=0,leads=[],vs=[],pkv=[];const used=new Set();
  for(const i of usable){const c=fires.filter(f=>!used.has(f)&&f.t-t[i]>=-130&&f.t-t[i]<=25).sort((a,b)=>Math.abs(a.t-t[i])-Math.abs(b.t-t[i]))[0];if(c){used.add(c);matched++;leads.push(c.t-half[i]);vs.push(c.v);pkv.push(p[i])}}
  const extra=fires.filter(f=>f.t>500&&!used.has(f)).length;
  const mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length),sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))};
  // correlación fuerza-pico
  const cx=mean(pkv),cy=mean(vs);const corr=pkv.length>2?mean(pkv.map((x,k)=>(x-cx)*(vs[k]-cy)))/(sd(pkv)*sd(vs)||1):0;
  const sdl=sd(leads);if(!quiet)console.log(`${f.split('/').pop()}: frenazos ${usable.length} · acertados ${matched} · faltaron ${usable.length-matched} · de más ${extra} · respecto al flanco del frenazo ${mean(leads).toFixed(0)} ms (±${sd(leads).toFixed(0)}) · fuerza ${Math.min(...vs).toFixed(2)}–${Math.max(...vs).toFixed(2)} · relación fuerza/golpe ${corr.toFixed(2)}`);
  if(verbose){console.log(' adelantos:',leads.map(x=>Math.round(x)).join(' '));console.log(' frenazos ms:',usable.map(i=>Math.round(t[i])+'('+p[i].toFixed(0)+')').join(' '));console.log(' golpes ms:  ',fires.map(f=>Math.round(f.t)+'('+f.p.toFixed(0)+','+f.v.toFixed(2)+')').join(' '))}
  return {n:usable.length,matched,extra,lead:mean(leads),sd:sdl,corr};
}
const files=fs.readdirSync((process.argv[3]||__dirname+'/grabaciones')).filter(f=>f.endsWith('.txt')).map(f=>(process.argv[3]||__dirname+'/grabaciones')+'/'+f);
if(process.env.GRID){const cp=require('child_process');for(const GROW of [70,90])for(const FRAC of [0.4,0.3,0.2])for(const LEAD of [0.045,0.07,0.1])for(const PKDEC of [2,1]){const o={GROW,FRAC,LEAD,PKDEC};let M=0,E=0,N=0,l=0,s2=0,c=0;for(const f of files){const r=evalRec(f,0,o,1);M+=r.matched;E+=r.extra;N+=r.n;l+=r.lead;s2+=r.sd;c+=r.corr}console.log(JSON.stringify(o),`acertados ${M}/${N} de más ${E} adelanto ${(l/files.length).toFixed(0)}±${(s2/files.length).toFixed(0)} corr ${(c/files.length).toFixed(2)}`)}}else for(const f of files)evalRec(f,process.env.V,process.env.OPT?JSON.parse(process.env.OPT):undefined);
