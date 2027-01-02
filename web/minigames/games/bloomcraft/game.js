window.UA_MINIGAME.register({mount(root,api){
"use strict";
const $=s=>root.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const saved=api.getState()||{};
let sourceImage=null,sourceName="",work=null,selected=0,zoom=1,panX=0,panY=0,drag=null,pinch=null,undo=[],busy=false,canvasId="",saveChain=Promise.resolve(),saveSequence=0,saveStatus="saved",completionPromptShown=false;

function setSaveStatus(status){
 saveStatus=status;
 const button=$(".save-status");
 if(!button)return;
 button.textContent=status==="saving"?"SAVING…":status==="failed"?"SAVE FAILED · TAP TO RETRY":status==="saved"?"SAVED":"";
 button.dataset.state=status;
 button.disabled=status!=="failed";
}
function emitProgress(){
 const fills=JSON.parse(JSON.stringify(work?.fills||{}));
 api.setState({version:3,canvasId,name:sourceName,source:work?.source||"",fills,complexity:work?.complexity||100});
 if(!canvasId||!work)return Promise.resolve(true);
 const requestId=++saveSequence;
 const payload={canvasId,complexity:work.complexity,regionCount:work.regions.length,paletteCount:work.centers.length,fills};
 setSaveStatus("saving");
 saveChain=saveChain.catch(()=>false).then(()=>api.request("bloomcraft_save",payload)).then(()=>{
  if(requestId===saveSequence)setSaveStatus("saved");
  return true;
 }).catch(error=>{
  if(requestId===saveSequence)setSaveStatus("failed");
  return false;
 });
 return saveChain;
}
function imageFromData(data){return new Promise((resolve,reject)=>{const img=new Image();img.crossOrigin="anonymous";img.onload=()=>resolve(img);img.onerror=reject;img.src=data;});}
function readFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file);});}
function resizeDataUrl(img,maxSide=256,quality=.42){const scale=Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));c.getContext("2d").drawImage(img,0,0,c.width,c.height);return c.toDataURL("image/jpeg",quality);}
function rgbToLab(r,g,b){let R=r/255,G=g/255,B=b/255;R=R<=.04045?R/12.92:((R+.055)/1.055)**2.4;G=G<=.04045?G/12.92:((G+.055)/1.055)**2.4;B=B<=.04045?B/12.92:((B+.055)/1.055)**2.4;const x=(R*.4124564+G*.3575761+B*.1804375)/.95047,y=(R*.2126729+G*.7151522+B*.072175)/1,z=(R*.0193339+G*.119192+B*.9503041)/1.08883;const f=v=>v>.008856?Math.cbrt(v):7.787*v+16/116;const fx=f(x),fy=f(y),fz=f(z);return [116*fy-16,500*(fx-fy),200*(fy-fz)];}
function nearestLab(lab,centers){let best=0,dist=Infinity;for(let i=0;i<centers.length;i++){const c=centers[i],d=(lab[0]-c[0])**2+(lab[1]-c[1])**2+(lab[2]-c[2])**2;if(d<dist){dist=d;best=i;}}return best;}
function nearest(r,g,b,centers){return nearestLab(rgbToLab(r,g,b),centers.map(c=>rgbToLab(c[0],c[1],c[2])));}
function nearestCoherentColor(lab,centerLabs){
 const fallback=nearestLab(lab,centerLabs),chroma=Math.hypot(lab[1],lab[2]);
 // Keep neutral highlights and shadows flexible; constrain only clearly chromatic regions.
 if(chroma<22)return fallback;
 const hue=Math.atan2(lab[2],lab[1])*180/Math.PI;
 let best=-1,bestDistance=Infinity;
 for(let i=0;i<centerLabs.length;i++){
  const c=centerLabs[i],centerChroma=Math.hypot(c[1],c[2]);
  if(centerChroma<18)continue;
  const centerHue=Math.atan2(c[2],c[1])*180/Math.PI;
  const delta=Math.abs(((hue-centerHue+540)%360)-180);
  if(delta>58)continue;
  const d=(lab[0]-c[0])**2+(lab[1]-c[1])**2+(lab[2]-c[2])**2;
  if(d<bestDistance){bestDistance=d;best=i;}
 }
 return best>=0?best:fallback;
}
function quantize(data,k){
 const px=data.data,n=data.width*data.height,centers=[],sample=[];
 // Build a deterministic, perceptually-spread seed set. The old RGB-threshold
 // initializer could stop early, then pad the palette with copies of color 1.
 const stride=Math.max(1,Math.floor(n/12000));
 for(let i=0;i<n;i+=stride){const p=i*4;if(px[p+3]<32)continue;sample.push([px[p],px[p+1],px[p+2]]);}
 if(!sample.length)sample.push([128,128,128]);
 const sampleLabs=sample.map(c=>rgbToLab(c[0],c[1],c[2]));
 const nearestDist=new Float64Array(sample.length);nearestDist.fill(Infinity);
 let chosen=0;
 for(let j=0;j<k;j++){
  const c=sample[chosen];centers.push(c.slice());const lab=sampleLabs[chosen];
  for(let i=0;i<sample.length;i++){const q=sampleLabs[i],d=(q[0]-lab[0])**2+(q[1]-lab[1])**2+(q[2]-lab[2])**2;if(d<nearestDist[i])nearestDist[i]=d;}
  let farthest=-1;chosen=0;for(let i=0;i<nearestDist.length;i++)if(nearestDist[i]>farthest){farthest=nearestDist[i];chosen=i;}
 }
 // Refine centers on the bounded sample, not every full-resolution pixel.
 // This keeps 100-color processing practical on mobile devices.
 for(let iter=0;iter<12;iter++){
  const labs=centers.map(c=>rgbToLab(c[0],c[1],c[2])),sums=Array.from({length:k},()=>[0,0,0,0]);
  for(let i=0;i<sample.length;i++){const j=nearestLab(sampleLabs[i],labs),c=sample[i],s=sums[j];s[0]+=c[0];s[1]+=c[1];s[2]+=c[2];s[3]++;}
  for(let j=0;j<k;j++)if(sums[j][3])centers[j]=sums[j].slice(0,3).map(v=>v/sums[j][3]);
  else{
   const current=centers.map(c=>rgbToLab(c[0],c[1],c[2]));let pick=0,worst=-1;
   for(let i=0;i<sample.length;i++){const lab=sampleLabs[i],nearest=current[nearestLab(lab,current)],err=(lab[0]-nearest[0])**2+(lab[1]-nearest[1])**2+(lab[2]-nearest[2])**2;if(err>worst){worst=err;pick=i;}}
   centers[j]=sample[pick].slice();
  }
 }
 const labs=centers.map(c=>rgbToLab(c[0],c[1],c[2])),bins=new Uint8Array(n);
 for(let i=0;i<n;i++){const p=i*4;bins[i]=nearestLab(rgbToLab(px[p],px[p+1],px[p+2]),labs);}
 return {bins,centers};
}
function segment(img,k){
 const scale=Math.min(1,640/Math.max(img.naturalHeight,img.naturalWidth)),w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale)),n=w*h;
 const c=document.createElement("canvas");c.width=w;c.height=h;const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,w,h);
 const original=ctx.getImageData(0,0,w,h),px=original.data,{centers}=quantize(original,k);
 const target=Math.max(420,Math.round(420+k*2.4)),step=Math.max(5.5,Math.sqrt(n/target)),seeds=[];
 for(let y=step/2;y<h;y+=step)for(let x=step/2;x<w;x+=step){let bx=Math.round(x),by=Math.round(y),best=Infinity;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=Math.max(1,Math.min(w-2,bx+dx)),yy=Math.max(1,Math.min(h-2,by+dy)),p=(yy*w+xx)*4,g=Math.abs(px[p-4]-px[p+4])+Math.abs(px[p-w*4]-px[p+w*4])+Math.abs(px[p-3]-px[p+5])+Math.abs(px[p-w*4+1]-px[p+w*4+1]);if(g<best){best=g;bx=xx;by=yy;}}const p=(by*w+bx)*4;seeds.push({x:bx,y:by,r:px[p],g:px[p+1],b:px[p+2]});}
 if(!seeds.length){const x=Math.floor((w-1)/2),y=Math.floor((h-1)/2),p=(y*w+x)*4;seeds.push({x,y,r:px[p],g:px[p+1],b:px[p+2]});}
 const labels=new Int32Array(n),dist=new Float32Array(n),compact=18,spatialWeight=compact*compact/(step*step);
 for(let iter=0;iter<6;iter++){dist.fill(Infinity);labels.fill(-1);for(let si=0;si<seeds.length;si++){const s=seeds[si],xmin=Math.max(0,Math.floor(s.x-2*step)),xmax=Math.min(w-1,Math.ceil(s.x+2*step)),ymin=Math.max(0,Math.floor(s.y-2*step)),ymax=Math.min(h-1,Math.ceil(s.y+2*step));for(let y=ymin;y<=ymax;y++)for(let x=xmin;x<=xmax;x++){const i=y*w+x,p=i*4,dr=px[p]-s.r,dg=px[p+1]-s.g,db=px[p+2]-s.b,dx=x-s.x,dy=y-s.y,d=dr*dr+dg*dg+db*db+spatialWeight*(dx*dx+dy*dy);if(d<dist[i]){dist[i]=d;labels[i]=si;}}}
  const sums=seeds.map(()=>[0,0,0,0,0,0]);for(let i=0;i<n;i++){const si=labels[i];if(si<0)continue;const p=i*4,t=sums[si];t[0]+=i%w;t[1]+=(i/w)|0;t[2]+=px[p];t[3]+=px[p+1];t[4]+=px[p+2];t[5]++;}for(let si=0;si<seeds.length;si++){const t=sums[si];if(t[5])seeds[si]={x:t[0]/t[5],y:t[1]/t[5],r:t[2]/t[5],g:t[3]/t[5],b:t[4]/t[5]};}
 }
 for(let i=0;i<n;i++)if(labels[i]<0){const x=i%w,y=(i/w)|0;let best=Infinity,chosen=0;for(let si=0;si<seeds.length;si++){const s=seeds[si],dx=x-s.x,dy=y-s.y,d=dx*dx+dy*dy;if(d<best){best=d;chosen=si;}}labels[i]=chosen;}
 const connected=new Int32Array(n);connected.fill(-1);const queue=new Int32Array(n),regions=[];
 for(let start=0;start<n;start++){if(connected[start]>=0)continue;const id=regions.length,seed=labels[start];let head=0,tail=0,sumR=0,sumG=0,sumB=0,sumX=0,sumY=0;queue[tail++]=start;connected[start]=id;while(head<tail){const p=queue[head++],x=p%w,y=(p/w)|0,q=p*4;sumR+=px[q];sumG+=px[q+1];sumB+=px[q+2];sumX+=x;sumY+=y;const ns=[x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1];for(const z of ns)if(z>=0&&connected[z]<0&&labels[z]===seed){connected[z]=id;queue[tail++]=z;}}regions.push({id,count:tail,cx:sumX/tail,cy:sumY/tail,r:sumR/tail,g:sumG/tail,b:sumB/tail});}
 const minSize=Math.max(80,Math.round(n*.00022)),members=regions.map(()=>[]);for(let i=0;i<n;i++)members[connected[i]].push(i);
 for(const region of regions){if(region.count>=minSize)continue;let best=-1,bestCost=Infinity;for(const i of members[region.id]){const x=i%w,y=(i/w)|0,ns=[x?i-1:-1,x<w-1?i+1:-1,y?i-w:-1,y<h-1?i+w:-1];for(const z of ns)if(z>=0&&connected[z]!==region.id){const other=regions[connected[z]];if(other.count<minSize)continue;const dr=region.r-other.r,dg=region.g-other.g,db=region.b-other.b,cost=dr*dr+dg*dg+db*db;if(cost<bestCost){bestCost=cost;best=other.id;}}}if(best>=0)for(const i of members[region.id])connected[i]=best;}
 const remap=new Map();for(let i=0;i<n;i++)if(!remap.has(connected[i]))remap.set(connected[i],remap.size);const finalLabels=new Int32Array(n);for(let i=0;i<n;i++)finalLabels[i]=remap.get(connected[i]);
 const finalRegions=Array.from({length:remap.size},(_,id)=>({id,count:0,cx:0,cy:0,r:0,g:0,b:0,bin:0}));for(let i=0;i<n;i++){const r=finalRegions[finalLabels[i]],p=i*4;r.count++;r.cx+=i%w;r.cy+=(i/w)|0;r.r+=px[p];r.g+=px[p+1];r.b+=px[p+2];}for(const r of finalRegions){r.cx/=r.count;r.cy/=r.count;r.r/=r.count;r.g/=r.count;r.b/=r.count;r.bin=nearestCoherentColor(rgbToLab(r.r,r.g,r.b),centers.map(c=>rgbToLab(c[0],c[1],c[2])));}
  return {w,h,labels:finalLabels,regions:finalRegions,centers,original:px};
}
function makeWork(img,data,name,complexity=100,canvas=null,existingFills={}){
 completionPromptShown=false;busy=true;showLoading("Preparing artwork…");setTimeout(()=>{
 try{const result=segment(img,complexity);const compact=canvas? "":resizeDataUrl(img,180,.38);work={...result,fills:existingFills&&typeof existingFills==="object"?existingFills:{},complexity,source:compact.length<14000?compact:""};sourceImage=img;sourceName=name;canvasId=canvas?.id||"";selected=0;undo=[];zoom=1;panX=panY=0;renderStudio();emitProgress();}
 catch(e){showError("This image could not be processed. Try another image.");}
 finally{busy=false;}
 },20);
}
function showLoading(msg){root.innerHTML='<div class="loading"><div class="flower">✿</div><h2>'+esc(msg)+'</h2></div>';}
function showError(msg){root.innerHTML='<div class="loading"><h2>Something went wrong</h2><p>'+esc(msg)+'</p><button class="primary" data-home>Back to gallery</button></div>';root.querySelector("[data-home]").onclick=gallery;}
async function renderGalleryPreview(item,image){
 const fills=item.session?.fills&&typeof item.session.fills==="object"?item.session.fills:{};
 if(!Object.keys(fills).length)return;
 try{
  const img=await imageFromData(item.image_url);
  const result=segment(img,Number(item.session?.complexity)||100);
  const preview=document.createElement("canvas");preview.width=result.w;preview.height=result.h;
  const ctx=preview.getContext("2d"),overlay=document.createElement("canvas");overlay.width=result.w;overlay.height=result.h;
  const maskCtx=overlay.getContext("2d"),pixels=maskCtx.createImageData(result.w,result.h),data=pixels.data,base=result.original;
  for(let i=0;i<result.labels.length;i++){
   const id=result.labels[i],p=i*4;
   if(fills[id]!==undefined){data[p+3]=0;continue;}
   const gray=Math.round(base[p]*.299+base[p+1]*.587+base[p+2]*.114);
   data[p]=gray;data[p+1]=gray;data[p+2]=gray;data[p+3]=255;
  }
  maskCtx.putImageData(pixels,0,0);
  const outW=Math.min(960,img.naturalWidth),outH=Math.max(1,Math.round(outW*img.naturalHeight/img.naturalWidth));
  preview.width=outW;preview.height=outH;
  ctx.drawImage(img,0,0,outW,outH);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(overlay,0,0,outW,outH);
  image.src=preview.toDataURL("image/jpeg",.84);
  image.classList.remove("canvas-progress-pending");
  image.classList.add("canvas-started");
 }catch(error){
  // Keep the pending preview grayscale rather than exposing untouched full-color art.
 }
}
function renderGallery(canvases){
 canvases=Array.isArray(canvases)?canvases:[];
 const list=$(".canvas-grid");
 if(!list)return;
 if(!canvases.length){list.innerHTML='<p class="empty-library">No community canvases yet.</p>';return;}
 list.innerHTML=canvases.map(item=>{
  const fills=item.session?.fills&&typeof item.session.fills==="object"?item.session.fills:{};
  const started=Number(item.session?.completed_regions||0)>0||Object.keys(fills).length>0;
  return '<button type="button" class="canvas-card" data-canvas-id="'+esc(item.id)+'" aria-label="'+esc(item.title)+'"><img class="'+(started?'canvas-progress-pending':'canvas-unstarted')+'" src="'+esc(item.image_url)+'" alt="" loading="lazy"><span class="canvas-card-title">'+esc(item.title)+'</span></button>';
 }).join("");
 list.querySelectorAll("[data-canvas-id]").forEach(button=>{
  button.onclick=()=>openCommunityCanvas(button.dataset.canvasId);
  const item=canvases.find(canvas=>canvas.id===button.dataset.canvasId),image=button.querySelector("img");
  if(item&&image&&item.session?.fills&&Object.keys(item.session.fills).length)renderGalleryPreview(item,image);
 });
}
async function openCommunityCanvas(id){
 try{showLoading("Opening canvas…");const result=await api.request("bloomcraft_load",{canvasId:id});const img=await imageFromData(result.canvas.image_url);makeWork(img,"",result.canvas.title,result.session?.complexity||100,result.canvas,result.session?.fills||{});}
 catch(error){showError(error instanceof Error?error.message:"Canvas could not be opened.");}
}
function gallery(){
 canvasId="";
 root.innerHTML='<div class="library"><header><div><h1>Bloomcraft</h1></div><span class="mark">✿</span></header><section class="upload-row"><label class="upload primary">＋ Open my canvas<input type="file" accept="image/png,image/jpeg,image/webp" data-upload></label><input class="canvas-title-input" type="text" maxlength="100" placeholder="Canvas title (optional)" data-title><label class="share-choice"><input type="checkbox" data-share checked> Share this canvas with the community</label></section><section class="gallery-section"><h2>Community canvases</h2><div class="canvas-grid"><p class="empty-library">Loading canvases…</p></div></section></div>';
 const upload=$("[data-upload]");
 upload.onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>18*1024*1024){showError("Please choose an image smaller than 18 MB.");return;}try{const share=$("[data-share]")?.checked??true;const title=$("[data-title]")?.value?.trim()||file.name;const data=await readFile(file),img=await imageFromData(data);showLoading("Publishing canvas…");let canvas=null;if(share)canvas=await api.request("bloomcraft_publish",{file,title,width:img.naturalWidth,height:img.naturalHeight});makeWork(img,data,title,100,canvas,{});}catch(error){showError(error instanceof Error?error.message:"Canvas could not be published.");}};
 api.request("bloomcraft_list",{}).then(renderGallery).catch(error=>{const list=$(".canvas-grid");if(list)list.innerHTML='<p class="empty-library">'+esc(error instanceof Error?error.message:"Community canvases could not be loaded.")+'</p>';});
}
function renderCanvas(reveal=null){
 const canvas=$(".artwork"),ctx=canvas.getContext("2d"),w=work.w,h=work.h;
 // Keep the segmentation grid compact, but render the visible artwork at close
 // to its source resolution so zooming does not magnify the 640px work image.
 const sourceScale=Math.min(sourceImage.naturalWidth/w,sourceImage.naturalHeight/h);
 const renderScale=Math.max(1,Math.min(4,2560/Math.max(w,h),sourceScale));
 const outW=Math.round(w*renderScale),outH=Math.round(h*renderScale),scaleX=outW/w,scaleY=outH/h;
 const mask=document.createElement("canvas");mask.width=w;mask.height=h;
 const maskCtx=mask.getContext("2d"),out=maskCtx.createImageData(w,h),data=out.data,base=work.original,filled=work.fills;
 for(let i=0;i<work.labels.length;i++){
  const id=work.labels[i],region=work.regions[id],p=i*4;
  if(filled[id]!==undefined){data[p+3]=0;continue;}
  const gray=Math.round(base[p]*.299+base[p+1]*.587+base[p+2]*.114),active=region.bin===selected;
  data[p]=Math.min(255,gray+(active?62:26));
  data[p+1]=Math.min(255,gray+(active?42:26));
  data[p+2]=Math.min(255,gray+(active?8:26));
  data[p+3]=255;
 }
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,id=work.labels[i];
  if(work.labels[i-1]!==id||work.labels[i+1]!==id||work.labels[i-w]!==id||work.labels[i+w]!==id){
   const p=i*4,active=work.regions[id].bin===selected&&filled[id]===undefined;
   data[p]=active?226:Math.round(data[p]*.58);
   data[p+1]=active?190:Math.round(data[p+1]*.58);
   data[p+2]=active?111:Math.round(data[p+2]*.58);
  }
 }
 maskCtx.putImageData(out,0,0);
 canvas.width=outW;canvas.height=outH;
 ctx.imageSmoothingEnabled=true;
 ctx.drawImage(sourceImage,0,0,outW,outH);
 // Nearest-neighbor mask scaling keeps tile edges crisp while the original
 // source image underneath retains its photographic/illustrative detail.
 ctx.imageSmoothingEnabled=false;
 ctx.drawImage(mask,0,0,outW,outH);
 ctx.save();ctx.scale(scaleX,scaleY);
 ctx.font="bold "+Math.max(8,Math.min(12,w/34))+"px system-ui";
 ctx.textAlign="center";ctx.textBaseline="middle";
 for(const r of work.regions){
  if(r.count<Math.max(75,w*h*.0009)||filled[r.id]!==undefined)continue;
  ctx.fillStyle="rgba(28,35,31,.68)";ctx.fillText(String(r.bin+1),r.cx,r.cy);
 }
 ctx.restore();
}
function hex(s){return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];}
function updateHud(){const done=Object.keys(work.fills).length,total=work.regions.length,pct=Math.round(done/total*100);$(".progress-copy").textContent=pct+"%";$(".progress-fill").style.width=pct+"%";$(".piece-copy").textContent=done.toLocaleString()+" / "+total.toLocaleString()+" tiles";renderSwatches();}
function renderSwatches(){const sw=$(".swatches");if(!sw)return;const totals=work.centers.map((_,i)=>work.regions.filter(r=>r.bin===i).length),left=work.centers.map((_,i)=>work.regions.filter(r=>r.bin===i&&work.fills[r.id]===undefined).length),live=left.map((count,i)=>count>0?i:-1).filter(i=>i>=0);if(!live.includes(selected)&&live.length){const right=live.find(i=>i>selected);selected=right??live.filter(i=>i<selected).at(-1)??live[0];}sw.innerHTML=live.map(i=>{const pct=totals[i]?left[i]/totals[i]*100:0,c=work.centers[i];return '<button class="swatch '+(i===selected?"active":"")+'" data-color="'+i+'" style="--swatch:'+rgbHex(c)+';--remain:'+pct+'" title="Color '+(i+1)+' · '+left[i]+' tiles remaining"><i></i><b>'+left[i]+'</b><small>'+(i+1)+'</small></button>';}).join("");sw.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{selected=Number(b.dataset.color);sw.querySelectorAll(".swatch").forEach(x=>x.classList.toggle("active",x===b));renderSwatches();renderCanvas();$(".hint").textContent="COLOR "+(selected+1)+" SELECTED · TAP MATCHING TILES";});centerSelectedSwatch();}
function centerSelectedSwatch(){const sw=$(".swatches"),active=sw?.querySelector(".swatch.active");if(!sw||!active)return;const left=active.offsetLeft+active.offsetWidth/2-sw.clientWidth/2;sw.scrollLeft=Math.max(0,Math.min(sw.scrollWidth-sw.clientWidth,left));}
function showCompletionPrompt(){
 if(completionPromptShown)return;
 completionPromptShown=true;
 const overlay=document.createElement("section");overlay.className="completion-prompt";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-label","Canvas completed");
 overlay.innerHTML='<div class="completion-card"><span class="completion-flower">✿</span><h2>Hooray!</h2><p>You completed this canvas.</p><button type="button" class="primary" data-completion-ok>Okay</button></div>';
 root.append(overlay);
 overlay.querySelector("[data-completion-ok]").onclick=()=>overlay.remove();
}
function renderStudio(){
 root.innerHTML='<div class="studio"><header class="topbar"><button class="icon-btn" data-home aria-label="Gallery">‹</button><div class="title"><strong>'+esc(sourceName||"My artwork")+'</strong><small>COLOR BY NUMBER</small></div><button class="icon-btn" data-undo aria-label="Undo">↶</button><button class="icon-btn" data-reset aria-label="Reset">↻</button></header><div class="progress"><div class="progress-track"><i class="progress-fill"></i></div><span class="progress-copy">0%</span><button type="button" class="save-status" data-state="saved" disabled aria-live="polite">SAVED</button></div><main class="stage"><div class="canvas-viewport"><canvas class="artwork"></canvas></div><div class="zoom-controls"><button data-zoom-out>−</button><button data-zoom-in>＋</button><button data-zoom-reset>⤢</button></div></main><footer class="palette-dock"><div class="palette-head"><span>PALETTE</span><span class="piece-copy"></span></div><div class="swatches"></div><div class="hint">CHOOSE A NUMBER · TAP MATCHING REGIONS</div></footer></div>';
 renderCanvas();updateHud();
 $(".canvas-viewport").onclick=e=>{if(suppressTap){suppressTap=false;return;}const rect=$(".artwork").getBoundingClientRect(),x=Math.floor((e.clientX-rect.left)/rect.width*work.w),y=Math.floor((e.clientY-rect.top)/rect.height*work.h);if(x<0||y<0||x>=work.w||y>=work.h)return;const tapRadius=Math.max(2.5,Math.min(work.w,work.h)*.0065/zoom),tapRadiusSq=tapRadius*tapRadius;const previousDone=Object.keys(work.fills).length;const touched=new Set();const minX=Math.max(0,Math.floor(x-tapRadius)),maxX=Math.min(work.w-1,Math.ceil(x+tapRadius)),minY=Math.max(0,Math.floor(y-tapRadius)),maxY=Math.min(work.h-1,Math.ceil(y+tapRadius));for(let yy=minY;yy<=maxY;yy++){const dy=yy-y,remain=tapRadiusSq-dy*dy;if(remain<0)continue;const span=Math.sqrt(remain),from=Math.max(minX,Math.ceil(x-span)),to=Math.min(maxX,Math.floor(x+span));for(let xx=from;xx<=to;xx++){const id=work.labels[yy*work.w+xx];if(work.fills[id]===undefined&&work.regions[id].bin===selected)touched.add(id);}}const tappedId=work.labels[y*work.w+x],tappedRegion=work.regions[tappedId];if(tappedRegion.bin===selected&&work.fills[tappedId]===undefined)touched.add(tappedId);if(touched.size){undo.push({...work.fills});if(undo.length>40)undo.shift();for(const id of touched)work.fills[id]=selected;renderCanvas();updateHud();$(".hint").textContent=touched.size>1?"FILLED "+touched.size+" REGIONS IN TAP RADIUS":"COLOR "+(selected+1)+" APPLIED";const remaining=work.regions.some(r=>r.bin===selected&&work.fills[r.id]===undefined);if(!remaining){renderSwatches();renderCanvas();}emitProgress();if(previousDone<work.regions.length&&Object.keys(work.fills).length>=work.regions.length)showCompletionPrompt();}else if(tappedRegion.bin!==selected){$(".hint").textContent="THIS AREA NEEDS COLOR "+(tappedRegion.bin+1)+" — SELECT THAT NUMBER";}else{$(".hint").textContent="THAT AREA IS ALREADY FILLED";}};
 $("[data-home]").onclick=async()=>{if(canvasId)await emitProgress();gallery();};$(".save-status").onclick=()=>{if(saveStatus==="failed")emitProgress();};$("[data-undo]").onclick=()=>{if(undo.length){work.fills=undo.pop();renderCanvas();updateHud();emitProgress();}};
 $("[data-reset]").onclick=()=>{undo.push({...work.fills});work.fills={};renderCanvas();updateHud();emitProgress();};
 $("[data-zoom-in]").onclick=()=>setZoom(zoom*1.22);$("[data-zoom-out]").onclick=()=>setZoom(zoom/1.22);$("[data-zoom-reset]").onclick=()=>{zoom=1;panX=panY=0;applyZoom();};
 const viewport=$(".canvas-viewport"),pointers=new Map();let gesture=null,suppressTap=false;
 viewport.addEventListener("wheel",e=>{e.preventDefault();const rect=viewport.getBoundingClientRect(),fx=e.clientX-rect.left-rect.width/2,fy=e.clientY-rect.top-rect.height/2;zoomAt(zoom*(e.deltaY<0?1.12:.89),fx,fy);},{passive:false});
 viewport.addEventListener("pointerdown",e=>{viewport.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===1){gesture={kind:"pan",x:e.clientX,y:e.clientY,px:panX,py:panY,moved:false};}else if(pointers.size===2){const pts=[...pointers.values()],dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y,rect=viewport.getBoundingClientRect();gesture={kind:"pinch",distance:Math.max(1,Math.hypot(dx,dy)),zoom,panX,panY,midX:(pts[0].x+pts[1].x)/2-rect.left-rect.width/2,midY:(pts[0].y+pts[1].y)/2-rect.top-rect.height/2};suppressTap=true;}});
 viewport.addEventListener("pointermove",e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size>=2&&gesture?.kind==="pinch"){const pts=[...pointers.values()],dx=pts[1].x-pts[0].x,dy=pts[1].y-pts[0].y,rect=viewport.getBoundingClientRect(),midX=(pts[0].x+pts[1].x)/2-rect.left-rect.width/2,midY=(pts[0].y+pts[1].y)/2-rect.top-rect.height/2,next=Math.max(1,Math.min(5,gesture.zoom*Math.hypot(dx,dy)/gesture.distance));const contentX=(gesture.midX-gesture.panX)/gesture.zoom,contentY=(gesture.midY-gesture.panY)/gesture.zoom;zoom=next;panX=midX-contentX*zoom;panY=midY-contentY*zoom;applyZoom();}else if(pointers.size===1&&gesture?.kind==="pan"&&zoom>1){const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(Math.hypot(dx,dy)>7){gesture.moved=true;suppressTap=true;}if(gesture.moved){panX=gesture.px+dx;panY=gesture.py+dy;applyZoom();}}});
 const endPointer=e=>{pointers.delete(e.pointerId);if(pointers.size===0){if(gesture?.moved)suppressTap=true;gesture=null;}else if(pointers.size===1){const p=[...pointers.values()][0];gesture={kind:"pan",x:p.x,y:p.y,px:panX,py:panY,moved:true};}};
 viewport.addEventListener("pointerup",endPointer);viewport.addEventListener("pointercancel",endPointer);
 function zoomAt(next,fx,fy){const old=zoom;next=Math.max(1,Math.min(5,next));const cx=(fx-panX)/old,cy=(fy-panY)/old;zoom=next;panX=fx-cx*zoom;panY=fy-cy*zoom;if(zoom===1){panX=0;panY=0;}applyZoom();}
 applyZoom();
}

