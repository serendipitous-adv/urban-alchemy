window.UA_MINIGAME.register({mount(root,api){
"use strict";
const $=s=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const saved=api.getState()||{};
let sourceImage=null,sourceName="",work=null,selected=0,zoom=1,panX=0,panY=0,drag=null,pinch=null,undo=[],busy=false;
const palettes=["#e85d75","#f28c62","#f3bd62","#f0df8b","#a8bd83","#5c9d79","#69b7b0","#719ac7","#817bc0","#b28ab9","#d5a0a2","#9a715c","#6d7780","#343c43","#f4eee0","#ffffff"];
function emitProgress(){api.setState({version:2,source:work?.source||"",name:sourceName,fills:work?.fills||{},complexity:work?.complexity||14});}
function imageFromData(data){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=data;});}
function readFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});}
function resizeDataUrl(img,maxSide=256,quality=.42){const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext("2d").drawImage(img,0,0,c.width,c.height);return c.toDataURL("image/jpeg",quality);}
function nearest(r,g,b,centers){let best=0,dist=Infinity;for(let i=0;i<centers.length;i++){const c=centers[i],d=(r-c[0])**2+(g-c[1])**2+(b-c[2])**2;if(d<dist){dist=d;best=i;}}return best;}
function quantize(data,k){
 const px=data.data,n=data.width*data.height,centers=[],step=Math.max(1,Math.floor(n/5000));
 for(let i=0;i<n&&centers.length<k;i+=step){const p=i*4;if(px[p+3]<32)continue;const c=[px[p],px[p+1],px[p+2]];if(centers.every(q=>(q[0]-c[0])**2+(q[1]-c[1])**2+(q[2]-c[2])**2>2500))centers.push(c);}
 while(centers.length<k)centers.push(centers[centers.length%Math.max(1,centers.length)]||[128,128,128]);
 for(let iter=0;iter<9;iter++){const sums=Array.from({length:k},()=>[0,0,0,0]);for(let i=0;i<n;i++){const p=i*4,j=nearest(px[p],px[p+1],px[p+2],centers),s=sums[j];s[0]+=px[p];s[1]+=px[p+1];s[2]+=px[p+2];s[3]++;}for(let j=0;j<k;j++)if(sums[j][3])centers[j]=sums[j].slice(0,3).map(v=>v/sums[j][3]);}
 const bins=new Uint8Array(n);for(let i=0;i<n;i++){const p=i*4;bins[i]=nearest(px[p],px[p+1],px[p+2],centers);}
 return {bins,centers};
}
function segment(img,k){
 const scale=Math.min(1,480/Math.max(img.naturalHeight,img.naturalWidth));
 const w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale)),n=w*h;
 const c=document.createElement("canvas");c.width=w;c.height=h;
 const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,w,h);
 const original=ctx.getImageData(0,0,w,h),px=original.data;
 const {centers}=quantize(original,k);
 // SLIC-style superpixels: compact spatial seeds move toward low-gradient pixels,
 // then compete in local windows using color and spatial distance.
 const target=Math.max(96,Math.min(720,k*12));
 const step=Math.max(5,Math.sqrt(n/target));
 const seeds=[];
 for(let y=step/2;y<h;y+=step)for(let x=step/2;x<w;x+=step){
  let bx=Math.round(x),by=Math.round(y),best=Infinity;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const xx=Math.max(1,Math.min(w-2,bx+dx)),yy=Math.max(1,Math.min(h-2,by+dy)),p=(yy*w+xx)*4;
   const gx=Math.abs(px[p-4]-px[p+4])+Math.abs(px[p-w*4]-px[p+w*4]);
   const gy=Math.abs(px[p-4+1]-px[p+4+1])+Math.abs(px[p-w*4+1]-px[p+w*4+1]);
   const g=gx+gy;if(g<best){best=g;bx=xx;by=yy;}
  }
  const p=(by*w+bx)*4;seeds.push({x:bx,y:by,r:px[p],g:px[p+1],b:px[p+2]});
 }
 const labels=new Int32Array(n);labels.fill(-1);
 const dist=new Float32Array(n);
 const compact=18,spatialWeight=compact*compact/(step*step);
 for(let iter=0;iter<6;iter++){
  dist.fill(Infinity);labels.fill(-1);
  for(let si=0;si<seeds.length;si++){
   const s=seeds[si],xmin=Math.max(0,Math.floor(s.x-2*step)),xmax=Math.min(w-1,Math.ceil(s.x+2*step));
   const ymin=Math.max(0,Math.floor(s.y-2*step)),ymax=Math.min(h-1,Math.ceil(s.y+2*step));
   for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){
    const i=y*w+x,p=i*4,dr=px[p]-s.r,dg=px[p+1]-s.g,db=px[p+2]-s.b,dx=x-s.x,dy=y-s.y;
    const d=dr*dr+dg*dg+db*db+spatialWeight*(dx*dx+dy*dy);
    if(d<dist[i]){dist[i]=d;labels[i]=si;}
   }
  }
  const sums=seeds.map(()=>[0,0,0,0,0,0]);
  for(let i=0;i<n;i++){const si=labels[i];if(si<0)continue;const p=i*4,s=sums[si];s[0]+=i%w;s[1]+=(i/w)|0;s[2]+=px[p];s[3]+=px[p+1];s[4]+=px[p+2];s[5]++;}
  for(let si=0;si<seeds.length;si++){const s=sums[si];if(s[5])seeds[si]={x:s[0]/s[5],y:s[1]/s[5],r:s[2]/s[5],g:s[3]/s[5],b:s[4]/s[5]};}
 }
 // Enforce 4-connected regions; a superpixel label may not span separate islands.
 const connected=new Int32Array(n);connected.fill(-1);const queue=new Int32Array(n),regions=[];
 for(let start=0;start<n;start++){
  if(connected[start]>=0)continue;
  const id=regions.length,seed=labels[start];let head=0,tail=0,sumR=0,sumG=0,sumB=0,sumX=0,sumY=0;
  queue[tail++]=start;connected[start]=id;
  while(head<tail){
   const p=queue[head++],x=p%w,y=(p/w)|0,q=p*4;
   sumR+=px[q];sumG+=px[q+1];sumB+=px[q+2];sumX+=x;sumY+=y;
   const ns=[x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1];
   for(const z of ns)if(z>=0&&connected[z]<0&&labels[z]===seed){connected[z]=id;queue[tail++]=z;}
  }
  regions.push({id,count:tail,cx:sumX/tail,cy:sumY/tail,r:sumR/tail,g:sumG/tail,b:sumB/tail});
 }
 // Merge only very small fragments into the neighbor with the closest source color.
 const minSize=Math.max(4,Math.round(n*.000055)),members=regions.map(()=>[]);
 for(let i=0;i<n;i++)members[connected[i]].push(i);
 for(const region of regions){
  if(region.count>=minSize)continue;
  let best=-1,bestCost=Infinity;
  for(const i of members[region.id]){
   const x=i%w,y=(i/w)|0,ns=[x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1];
   for(const z of ns)if(z>=0&&connected[z]!==region.id){
    const other=regions[connected[z]],dr=region.r-other.r,dg=region.g-other.g,db=region.b-other.b,cost=dr*dr+dg*dg+db*db;
    if(cost<bestCost){bestCost=cost;best=other.id;}
   }
  }
  if(best>=0)for(const i of members[region.id])connected[i]=best;
 }
 const remap=new Map();for(let i=0;i<n;i++)if(!remap.has(connected[i]))remap.set(connected[i],remap.size);
 const finalLabels=new Int32Array(n);for(let i=0;i<n;i++)finalLabels[i]=remap.get(connected[i]);
 const finalRegions=Array.from({length:remap.size},(_,id)=>({id,count:0,cx:0,cy:0,r:0,g:0,b:0,bin:0}));
 for(let i=0;i<n;i++){const r=finalRegions[finalLabels[i]],p=i*4;r.count++;r.cx+=i%w;r.cy+=(i/w)|0;r.r+=px[p];r.g+=px[p+1];r.b+=px[p+2];}
 for(const r of finalRegions){r.cx/=r.count;r.cy/=r.count;r.r/=r.count;r.g/=r.count;r.b/=r.count;r.bin=nearest(r.r,r.g,r.b,centers);}
 return {w,h,labels:finalLabels,regions:finalRegions,centers,original:px};
}
function makeWork(img,data,name,complexity){
 busy=true;showLoading("Preparing your artwork…");setTimeout(()=>{
 try{const result=segment(img,complexity);const compact=resizeDataUrl(img,180,.38);work={...result,fills:{},complexity,source:compact.length<14000?compact:""};sourceImage=img;sourceName=name;selected=0;undo=[];zoom=1;panX=panY=0;renderStudio();emitProgress();}
 catch(e){showError("This image could not be processed. Try another image.");}
 finally{busy=false;}
 },20);
}
function showLoading(msg){root.innerHTML='<div class="loading"><div class="flower">✿</div><h2>'+esc(msg)+'</h2><p>Finding the natural color regions in your image.</p></div>';}
function showError(msg){root.innerHTML='<div class="loading"><h2>Something went wrong</h2><p>'+esc(msg)+'</p><button class="primary" data-home>Back to gallery</button></div>';root.querySelector("[data-home]").onclick=gallery;}
function gallery(){
 root.innerHTML='<div class="library"><header><div><span class="eyebrow">YOUR PERSONAL COLORING STUDIO</span><h1>Bloomcraft</h1><p>Every image can become a masterpiece.</p></div><span class="mark">✿</span></header><section class="welcome"><div><span class="eyebrow">MAKE IT COLORABLE</span><h2>Bring your own artwork.</h2><p>Upload a photograph, illustration, or AI-generated image. Bloomcraft finds the color regions and turns it into a relaxing color-by-number experience.</p><label class="upload primary">＋ Add an image<input type="file" accept="image/png,image/jpeg,image/webp" data-upload></label></div><div class="sample-art"><div class="sample-bloom">✿</div><span>YOUR ARTWORK. YOUR COLORS.</span></div></section><section class="library-foot"><span>PNG · JPG · WEBP</span><span>IMAGE PROCESSING HAPPENS ON YOUR DEVICE</span></section></div>';
 $("[data-upload]").onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>18*1024*1024){showError("Please choose an image smaller than 18 MB.");return;}try{const data=await readFile(file),img=await imageFromData(data);makeWork(img,data,file.name,14);}catch{showError("We couldn't open that image. Try a PNG, JPG, or WebP file.");}};
}
function renderCanvas(){
 const canvas=$(".artwork"),ctx=canvas.getContext("2d"),w=work.w,h=work.h;canvas.width=w;canvas.height=h;
 const out=ctx.createImageData(w,h),data=out.data,base=work.original,filled=work.fills;
 const targetColors=work.centers.map(c=>c.map(v=>Math.round(v)));
 for(let i=0;i<work.labels.length;i++){const id=work.labels[i],region=work.regions[id],p=i*4,fill=filled[id],c=fill!==undefined?palettes[fill]:null;
  if(c){const rgb=hex(c);data[p]=rgb[0];data[p+1]=rgb[1];data[p+2]=rgb[2];data[p+3]=255;}
  else{const gray=Math.round(base[p]*.299+base[p+1]*.587+base[p+2]*.114);const active=region.bin===selected;data[p]=Math.min(255,gray+(active?62:26));data[p+1]=Math.min(255,gray+(active?42:26));data[p+2]=Math.min(255,gray+(active?8:26));data[p+3]=255;}
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=y*w+x,id=work.labels[i];if(work.labels[i-1]!==id||work.labels[i+1]!==id||work.labels[i-w]!==id||work.labels[i+w]!==id){const p=i*4,active=work.regions[id].bin===selected&&work.fills[id]===undefined;data[p]=active?226:Math.round(data[p]*.58);data[p+1]=active?190:Math.round(data[p+1]*.58);data[p+2]=active?111:Math.round(data[p+2]*.58);}}
 ctx.putImageData(out,0,0);
 ctx.save();ctx.font="bold "+Math.max(8,Math.min(12,w/34))+"px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";
 for(const r of work.regions){if(r.count<Math.max(75,w*h*.0009)||work.fills[r.id]!==undefined)continue;const number=String(r.bin+1);ctx.fillStyle="rgba(28,35,31,.68)";ctx.fillText(number,r.cx,r.cy);}
 ctx.restore();
}
function hex(s){return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];}
function updateHud(){const done=Object.keys(work.fills).length,total=work.regions.length,pct=Math.round(done/total*100);$(".progress-copy").textContent=pct+"%";$(".progress-fill").style.width=pct+"%";$(".piece-copy").textContent=done.toLocaleString()+" / "+total.toLocaleString()+" regions";}
function renderStudio(){
 root.innerHTML='<div class="studio"><header class="topbar"><button class="icon-btn" data-home aria-label="Gallery">‹</button><div class="title"><strong>'+esc(sourceName||"My artwork")+'</strong><small>COLOR BY NUMBER</small></div><button class="icon-btn" data-undo aria-label="Undo">↶</button><button class="icon-btn" data-reset aria-label="Reset">↻</button></header><div class="progress"><div class="progress-track"><i class="progress-fill"></i></div><span class="progress-copy">0%</span></div><main class="stage"><div class="canvas-viewport"><canvas class="artwork"></canvas></div><div class="zoom-controls"><button data-zoom-out>−</button><button data-zoom-in>＋</button><button data-zoom-reset>⤢</button></div></main><footer class="palette-dock"><div class="palette-head"><span>PALETTE</span><span class="piece-copy"></span></div><div class="swatches"></div><div class="hint">CHOOSE A NUMBER · TAP MATCHING REGIONS</div></footer></div>';
 renderCanvas();updateHud();const sw=$(".swatches");sw.innerHTML=work.centers.map((c,i)=>{const color=rgbHex(c);const left=work.regions.filter(r=>r.bin===i&&work.fills[r.id]===undefined).length;return '<button class="swatch '+(i===selected?"active":"")+'" data-color="'+i+'" style="--swatch:'+color+'" title="Color '+(i+1)+' · '+left+' regions"><i></i><b>'+(i+1)+'</b></button>';}).join("");
 sw.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{selected=Number(b.dataset.color);sw.querySelectorAll(".swatch").forEach(x=>x.classList.toggle("active",x===b));renderCanvas();$(".hint").textContent="COLOR "+(selected+1)+" SELECTED · TAP A MATCHING REGION";});
 $(".artwork").onclick=e=>{const rect=e.currentTarget.getBoundingClientRect(),x=Math.floor((e.clientX-rect.left)/rect.width*work.w),y=Math.floor((e.clientY-rect.top)/rect.height*work.h);if(x<0||y<0||x>=work.w||y>=work.h)return;const id=work.labels[y*work.w+x];if(work.fills[id]!==undefined)return;if(work.regions[id].bin!==selected){$(".hint").textContent="THIS AREA NEEDS COLOR "+(work.regions[id].bin+1)+" — SELECT THAT NUMBER";return;}undo.push({...work.fills});if(undo.length>40)undo.shift();work.fills[id]=selected;renderCanvas();updateHud();const remaining=work.regions.some(r=>r.bin===selected&&work.fills[r.id]===undefined);if(!remaining){const next=work.centers.findIndex((_,i)=>work.regions.some(r=>r.bin===i&&work.fills[r.id]===undefined));if(next>=0){selected=next;sw.querySelectorAll(".swatch").forEach(x=>x.classList.toggle("active",Number(x.dataset.color)===selected));renderCanvas();}}emitProgress();};
 $("[data-home]").onclick=gallery;$("[data-undo]").onclick=()=>{if(undo.length){work.fills=undo.pop();renderCanvas();updateHud();emitProgress();}};
 $("[data-reset]").onclick=()=>{undo.push({...work.fills});work.fills={};renderCanvas();updateHud();emitProgress();};
 $("[data-zoom-in]").onclick=()=>setZoom(zoom*1.22);$("[data-zoom-out]").onclick=()=>setZoom(zoom/1.22);$("[data-zoom-reset]").onclick=()=>{zoom=1;panX=panY=0;applyZoom();};
 const viewport=$(".canvas-viewport");viewport.addEventListener("wheel",e=>{e.preventDefault();setZoom(zoom*(e.deltaY<0?1.12:.89));},{passive:false});
 viewport.addEventListener("pointerdown",e=>{drag={x:e.clientX,y:e.clientY,px:panX,py:panY};viewport.setPointerCapture(e.pointerId);});
 viewport.addEventListener("pointermove",e=>{if(!drag||e.buttons!==1)return;panX=drag.px+(e.clientX-drag.x);panY=drag.py+(e.clientY-drag.y);applyZoom();});
 viewport.addEventListener("pointerup",()=>{drag=null;});viewport.addEventListener("pointercancel",()=>{drag=null;});
 applyZoom();
}
function rgbHex(c){return "#"+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0")).join("");}
function setZoom(z){zoom=Math.max(1,Math.min(4,z));applyZoom();}
function applyZoom(){const c=$(".artwork");if(c)c.style.transform="translate("+panX+"px,"+panY+"px) scale("+zoom+")";}
function restoreSaved(){if(typeof saved.source!=="string"||!saved.source.startsWith("data:image/"))return false;showLoading("Restoring your artwork…");imageFromData(saved.source).then(img=>{sourceImage=img;sourceName=saved.name||"My artwork";const result=segment(img,Math.max(6,Math.min(16,Number(saved.complexity)||14)));work={...result,source:saved.source,fills:saved.fills&&typeof saved.fills==="object"?saved.fills:{},complexity:saved.complexity||14};renderStudio();}).catch(gallery);return true;}
function start(){const css=document.createElement("style");css.textContent='*{box-sizing:border-box}html,body,#ua-game-root{margin:0;width:100%;height:100%;overflow:hidden}#ua-game-root{font-family:Inter,system-ui,sans-serif;color:#f4f0e8;background:#18251f}button{font:inherit;color:inherit;cursor:pointer}.library{height:100%;overflow:auto;padding:clamp(18px,4vw,42px);background:radial-gradient(ellipse at 78% 0%,#596b55,#293a30 55%,#17241e)}.library header{max-width:1000px;margin:0 auto 28px;display:flex;justify-content:space-between;align-items:center}.eyebrow,.library-foot,.hint,.palette-head{font:10px ui-monospace,monospace;letter-spacing:1.5px;color:#d7c49d}.library h1{font:500 clamp(42px,8vw,68px) Georgia,serif;margin:8px 0}.library header p{margin:0;color:#d5d9cd;font:italic 16px Georgia,serif}.mark{font-size:54px;color:#e8d4a6}.welcome{max-width:1000px;margin:auto;min-height:min(58vh,520px);display:grid;grid-template-columns:1.05fr .95fr;background:#f3eee3;color:#26372d;box-shadow:0 18px 48px #0004}.welcome>div:first-child{padding:clamp(24px,5vw,58px);display:flex;flex-direction:column;align-items:flex-start;justify-content:center}.welcome h2{font:500 clamp(29px,5vw,48px) Georgia,serif;line-height:1.08;margin:15px 0}.welcome p{max-width:440px;color:#667166;line-height:1.7;font-size:14px}.upload{position:relative;display:inline-flex;align-items:center;justify-content:center;padding:14px 22px;margin-top:20px;background:#304a38;color:#fff;border:0;font-weight:600}.upload input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.sample-art{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;background:radial-gradient(circle at 50% 45%,#e6d4a7,#9ba98c 55%,#425c48);color:#fff}.sample-bloom{font-size:clamp(130px,24vw,270px);line-height:1;text-shadow:0 8px 20px #24372b66}.sample-art span{font:10px ui-monospace,monospace;letter-spacing:2px}.library-foot{max-width:1000px;margin:18px auto;display:flex;justify-content:space-between}.studio{height:100%;display:flex;flex-direction:column;background:#17241e}.topbar{height:58px;flex:none;display:flex;align-items:center;gap:10px;padding:0 12px;background:#293a30;border-bottom:1px solid #566b56}.icon-btn{width:36px;height:36px;border:1px solid #6c8068;background:#354a3a;font-size:22px}.title{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.title strong{font:500 16px Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.title small{font:9px ui-monospace,monospace;letter-spacing:1.3px;color:#c8d0c0}.progress{height:28px;flex:none;display:flex;align-items:center;gap:10px;padding:0 14px;background:#223128}.progress-track{height:5px;flex:1;background:#46584a;border-radius:5px;overflow:hidden}.progress-fill{display:block;width:0;height:100%;background:#e5ca91;transition:width .2s}.progress-copy{font:10px ui-monospace,monospace;color:#e5ca91}.stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(ellipse,#35463a,#18251f 78%)}.canvas-viewport{width:min(100%,calc((100dvh - 190px)*.82));height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none}.artwork{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;box-shadow:0 8px 28px #0005;transform-origin:center center;touch-action:none}.zoom-controls{position:absolute;right:10px;bottom:12px;display:flex;flex-direction:column;gap:5px}.zoom-controls button{width:34px;height:34px;border:1px solid #829078;background:#263a2eeb;font-size:19px}.palette-dock{flex:none;background:#293a30;border-top:1px solid #62745d;padding:10px 12px max(10px,env(safe-area-inset-bottom))}.palette-head{display:flex;justify-content:space-between;margin-bottom:9px}.piece-copy{color:#d4d9ce}.swatches{display:flex;gap:8px;overflow-x:auto;padding:3px 2px 9px;scrollbar-width:thin}.swatch{flex:none;width:42px;height:50px;border:1px solid #647563;background:#354a3a;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px}.swatch i{width:23px;height:23px;border-radius:50%;background:var(--swatch);border:1px solid #f7f0e5}.swatch b{font:9px ui-monospace,monospace;color:#e7e0d0}.swatch.active{outline:2px solid #e9d09a;outline-offset:2px;background:#50654e}.hint{text-align:center;font-size:8px;color:#bdcbbb;padding-top:2px}.loading{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:25px;text-align:center;background:radial-gradient(ellipse,#425a45,#19261f)}.loading h2{font:500 25px Georgia,serif}.loading p{color:#d3d9cd;font-size:13px}.flower{font-size:55px;color:#e7d2a0}.primary{background:#314d38;color:#fff;border:0;padding:13px 20px;font-weight:600}@media(max-width:680px){.welcome{grid-template-columns:1fr;min-height:auto}.welcome>div:first-child{padding:27px 23px}.sample-art{min-height:180px}.sample-bloom{font-size:130px}.library-foot{font-size:8px;gap:12px}.canvas-viewport{width:100%}.topbar{height:52px}.swatch{width:38px;height:46px}.palette-dock{padding-left:8px;padding-right:8px}}';root.appendChild(css);}
start();
if(!restoreSaved())gallery();
api.emit("game_started",{game:"bloomcraft",version:6});
}});