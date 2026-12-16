import { requireSupabase } from "../lib/supabase";

type PartyRoom = { id:string; quest_id:string; host_id:string|null; room_type:"auto"|"custom"; name:string; visibility:"public"|"private"; admission:"open"|"approval"|"invite"; invite_code:string|null; capacity:number; status:"waiting"|"started"|"closed"; created_at:string };
type PartyMember = { id:string; room_id:string; player_id:string; status:"pending"|"accepted"|"declined"|"left"; requested_at:string };
type PartyState = { rooms:PartyRoom[]; members:PartyMember[]; names:Record<string,string>; userId:string; loading:boolean; error:string };
const states = new Map<string,PartyState>();
const esc = (value:unknown) => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const db = () => requireSupabase() as any;

export async function loadQuestPartyLobby(questId:string):Promise<void>{
  const state=states.get(questId) ?? {rooms:[],members:[],names:{},userId:"",loading:false,error:""};
  states.set(questId,state); state.loading=true; state.error="";
  try{
    const [{data:userData},{data:rooms,error:roomError}]=await Promise.all([
      db().auth.getUser(),
      db().from("ua_quest_party_rooms").select("*").eq("quest_id",questId).in("status",["waiting","started"]).order("room_type",{ascending:true}).order("created_at",{ascending:true})
    ]);
    if(roomError) throw roomError;
    state.userId=userData.user?.id??"";
    state.rooms=(rooms??[]) as PartyRoom[];
    const roomIds=state.rooms.map(r=>r.id);
    if(roomIds.length){
      const {data:members,error}=await db().from("ua_quest_party_members").select("*").in("room_id",roomIds);
      if(error) throw error;
      state.members=(members??[]) as PartyMember[];
      const ids=[...new Set([...state.rooms.map(r=>r.host_id),...state.members.map(m=>m.player_id)].filter(Boolean))] as string[];
      if(ids.length){
        const {data:profiles}=await db().from("profiles").select("id,display_name").in("id",ids);
        state.names=Object.fromEntries((profiles??[]).map((p:any)=>[p.id,p.display_name]));
      }
    }else{state.members=[];state.names={};}
  }catch(e){state.error=e instanceof Error?e.message:"Party rooms could not be loaded.";}
  finally{state.loading=false;window.dispatchEvent(new Event("ua:quest-parties-updated"));}
}
function memberCount(s:PartyState,roomId:string,status:"accepted"|"pending"):number{return s.members.filter(m=>m.room_id===roomId&&m.status===status).length;}
export function renderQuestPartyLobby(questId:string,coverUrl:string,questTitle:string,minimumPlayers:number,maximumPlayers:number):string{
  let s=states.get(questId);
  if(!s){s={rooms:[],members:[],names:{},userId:"",loading:true,error:""};states.set(questId,s);void loadQuestPartyLobby(questId);}
  const rooms=s.rooms;
  const renderRoom=(r:PartyRoom)=>{
    const count=memberCount(s!,r.id,"accepted"), pending=s!.members.filter(m=>m.room_id===r.id&&m.status==="pending");
    const mine=s!.members.some(m=>m.room_id===r.id&&m.player_id===s!.userId&&["accepted","pending"].includes(m.status));
    const host=r.host_id===s!.userId;
    const full=count>=r.capacity;
    const members=s!.members.filter(m=>m.room_id===r.id&&m.status==="accepted");
    const myMembership=members.find(m=>m.player_id===s!.userId);
    const canVote=count>=minimumPlayers&&r.status==="waiting"&&!!myMembership;
    const voted=!!(myMembership as any)?.start_requested_at;
    return `<article class="quest-party-room ${r.room_type==="auto"?"is-auto":""}">
      <div class="quest-party-room-head"><div><strong>${esc(r.name)}</strong><small>${r.room_type==="auto"?"QUEST LOBBY":"PLAYER LOBBY"}</small></div><span class="quest-party-status ${r.status}">${r.status==="started"?"QUEST STARTED":full?"FULL":"GATHERING"}</span></div>
      <div class="quest-party-capacity"><strong>${count} / ${r.capacity} PLAYERS</strong><span>${r.status==="started"?"The Quest is underway.":full?"Lobby full — starting automatically.":canVote?"Minimum reached. Everyone can agree to start.":"Waiting for "+(minimumPlayers-count)+" more player"+(minimumPlayers-count===1?"":"s")+" to unlock start."}</span></div>
      <div class="quest-party-roster">${members.map(m=>`<span>${esc(s!.names[m.player_id]||"Player")}${m.player_id===r.host_id?" · HOST":""}${(m as any).start_requested_at?" · READY":""}</span>`).join("")}</div>
      ${host&&pending.length?`<div class="quest-party-requests"><strong>JOIN REQUESTS</strong>${pending.map(m=>`<div><span>${esc(s!.names[m.player_id]||"Player")}</span><button data-quest-party-action="accept" data-membership-id="${m.id}">ACCEPT</button><button class="quest-party-muted" data-quest-party-action="decline" data-membership-id="${m.id}">DECLINE</button></div>`).join("")}</div>`:""}
      ${canVote?`<div class="quest-party-start-panel"><p>${members.filter(m=>(m as any).start_requested_at).length} OF ${count} PLAYERS READY</p><button data-quest-party-action="start" data-room-id="${r.id}" ${voted?"disabled":""}>${voted?"WAITING FOR OTHERS":"START QUEST"}</button></div>`:""}
      ${!host&&!mine&&r.status==="waiting"&&!full&&r.visibility==="public"?`<button class="quest-party-join" data-quest-party-action="join" data-room-id="${r.id}">${r.admission==="approval"?"REQUEST TO JOIN":"JOIN QUEST LOBBY"}</button>`:""}
      ${mine&&r.status==="waiting"?`<button class="quest-party-muted" data-quest-party-action="leave" data-room-id="${r.id}">LEAVE LOBBY</button>`:""}
    </article>`;
  };
  const visibleRooms=rooms.filter(r=>r.status==="waiting"||r.status==="started");
  return `<section class="quest-party-lobby" data-quest-party-quest="${questId}">
    <div class="instrument-console quest-party-console">
      <div class="instrument-console-topline"><span>URBAN ALCHEMY / QUEST NETWORK</span><span class="console-power">● ONLINE</span></div>
      <div class="instrument-console-bezel">
        <div class="instrument-console-display quest-party-console-display">
          ${coverUrl?`<img class="quest-party-console-cover" src="${esc(coverUrl)}" alt="" loading="eager">`:""}
          <div class="quest-party-display-shade"></div>
          <div class="quest-party-display-copy"><span>QUEST PARTY / LOBBY SYSTEM</span><strong>${esc(questTitle)}</strong><p>Gather ${minimumPlayers}–${maximumPlayers} players. Once the minimum is reached, everyone may vote to begin. A full lobby starts automatically.</p></div>
        </div>
        <div class="instrument-console-bottomline"><span>PARTY CAPACITY</span><strong>${minimumPlayers===maximumPlayers?maximumPlayers:minimumPlayers+"–"+maximumPlayers} PLAYERS</strong><span>CONSENSUS START / AUTO-FULL</span></div>
        <div class="instrument-console-controls quest-party-console-readout">
          <div><strong>MINIMUM</strong><b>${minimumPlayers}</b><small>TO UNLOCK START</small></div>
          <div><strong>CAPACITY</strong><b>${maximumPlayers}</b><small>AUTO-START AT FULL</small></div>
          <div><strong>LOBBIES</strong><b>${visibleRooms.length}</b><small>AVAILABLE / ACTIVE</small></div>
        </div>
        <div class="quest-party-console-content">
          ${s.error?`<p class="quest-error">${esc(s.error)}</p><button data-quest-party-action="refresh" data-quest-id="${questId}">TRY AGAIN</button>`:""}
          ${s.loading?'<p class="quest-muted">Loading Quest lobbies…</p>':""}
          <section class="quest-party-section"><div class="quest-party-section-head"><strong>QUEST LOBBIES</strong><span>${visibleRooms.length} ACTIVE</span></div>${visibleRooms.map(renderRoom).join("")||'<p class="quest-muted">Preparing the Quest lobby…</p>'}</section>
        </div>
      </div>
      <div class="instrument-console-bottomline"><span>FIELD CONSOLE / PARTY FORMATION</span><span>END-TO-END LOBBY STATUS</span></div>
    </div>
  </section>`;
}