function rgbHex(c){return "#"+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,"0")).join("");}
function setZoom(z){zoom=Math.max(1,Math.min(5,z));if(zoom===1){panX=0;panY=0;}applyZoom();}
function applyZoom(){const c=$(".artwork");if(c)c.style.transform="translate("+panX+"px,"+panY+"px) scale("+zoom+")";}
function restoreSaved(){if(typeof saved.source!=="string"||!saved.source.startsWith("data:image/"))return false;showLoading("Restoring your artwork…");imageFromData(saved.source).then(img=>{sourceImage=img;sourceName=saved.name||"My artwork";const result=segment(img,100);work={...result,source:saved.source,fills:saved.fills&&typeof saved.fills==="object"?saved.fills:{},complexity:100};renderStudio();}).catch(gallery);return true;}
function start(){const css=document.createElement("style");css.textContent='*{box-sizing:border-box}html,body,#ua-game-root{margin:0;width:100%;height:100%;overflow:hidden}#ua-game-root{font-family:Inter,system-ui,sans-serif;color:#f4f0e8;background:#18251f}button{font:inherit;color:inherit;cursor:pointer}.library{height:100%;overflow:auto;padding:clamp(18px,4vw,42px);background:radial-gradient(ellipse at 78% 0%,#596b55,#293a30 55%,#17241e)}.library header{max-width:1000px;margin:0 auto 28px;display:flex;justify-content:space-between;align-items:center}.eyebrow,.library-foot,.hint,.palette-head{font:10px ui-monospace,monospace;letter-spacing:1.5px;color:#d7c49d}.library h1{font:500 clamp(42px,8vw,68px) Georgia,serif;margin:8px 0}.library header p{margin:0;color:#d5d9cd;font:italic 16px Georgia,serif}.mark{font-size:54px;color:#e8d4a6}.welcome{max-width:1000px;margin:auto;min-height:min(58vh,520px);display:grid;grid-template-columns:1.05fr .95fr;background:#f3eee3;color:#26372d;box-shadow:0 18px 48px #0004}.welcome>div:first-child{padding:clamp(24px,5vw,58px);display:flex;flex-direction:column;align-items:flex-start;justify-content:center}.welcome h2{font:500 clamp(29px,5vw,48px) Georgia,serif;line-height:1.08;margin:15px 0}.welcome p{max-width:440px;color:#667166;line-height:1.7;font-size:14px}.upload{position:relative;display:inline-flex;align-items:center;justify-content:center;padding:14px 22px;margin-top:20px;background:#304a38;color:#fff;border:0;font-weight:600}.upload input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.sample-art{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;background:radial-gradient(circle at 50% 45%,#e6d4a7,#9ba98c 55%,#425c48);color:#fff}.sample-bloom{font-size:clamp(130px,24vw,270px);line-height:1;text-shadow:0 8px 20px #24372b66}.sample-art span{font:10px ui-monospace,monospace;letter-spacing:2px}.library-foot{max-width:1000px;margin:18px auto;display:flex;justify-content:space-between}.studio{height:100%;display:flex;flex-direction:column;background:#17241e}.topbar{height:58px;flex:none;display:flex;align-items:center;gap:10px;padding:0 12px;background:#293a30;border-bottom:1px solid #566b56}.icon-btn{width:36px;height:36px;border:1px solid #6c8068;background:#354a3a;font-size:22px}.title{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.title strong{font:500 16px Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.title small{font:9px ui-monospace,monospace;letter-spacing:1.3px;color:#c8d0c0}.progress{height:28px;flex:none;display:flex;align-items:center;gap:10px;padding:0 14px;background:#223128}.progress-track{height:5px;flex:1;background:#46584a;border-radius:5px;overflow:hidden}.progress-fill{display:block;width:0;height:100%;background:#e5ca91;transition:width .2s}.progress-copy{font:10px ui-monospace,monospace;color:#e5ca91}.save-status{flex:none;border:0;background:transparent;padding:4px 0 4px 8px;color:#bdcbbb;font:9px ui-monospace,monospace;white-space:nowrap}.save-status[data-state="failed"]{color:#ffd08a;text-decoration:underline}.save-status:disabled{opacity:1}.stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(ellipse,#35463a,#18251f 78%)} .share-choice{display:flex;align-items:center;gap:8px;margin-top:10px;color:#e8e0ce;font-size:12px}.share-choice input{width:18px;height:18px;accent-color:#e5ca91}.gallery-section{max-width:1000px;margin:26px auto 0}.gallery-section h2{font:500 24px Georgia,serif;color:#f3eee3}.canvas-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}.canvas-card{position:relative;display:block;width:100%;overflow:hidden;padding:0;aspect-ratio:16/5;min-width:0;border:1px solid #71806d;background:#25382b;text-align:left}.canvas-card img{display:block;width:100%;height:100%;object-fit:cover;filter:grayscale(1);transition:filter .2s}.canvas-card img.canvas-started{filter:grayscale(0)}.canvas-card img.canvas-progress-pending{filter:grayscale(1)}.canvas-card-title{position:absolute;inset:auto 0 0;padding:34px 11px 11px;background:linear-gradient(transparent,#07100de8);color:#fff;font:500 15px Georgia,serif;line-height:1.2}.completion-prompt{position:absolute;inset:0;z-index:8;display:grid;place-items:center;padding:18px;background:#07100dbb}.completion-card{width:min(100%,300px);padding:25px 22px 22px;text-align:center;background:#f3eee3;color:#26372d;box-shadow:0 16px 50px #0007}.completion-flower{font-size:30px;color:#8b9873}.completion-card h2{font:500 30px Georgia,serif;margin:8px 0}.completion-card p{margin:0 0 18px;color:#667166;font-size:13px}.canvas-viewport{position:relative;width:min(100%,calc((100dvh - 190px)*.82));height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;touch-action:none}.artwork{display:block;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;box-shadow:0 8px 28px #0005;transform-origin:center center;touch-action:none}.zoom-controls{position:absolute;right:10px;bottom:12px;display:flex;flex-direction:column;gap:5px}.zoom-controls button{width:34px;height:34px;border:1px solid #829078;background:#263a2eeb;font-size:19px}.palette-dock{flex:none;background:#293a30;border-top:1px solid #62745d;padding:10px 12px max(10px,env(safe-area-inset-bottom))}.palette-head{display:flex;justify-content:space-between;margin-bottom:9px}.piece-copy{color:#d4d9ce}.swatches{display:flex;align-items:center;gap:12px;overflow-x:auto;padding:8px max(12px,calc(50% - 36px)) 14px;scrollbar-width:thin;scroll-behavior:auto;overscroll-behavior-inline:contain}.swatch{position:relative;flex:none;width:50px;height:66px;border:0;border-radius:0;padding:0 0 16px;background:none;display:flex;align-items:center;justify-content:center;transition:width .18s,height .18s,transform .18s}.swatch i{display:block;width:46px;height:46px;flex:none;border-radius:50%;background:conic-gradient(var(--swatch) 0 100%);border:3px solid #f7f0e5;box-shadow:0 0 0 3px #526252;transition:width .18s,height .18s,box-shadow .18s}.swatch b{position:absolute;top:0;left:0;right:0;height:50px;display:grid;place-items:center;font:700 10px ui-monospace,monospace;color:#fff;text-shadow:0 1px 3px #000,0 0 4px #000;pointer-events:none}.swatch small{position:absolute;bottom:0;left:0;right:0;text-align:center;font:10px ui-monospace,monospace;color:#e7e0d0;white-space:nowrap}.swatch.active{width:72px;height:78px;transform:none}.swatch.active i{width:64px;height:64px;border-width:3px;box-shadow:0 0 0 3px #e8d09a,0 0 15px #f4dfb2aa}.swatch.active b{height:64px;font-size:12px}.swatch.active small{font-size:10px;color:#f3dca8;font-weight:700}.hint{text-align:center;font-size:8px;color:#bdcbbb;padding-top:2px}.loading{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:25px;text-align:center;background:radial-gradient(ellipse,#425a45,#19261f)}.loading h2{font:500 25px Georgia,serif}.loading p{color:#d3d9cd;font-size:13px}.flower{font-size:55px;color:#e7d2a0}.primary{background:#314d38;color:#fff;border:0;padding:13px 20px;font-weight:600}@media(max-width:680px){.welcome{grid-template-columns:1fr;min-height:auto}.welcome>div:first-child{padding:27px 23px}.sample-art{min-height:180px}.sample-bloom{font-size:130px}.library-foot{font-size:8px;gap:12px}.canvas-viewport{width:100%}.topbar{height:52px}.swatch{width:50px;height:66px}.palette-dock{padding-left:8px;padding-right:8px}}';document.head.appendChild(css);}
start();
if(saved.canvasId){openCommunityCanvas(saved.canvasId);}else if(!restoreSaved()){gallery();}
api.emit("game_started",{game:"bloomcraft",version:7});
}});