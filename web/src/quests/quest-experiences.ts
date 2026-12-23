import { requireSupabase } from "../lib/supabase";
import { getPlayerAssetUrl, preparePlayerImage, uploadPlayerAsset, deletePlayerAssets } from "../services/playerProfiles";

type QuestPage = { id: string; title: string; status: string; creator_id: string };
type Attempt = { id: string; room_id: string; outcome: "pending" | "success" | "failure"; started_at: string; completed_at: string | null };
type AttemptSideQuest = { id: string; attempt_id: string; player_id: string | null; sidequest_name: string; sidequest_description: string; outcome: "pending" | "success" | "failure" };
type Experience = { id: string; quest_id: string; attempt_id: string; author_id: string; story: string; photo_path: string | null; created_at: string };
type ExperienceState = { userId: string; loading: boolean; error: string; attempts: Attempt[]; sidequests: AttemptSideQuest[]; experiences: Experience[]; names: Record<string,string> };
const states = new Map<string,ExperienceState>();
export function resetQuestExperienceState():void{states.clear();}
function client(){return requireSupabase();}
function esc(value:unknown):string{return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]!));}
function dateLabel(value:string):string{const d=new Date(value);return Number.isNaN(d.getTime())?"Date unavailable":d.toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric"});}
function stateFor(id:string):ExperienceState{let s=states.get(id);if(!s){s={userId:"",loading:true,error:"",attempts:[],sidequests:[],experiences:[],names:{}};states.set(id,s);}return s;}

export async function loadQuestExperiences(questId:string):Promise<void>{
 const s=stateFor(questId);s.loading=true;s.error="";
 try{
  const {data:userData,error:authError}=await client().auth.getUser();if(authError)throw authError;s.userId=userData.user?.id??"";
  const experienceQuery=client().from("ua_quest_experiences").select("id,quest_id,attempt_id,author_id,story,photo_path,created_at").eq("quest_id",questId).order("created_at",{ascending:false}).limit(40);
  const attemptsQuery=s.userId?(client() as any).from("ua_quest_attempts").select("id,room_id,outcome,started_at,completed_at").eq("quest_id",questId).order("started_at",{ascending:false}).limit(30):Promise.resolve({data:[],error:null});
  const [er,ar]=await Promise.all([experienceQuery,attemptsQuery]);if(er.error)throw er.error;if(ar.error)throw ar.error;
  s.experiences=(er.data??[]) as Experience[];s.attempts=(ar.data??[]) as Attempt[];
  const ids=s.attempts.map(a=>a.id);
  if(ids.length){const {data,error}=await (client() as any).from("ua_quest_attempt_sidequests").select("id,attempt_id,player_id,sidequest_name,sidequest_description,outcome").in("attempt_id",ids).order("selected_at",{ascending:true});if(error)throw error;s.sidequests=(data??[]) as AttemptSideQuest[];}else s.sidequests=[];
  const playerIds=[...new Set([...s.experiences.map(e=>e.author_id),...s.sidequests.map(x=>x.player_id).filter((x):x is string=>!!x)])];
  s.names={};if(playerIds.length){const {data,error}=await client().from("profiles").select("id,display_name,handle").in("id",playerIds);if(error)throw error;s.names=Object.fromEntries((data??[]).map((p:any)=>[p.id,p.display_name?.trim()||(p.handle?"@"+p.handle:"Player")]));}
 }catch(error){s.error=error instanceof Error?error.message:"Quest experiences could not be loaded.";}finally{s.loading=false;}
}

export function renderQuestExperiences(page:QuestPage,settings:Record<string,string|number|boolean>,currentUserId:string):string{
 const s=stateFor(page.id),allowStories=settings.allowStories!==false,allowPhotos=settings.allowPhotos!==false;
 const completed=s.attempts.filter(a=>a.outcome==="success"||a.outcome==="failure");
 const submittable=completed.filter(a=>!s.experiences.some(e=>e.attempt_id===a.id&&e.author_id===currentUserId));
 const attemptMarkup=s.attempts.length?s.attempts.map(a=>{
  const rows=s.sidequests.filter(x=>x.attempt_id===a.id),status=a.outcome==="pending"?"IN PROGRESS":a.outcome.toUpperCase();
  return '<article class="quest-attempt-card"><div class="quest-attempt-head"><strong>PARTY ATTEMPT</strong><span class="quest-attempt-state '+a.outcome+'">'+status+'</span></div><p class="quest-attempt-meta">Started '+esc(dateLabel(a.started_at))+(a.completed_at?' · Completed '+esc(dateLabel(a.completed_at)):"")+'</p>'+
   (rows.length?'<ul class="quest-attempt-sidequests">'+rows.map(x=>'<li><strong>'+esc(x.sidequest_name)+'</strong> — '+esc(x.sidequest_description)+' <small>('+esc(s.names[x.player_id??""]||"Player")+' · '+esc(x.outcome.toUpperCase())+')</small></li>').join("")+'</ul>':'<p class="quest-experience-note">No side quests were selected for this attempt.</p>')+'</article>';
 }).join(""):'<div class="quest-experience-empty">Your party attempt history will appear here after you join a party and its session begins.</div>';
 const formMarkup=currentUserId&&submittable.length&&(allowStories||allowPhotos)
  ?'<form id="quest-experience-form" class="quest-experience-form" data-quest-id="'+esc(page.id)+'"><label>WHICH PARTY ATTEMPT?<select name="attempt_id" required>'+submittable.map(a=>'<option value="'+esc(a.id)+'">'+esc(dateLabel(a.started_at))+' · '+esc(a.outcome.toUpperCase())+'</option>').join("")+'</select></label>'+
   (allowStories?'<label>YOUR STORY OR REFLECTION<textarea name="story" maxlength="5000" rows="4" placeholder="What happened? What did you discover, make, or learn?"></textarea></label>':"")+
   (allowPhotos?'<label>PHOTO CONTRIBUTION<input name="photo" type="file" accept="image/jpeg,image/png,image/webp,image/gif"><small>One image · JPEG, PNG, WebP or GIF · up to 10 MB.</small></label>':"")+
   '<button class="quest-primary" type="submit">SHARE EXPERIENCE</button></form>'
  :!currentUserId?'<p class="quest-experience-note">Sign in to see your party history and share an experience.</p>'
  :completed.length===0?'<p class="quest-experience-note">Complete a party attempt to unlock its experience submission.</p>'
  :'<p class="quest-experience-note">You have already shared an experience for each completed attempt available to you.</p>';
 const experienceMarkup=s.experiences.length?s.experiences.map(e=>'<article class="quest-experience-card"><div class="quest-experience-head"><strong>'+esc(s.names[e.author_id]||"Player")+'</strong><span class="quest-experience-kicker">FIELD EXPERIENCE</span></div><p class="quest-experience-meta">'+esc(dateLabel(e.created_at))+'</p>'+(e.story?'<p>'+esc(e.story)+'</p>':"")+(e.photo_path?'<img class="quest-experience-photo" src="'+esc(getPlayerAssetUrl(e.photo_path))+'" alt="Photo contributed to '+esc(page.title)+'" loading="lazy">':"")+'</article>').join(""):'<div class="quest-experience-empty">No stories or photos have been shared yet. Be the first to add an experience from a completed party attempt.</div>';
 return '<section class="quest-experiences"><div class="quest-experiences-heading"><strong>PARTY ATTEMPTS & FIELD EXPERIENCES</strong><span class="quest-experience-kicker">'+s.experiences.length+' SHARED</span></div>'+
  (s.loading?'<p class="quest-experience-note">Loading party history…</p>':"")+(s.error?'<p class="quest-error">'+esc(s.error)+'</p><p class="quest-experience-note">Refresh the Quest page to try again.</p>':"")+
  '<h4 class="quest-experience-kicker">YOUR PARTY HISTORY</h4><div class="quest-attempt-list">'+attemptMarkup+'</div>'+
  (allowStories||allowPhotos?'<h4 class="quest-experience-kicker">SHARE WHAT HAPPENED</h4>'+formMarkup:'<p class="quest-experience-note">The Quest creator has disabled stories and photo contributions.</p>')+
  '<h4 class="quest-experience-kicker">COMMUNITY EXPERIENCES</h4><div class="quest-experience-list">'+experienceMarkup+'</div></section>';
}

export async function submitQuestExperienceForm(form:HTMLFormElement):Promise<void>{
 const questId=form.dataset.questId??"",values=new FormData(form),attemptId=String(values.get("attempt_id")??""),story=String(values.get("story")??"").trim();
 const v=values.get("photo"),photo=v instanceof File&&v.size?v:null;
 if(!questId||!attemptId)throw new Error("Choose a completed party attempt.");
 if(story.length>5000)throw new Error("Keep your reflection under 5,000 characters.");
 if(!story&&!photo)throw new Error("Write a reflection or attach a photo before sharing.");
 if(photo&&(!["image/jpeg","image/png","image/webp","image/gif"].includes(photo.type)||photo.size>10*1024*1024))throw new Error("Choose a JPEG, PNG, WebP or GIF image no larger than 10 MB.");
 const {data:userData,error:authError}=await client().auth.getUser();if(authError)throw authError;if(!userData.user)throw new Error("Sign in to share a Quest experience.");
 let photoPath:string|null=null;
 if(photo){const prepared=await preparePlayerImage(photo,"attachment");photoPath=await uploadPlayerAsset(prepared,"updates");}
 const {error}=await client().from("ua_quest_experiences").insert({quest_id:questId,attempt_id:attemptId,author_id:userData.user.id,story,photo_path:photoPath}).select("id").single();
 if(error){if(photoPath)await deletePlayerAssets([photoPath]).catch(()=>undefined);throw error;}
 await loadQuestExperiences(questId);
}
