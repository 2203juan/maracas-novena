// Repite grabaciones reales por el detector. La verdad de referencia es el "latigazo": el salto brusco de la
// aceleración sobre el eje principal (uno por sacudida), ubicado sin usar el detector.
const fs=require('fs');
const src=fs.readFileSync(process.argv[2]||__dirname+'/../index.html','utf8').match(/\/\*DET\*\/([\s\S]*?)\/\*END\*\//)[1];
const makeDet=new Function(src+';return makeDet')();
const dir=process.argv[3]||__dirname+'/grabaciones';
function load(f){const t=fs.readFileSync(f,'utf8').split('\n');return t.slice(1).join('').trim().split(';').map(r=>{const c=r.split(',');return {dt:+c[0]/1000,a:[+c[1]/100,+c[2]/100,+c[3]/100],f:c[7]===''||c[7]==null?null:+c[7]/100}})}
function evalRec(f,verbose,opts,quiet){
  const R=load(f),n=R.length;let T=0;const t=[];for(const r of R){T+=r.dt*1000;t.push(T)}
  let u=[1,0,0];for(let it=0;it<30;it++){const v=[0,0,0];for(const r of R){const d=r.a[0]*u[0]+r.a[1]*u[1]+r.a[2]*u[2];for(let j=0;j<3;j++)v[j]+=d*r.a[j]}const l=Math.hypot(...v);u=v.map(x=>x/l)}
  let p=R.map(r=>r.a[0]*u[0]+r.a[1]*u[1]+r.a[2]*u[2]);
  let D=p.map((x,i)=>i>=3?x-p[i-3]:0);if(Math.max(...D)<-Math.min(...D)){p=p.map(x=>-x);D=D.map(x=>-x)}
  const dmax=Math.max(...D),snaps=[];
  for(let i=3;i<n;i++){if(D[i]<0.38*dmax)continue;let ok=true;for(let k=Math.max(3,i-18);k<Math.min(n,i+19);k++)if(D[k]>D[i]||(D[k]===D[i]&&k<i))ok=false;if(!ok)continue;
    let z=i;while(z>i-3&&p[z-1]>0)z--;snaps.push({i:z,t:t[z],S:D[i]})}   // z: primera lectura ya volteada
  const det=makeDet(opts),fires=[];
  R.forEach((r,i)=>{const ev=det.feed(r.a,r.dt,t[i]);if(ev&&ev.fire!=null)fires.push({t:t[i],v:ev.fire,p:p[i]});else if(ev&&fires.length)fires[fires.length-1].v=ev.grow});
  const usable=snaps.filter(s=>s.t>350);const used=new Set(),leads=[],vs=[],ss=[];
  for(const s of usable){const c=fires.filter(x=>!used.has(x)&&x.t-s.t>=-40&&x.t-s.t<=90).sort((a,b)=>Math.abs(a.t-s.t)-Math.abs(b.t-s.t))[0];if(c){used.add(c);leads.push(c.t-s.t);vs.push(c.v);ss.push(s.S)}}
  const extra=fires.filter(x=>x.t>350&&!used.has(x)).length,mean=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length),sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))};
  const cx=mean(ss),cy=mean(vs),corr=ss.length>2?mean(ss.map((x,k)=>(x-cx)*(vs[k]-cy)))/((sd(ss)*sd(vs))||1):0;
  const rf=R.map((r,i)=>r.f!=null?i:-1).filter(i=>i>=0);
  if(!quiet)console.log(`${f.split('/').pop()}: latigazos ${usable.length} · acertados ${leads.length} · faltaron ${usable.length-leads.length} · de más ${extra} · retraso tras el volteo ${mean(leads).toFixed(0)} ms (±${sd(leads).toFixed(0)}) · fuerza ${vs.length?Math.min(...vs).toFixed(2)+'–'+Math.max(...vs).toFixed(2):'-'} · relación fuerza/salto ${corr.toFixed(2)}  [en el celular sonaron ${rf.filter(i=>t[i]>350).length}]`);
  if(verbose){console.log('  latigazos:',usable.map(s=>Math.round(s.t)+'('+s.S.toFixed(0)+')').join(' '));console.log('  golpes:   ',fires.map(x=>Math.round(x.t)+'('+x.v.toFixed(2)+')').join(' '))}
  return {n:usable.length,ok:leads.length,extra,lead:mean(leads),sd:sd(leads),corr};
}
const files=fs.readdirSync(dir).filter(f=>f.endsWith('.txt')).sort().map(f=>dir+'/'+f);
const OPT=process.env.OPT?JSON.parse(process.env.OPT):undefined;
let tot={n:0,ok:0,extra:0};for(const f of files){const r=evalRec(f,process.env.V,OPT,process.env.Q);tot.n+=r.n;tot.ok+=r.ok;tot.extra+=r.extra}
if(process.env.Q)console.log(`acertados ${tot.ok}/${tot.n} · de más ${tot.extra}`);