export async function handleQuestPartyAction(action:string,target:HTMLElement):Promise<void>{
  const questId=target.dataset.questId||target.closest<HTMLElement>("[data-quest-party-quest]")?.dataset.questPartyQuest||"";
  if(action==="refresh"){if(questId) await loadQuestPartyLobby(questId);return;}
  const roomId=target.dataset.roomId||"";
  if(action==="join"){
    const {error}=await db().rpc("ua_quest_party_join",{p_room_id:roomId,p_invite_code:null});if(error)throw error;
  }else if(action==="accept"||action==="decline"){
    const {error}=await db().rpc("ua_quest_party_decide",{p_membership_id:target.dataset.membershipId,p_decision:action==="accept"?"accepted":"declined"});if(error)throw error;
  }else if(action==="start"){
    const {error}=await db().rpc("ua_quest_party_request_start",{p_room_id:roomId});if(error)throw error;
  }else if(action==="leave"){
    const {error}=await db().rpc("ua_quest_party_leave",{p_room_id:roomId});if(error)throw error;
  }
  if(questId) await loadQuestPartyLobby(questId);
}
export async function submitQuestPartyForm(form:HTMLFormElement):Promise<void>{
  const values=new FormData(form),questId=form.dataset.questId||"";
  if(form.id==="quest-party-create-form"){
    const visibility=String(values.get("visibility")||"public");
    const admission=visibility==="private"?"invite":String(values.get("admission")||"open");
    const {error}=await db().rpc("ua_quest_party_create",{p_quest_id:questId,p_name:String(values.get("name")||"").trim(),p_visibility:visibility,p_admission:admission});
    if(error)throw error;
  }else if(form.id==="quest-party-invite-form"){
    const {error}=await db().rpc("ua_quest_party_join",{p_room_id:String(values.get("room_id")||"").trim(),p_invite_code:String(values.get("invite_code")||"").trim()});
    if(error)throw error;
  }
  await loadQuestPartyLobby(questId);
}
