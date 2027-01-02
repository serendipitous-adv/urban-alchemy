import { requireSupabase } from "../lib/supabase";
import { renderLocationFields, normalizeLocation } from "../services/locations";
import { getPlayerAssetUrl } from "../services/playerProfiles";
import { getOnlinePlayerIds } from "../services/onlinePresence";
import "./party-lobby.css";

type PartyRoom = { id:string; quest_id:string; host_id:string|null; room_type:"auto"|"custom"; name:string; visibility:"public"|"private"; admission:"open"|"approval"|"invite"; invite_code:string|null; capacity:number; status:"waiting"|"started"|"closed"; outcome?:"success"|"failure"|null; location_city?:string|null; location_state?:string|null; created_at:string };
type PartyMember = { id:string; room_id:string; player_id:string; status:"pending"|"accepted"|"declined"|"left"; requested_at:string; start_requested_at?:string|null };
type PartyMessage = { id:string; room_id:string|null; sender_id:string; body:string; created_at:string };
type QuestAttempt = { id:string; room_id:string; outcome:"pending"|"success"|"failure" };
type AttemptParticipant = { attempt_id:string; player_id:string; vote_eligible:boolean };
type AttemptVote = { attempt_id:string; player_id:string; outcome:"success"|"failure" };
type PartyState = { rooms:PartyRoom[]; members:PartyMember[]; messages:Record<string,PartyMessage[]>; names:Record<string,string>; avatars:Record<string,string>; attempts:QuestAttempt[]; attemptParticipants:AttemptParticipant[]; attemptVotes:AttemptVote[]; userId:string; loading:boolean; error:string };
const states = new Map<string,PartyState>();
const chatChannels = new Map<string,any>();
let partySessionGeneration = 0;
const esc = (value:unknown) => String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const db = () => requireSupabase() as any;

export async function loadQuestPartyLobby(questId:string):Promise<void>{
  const generation=partySessionGeneration;
  const state=states.get(questId) ?? {rooms:[],members:[],messages:{},names:{},avatars:{},attempts:[],attemptParticipants:[],attemptVotes:[],userId:"",loading:false,error:""};
  states.set(questId,state); state.loading=true; state.error="";
  try{
    const [{data:userData},{data:rooms,error:roomError}]=await Promise.all([
      db().auth.getUser(),
      db().from("ua_quest_party_rooms").select("*").eq("quest_id",questId).in("status",["waiting","started"]).order("room_type",{ascending:true}).order("created_at",{ascending:true})
    ]);
    if(generation!==partySessionGeneration)return;
    if(roomError) throw roomError;
    state.userId=userData.user?.id??"";
    state.rooms=(rooms??[]) as PartyRoom[];
    const roomIds=state.rooms.map(r=>r.id);
    if(!chatChannels.has(questId)){
      const channel=db().channel("quest-party-chat:"+questId)
        .on("postgres_changes",{event:"INSERT",schema:"public",table:"ua_quest_party_messages",filter:"quest_id=eq."+questId},()=>{if(generation===partySessionGeneration)void loadQuestPartyLobby(questId);})
        .on("postgres_changes",{event:"*",schema:"public",table:"ua_quest_attempts",filter:"quest_id=eq."+questId},()=>{if(generation===partySessionGeneration)void loadQuestPartyLobby(questId);})
        .on("postgres_changes",{event:"*",schema:"public",table:"ua_quest_attempt_votes"},()=>{if(generation===partySessionGeneration)void loadQuestPartyLobby(questId);})
        .subscribe();
      chatChannels.set(questId,channel);
    }
    if(roomIds.length){
      const {data:members,error}=await db().from("ua_quest_party_members").select("*").in("room_id",roomIds);
      if(error) throw error;
      if(generation!==partySessionGeneration)return;
      state.members=(members??[]) as PartyMember[];
    }else{
      state.members=[];
    }
    if(roomIds.length){
      const {data:attempts,error:attemptError}=await db().from("ua_quest_attempts").select("id,room_id,outcome").in("room_id",roomIds);
      if(attemptError) throw attemptError;
      if(generation!==partySessionGeneration)return;
      state.attempts=(attempts??[]) as QuestAttempt[];
      const attemptIds=state.attempts.map(a=>a.id);
      if(attemptIds.length){
        const [{data:participants,error:participantError},{data:votes,error:voteError}]=await Promise.all([
          db().from("ua_quest_attempt_participants").select("attempt_id,player_id,vote_eligible").in("attempt_id",attemptIds),
          db().from("ua_quest_attempt_votes").select("attempt_id,player_id,outcome").in("attempt_id",attemptIds)
        ]);
        if(participantError) throw participantError;
        if(voteError) throw voteError;
        if(generation!==partySessionGeneration)return;
        state.attemptParticipants=(participants??[]) as AttemptParticipant[];
        state.attemptVotes=(votes??[]) as AttemptVote[];
      }else{state.attemptParticipants=[];state.attemptVotes=[];}
    }else{state.attempts=[];state.attemptParticipants=[];state.attemptVotes=[];}
    const {data:messages,error:messageError}=await db().from("ua_quest_party_messages").select("id,room_id,sender_id,body,created_at").eq("quest_id",questId).is("room_id",null).order("created_at",{ascending:true}).limit(100);
    if(messageError) throw messageError;
    if(generation!==partySessionGeneration)return;
    state.messages={lobby:(messages??[]) as PartyMessage[]};
    const ids=[...new Set([...state.rooms.map(r=>r.host_id),...state.members.map(m=>m.player_id),...state.attemptParticipants.map(p=>p.player_id),...(messages??[]).map((m:any)=>m.sender_id)].filter(Boolean))] as string[];
    state.names={}; state.avatars={};
    if(ids.length){
      const {data:profiles}=await db().from("profiles").select("id,display_name,avatar_path").in("id",ids);
      if(generation!==partySessionGeneration)return;
      state.names=Object.fromEntries((profiles??[]).map((p:any)=>[p.id,p.display_name]));
      state.avatars=Object.fromEntries((profiles??[]).filter((p:any)=>p.avatar_path).map((p:any)=>[p.id,getPlayerAssetUrl(p.avatar_path)]));
    }
  }catch(e){if(generation===partySessionGeneration)state.error=e instanceof Error?e.message:"Party rooms could not be loaded.";}
  finally{if(generation===partySessionGeneration){state.loading=false;window.dispatchEvent(new Event("ua:quest-parties-updated"));}}
}

export function resetQuestPartyPlayerState():void{
  partySessionGeneration++;
  states.clear();
  const channels=[...chatChannels.values()];
  chatChannels.clear();
  for(const channel of channels)void db().removeChannel(channel).catch((error:unknown)=>console.warn("Quest party realtime cleanup:",error));
}
function memberCount(s:PartyState,roomId:string,status:"accepted"|"pending"):number{return s.members.filter(m=>m.room_id===roomId&&m.status===status).length;}
function renderPartyAvatar(s:PartyState,playerId:string,name:string):string{
  const src=s.avatars[playerId];
  const online=getOnlinePlayerIds().has(playerId);
  return `<span class="ua-player-presence" data-player-presence data-player-id="${esc(playerId)}" data-online="${online}"><span class="quest-party-avatar">${src?`<img src="${esc(src)}" alt="" loading="lazy">`:esc(name.trim().slice(0,1).toUpperCase()||"P")}</span><i class="ua-online-dot" aria-label="Online" aria-hidden="${!online}"></i></span>`;
}
function renderCentralPartyChat(s:PartyState,questId:string):string{
  const messages=(s.messages.lobby??[]).slice(-50);
  return '<section class="quest-party-chat"><div class="quest-party-chat-head"><strong>PARTY LOBBY CHAT</strong><span>ONE SHARED GATHERING SPACE</span></div><div class="quest-party-chat-messages" aria-live="polite">'+(messages.map(message=>'<div class="quest-party-chat-message">'+renderPartyAvatar(s,message.sender_id,s.names[message.sender_id]||"Player")+'<div><strong>'+esc(s.names[message.sender_id]||"Player")+'</strong><p>'+esc(message.body)+'</p></div></div>').join("")||'<p class="quest-muted">No messages yet. Say hello while a party forms.</p>')+'</div><form class="quest-party-chat-form" data-quest-id="'+questId+'"><div class="quest-party-chat-compose"><input name="body" type="text" maxlength="500" required autocomplete="off" enterkeyhint="send" placeholder="Write a message…" aria-label="Lobby message"><button type="submit">SEND</button></div><small class="quest-party-chat-hint">Use @handle to notify a player.</small></form></section>';
}

export function renderQuestPartyLobby(questId:string,coverUrl:string,questTitle:string,minimumPlayers:number,maximumPlayers:number):string{
  let s=states.get(questId);
  if(!s){s={rooms:[],members:[],messages:{},names:{},avatars:{},attempts:[],attemptParticipants:[],attemptVotes:[],userId:"",loading:true,error:""};states.set(questId,s);void loadQuestPartyLobby(questId);}
  const rooms=s.rooms.filter(r=>r.status==="waiting"||r.status==="started");
  const renderRoom=(r:PartyRoom)=>{
    const count=memberCount(s!,r.id,"accepted");
    const pending=s!.members.filter(m=>m.room_id===r.id&&m.status==="pending");
    const mine=s!.members.some(m=>m.room_id===r.id&&m.player_id===s!.userId&&["accepted","pending"].includes(m.status));
    const host=r.host_id===s!.userId;
    const full=count>=r.capacity;
    const members=s!.members.filter(m=>m.room_id===r.id&&m.status==="accepted");
    const myMembership=members.find(m=>m.player_id===s!.userId);
    const canVote=count>=minimumPlayers&&r.status==="waiting"&&!!myMembership;
    const voted=!!myMembership?.start_requested_at;
    const waitingText=(minimumPlayers-count)+" more player"+(minimumPlayers-count===1?"":"s")+" needed to unlock start.";
    const capacityText=r.status==="started"?"This Quest is underway.":full?"Full party — starting automatically.":canVote?"Minimum reached. Ready up when you're set.":waitingText;
    const statusText=r.status==="started"?(r.outcome ? r.outcome.toUpperCase() : "IN GAME"):full?"FULL":"GATHERING";
    const slots=Array.from({length:Math.min(r.capacity,count+1,12)},(_,i)=>{
      const member=members[i];
      if(!member)return '<div class="quest-party-player is-open"><span class="quest-party-avatar quest-party-avatar-open">＋</span><strong>Open slot</strong><small>AWAITING PLAYER</small></div>';
      const playerName=s!.names[member.player_id]||"Player";
      const label=member.player_id===r.host_id?"HOST":member.start_requested_at?"READY":"IN LOBBY";
      return '<div class="quest-party-player is-filled">'+renderPartyAvatar(s!,member.player_id,playerName)+'<strong>'+esc(playerName)+'</strong><small>'+label+'</small></div>';
    }).join("");
    const locationMarkup=r.room_type==="custom"&&r.location_city&&r.location_state?'<div class="quest-party-location"><span>⌖ PARTY LOCATION</span><strong>'+esc(r.location_city)+', '+esc(r.location_state)+'</strong></div>':"";
    const autoLocationNote=r.room_type==="auto"?'<div class="quest-party-location-independent"><strong>LOCATION INDEPENDENT</strong><span>This party is not tied to a physical place. Players can coordinate together to decide where, when, or how they might meet.</span></div>':"";
    const locationEditor=host&&r.room_type==="custom"&&r.status==="waiting"?'<details class="quest-party-location-editor"><summary>'+(r.location_city&&r.location_state?"CHANGE PARTY LOCATION":"ADD PARTY LOCATION")+'</summary><form id="quest-party-location-form-'+r.id+'" data-room-id="'+r.id+'" data-quest-id="'+questId+'" class="quest-party-location-form">'+renderLocationFields("party-"+r.id,r.location_city||"",r.location_state||"")+'<button type="submit">SAVE LOCATION</button></form></details>':"";

    const requestsHtml=host&&pending.length?'<div class="quest-party-requests"><strong>JOIN REQUESTS</strong>'+pending.map(m=>'<div class="quest-party-request-row">'+renderPartyAvatar(s!,m.player_id,s!.names[m.player_id]||"Player")+'<span>'+esc(s!.names[m.player_id]||"Player")+'</span><button data-quest-party-action="accept" data-membership-id="'+m.id+'">ACCEPT</button><button class="quest-party-muted" data-quest-party-action="decline" data-membership-id="'+m.id+'">DECLINE</button></div>').join("")+'</div>':"";
    const readyHtml=canVote?'<div class="quest-party-start-panel"><span>'+members.filter(m=>m.start_requested_at).length+' OF '+count+' READY</span><button data-quest-party-action="start" data-room-id="'+r.id+'" '+(voted?"disabled":"")+'>'+(voted?"READY — WAITING":"READY / START QUEST")+'</button></div>':"";
    const attempt=s!.attempts.find(a=>a.room_id===r.id);
    const roster=attempt?s!.attemptParticipants.filter(p=>p.attempt_id===attempt.id):[];
    const votes=attempt?s!.attemptVotes.filter(v=>v.attempt_id===attempt.id):[];
    const myParticipant=roster.some(p=>p.player_id===s!.userId);
    const myVoteEligible=roster.some(p=>p.player_id===s!.userId&&p.vote_eligible);
    const eligibleRoster=roster.filter(p=>p.vote_eligible);
    const eligibleVotes=votes.filter(v=>eligibleRoster.some(p=>p.player_id===v.player_id));
    const myVote=votes.find(v=>v.player_id===s!.userId)?.outcome;
    const voteSummary=eligibleVotes.length+" OF "+eligibleRoster.length+" VOTED · "+eligibleVotes.filter(v=>v.outcome==="success").length+" SUCCESS / "+eligibleVotes.filter(v=>v.outcome==="failure").length+" FAILURE";
    const outcomeHtml=r.status==="started"&&attempt?.outcome==="pending"&&myParticipant&&myVoteEligible
      ? '<div class="quest-party-outcome-panel"><strong>AGREE ON THE QUEST OUTCOME</strong><p>Everyone still participating must agree. Players who left before the Quest began remain reportable but are not required to vote. You can change your vote until agreement is reached.</p><span>'+voteSummary+'</span><div><button data-quest-party-action="vote-success" data-room-id="'+r.id+'" '+(myVote==="success"?"disabled":"")+'>VOTE SUCCESS'+(myVote==="success"?" ✓":"")+'</button><button data-quest-party-action="vote-failure" data-room-id="'+r.id+'" '+(myVote==="failure"?"disabled":"")+'>VOTE NOT COMPLETED'+(myVote==="failure"?" ✓":"")+'</button></div></div>'
      : attempt?.outcome==="success"||attempt?.outcome==="failure" ? '<div class="quest-party-outcome-record">QUEST '+attempt.outcome.toUpperCase()+' · UNANIMOUS</div>' : "";
    const reportHtml=attempt&&myVoteEligible
      ? '<div class="quest-party-report-panel"><strong>PARTICIPATION CONCERN?</strong><p>Report privately if another member is not contributing or does not complete their part.</p>'+roster.filter(p=>p.player_id!==s!.userId).map(p=>'<button class="quest-party-muted" data-quest-party-action="report-noncompletion" data-room-id="'+r.id+'" data-player-id="'+p.player_id+'">REPORT '+esc(s!.names[p.player_id]||"PLAYER")+'</button>').join("")+'</div>' : "";
    const joinHtml=!host&&!mine&&r.status==="waiting"&&!full&&r.visibility==="public"?'<button class="quest-party-join" data-quest-party-action="join" data-room-id="'+r.id+'">'+(r.admission==="approval"?"REQUEST TO JOIN":"JOIN PARTY")+'</button>':"";
    const leaveHtml=mine&&r.status==="waiting"?'<button class="quest-party-muted" data-quest-party-action="leave" data-room-id="'+r.id+'">LEAVE PARTY</button>':"";
    return '<article class="quest-party-room '+(r.room_type==="auto"?"is-auto":"is-custom")+'">'+
      '<div class="quest-party-room-head"><div><span class="quest-party-room-kicker">'+(r.room_type==="auto"?"QUICK PLAY":"PLAYER-CREATED PARTY")+'</span><strong>'+esc(r.name)+'</strong><small>'+(r.admission==="approval"?"HOST APPROVAL REQUIRED":"OPEN TO JOIN")+'</small></div><span class="quest-party-status '+r.status+'">'+statusText+'</span></div>'+
      locationMarkup+autoLocationNote+
      '<div class="quest-party-capacity"><strong>'+count+' / '+r.capacity+' PLAYERS</strong><span>'+capacityText+'</span></div>'+
      '<div class="quest-party-roster">'+slots+'</div>'+locationEditor+requestsHtml+readyHtml+outcomeHtml+reportHtml+joinHtml+leaveHtml+'</article>';
  };
  const hostedRoom=rooms.find(r=>r.host_id===s!.userId&&(r.status==="waiting"||r.status==="started"));
  const autoRooms=rooms.filter(r=>r.room_type==="auto");
  // Party category is determined only by room_type, never by who is viewing it.
  const customRooms=rooms.filter(r=>r.room_type!=="auto");
  return `<section class="quest-party-lobby" data-quest-party-quest="${questId}">
    <div class="instrument-console quest-party-console">
      <div class="instrument-console-topline"><span>URBAN ALCHEMY / QUEST NETWORK</span><span class="console-power">● ONLINE</span></div>
      <div class="instrument-console-bezel">
        <div class="instrument-console-display quest-party-console-display">
          ${coverUrl?`<img class="quest-party-console-cover" src="${esc(coverUrl)}" alt="" loading="eager">`:""}
          <div class="quest-party-display-shade"></div>
          <div class="quest-party-display-copy"><span>FIND YOUR PEOPLE · PLAY TOGETHER</span><strong>${esc(questTitle)}</strong><p>Join a party, meet your fellow players, and begin when everyone is ready.</p></div>
        </div>
        <div class="quest-party-console-content">
          ${s.error?`<p class="quest-error">${esc(s.error)}</p><button data-quest-party-action="refresh" data-quest-id="${questId}">TRY AGAIN</button>`:""}
          ${s.loading?'<p class="quest-muted">Finding players…</p>':""}
          <section class="quest-party-section quest-party-auto-section"><div class="quest-party-section-head"><strong>AUTO PARTY</strong><span>QUICK MATCH</span></div><p class="quest-party-section-intro">Join the next available group. Auto parties are location-independent; players coordinate where and when to meet.</p>${autoRooms.map(renderRoom).join("")||'<p class="quest-muted">No Auto Party is waiting right now. Check back shortly.</p>'}</section>
          ${!hostedRoom?`<details class="quest-party-create-panel quest-party-create-collapsible">
            <summary class="quest-party-create-trigger">＋ CREATE PARTY</summary>
            <div class="quest-party-create-content">
              <div><span class="quest-party-room-kicker">MAKE THE FIRST MOVE</span><h3>Start your own party</h3><p>Name your lobby and let other players join. You’ll be the host.</p></div>
              <form id="quest-party-create-form" data-quest-id="${questId}" class="quest-party-create-form">
              <label for="quest-party-name-${questId}">PARTY NAME</label>
              <input id="quest-party-name-${questId}" name="name" minlength="2" maxlength="80" required placeholder="e.g. Friday night crew">
              <label for="quest-party-admission-${questId}">JOINING</label>
              <select id="quest-party-admission-${questId}" name="admission"><option value="open">Anyone can join</option><option value="approval">I will approve players</option></select>
              <div class="quest-party-location-create"><span class="quest-party-room-kicker">PARTY LOCATION / OPTIONAL</span>${renderLocationFields("party-create-${questId}")}</div>
                <button type="submit" ${!s.userId||hostedRoom?"disabled":""}>CREATE PARTY</button>
              </form>
            </div>
          </details>`:""}
          <details class="quest-party-section quest-party-custom-section quest-party-custom-list">
            <summary class="quest-party-section-head"><strong>CUSTOM PARTIES</strong><span>${customRooms.length} PARTIES</span></summary>
            <div class="quest-party-custom-list-content">${customRooms.map(renderRoom).join("")||'<p class="quest-muted">No custom parties yet.</p>'}</div>
          </details>
          ${renderCentralPartyChat(s,questId)}
        </div>
      </div>
      <div class="instrument-console-bottomline"><span>QUEST PARTY / ${minimumPlayers} MINIMUM</span><span>${maximumPlayers} PLAYER CAPACITY</span></div>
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
  }else if(action==="vote-success"||action==="vote-failure"){
    const {error}=await db().rpc("ua_cast_quest_attempt_vote",{p_room_id:roomId,p_outcome:action==="vote-success"?"success":"failure"});if(error)throw error;
  }else if(action==="report-noncompletion"){
    const reportedPlayerId=target.dataset.playerId||"";
    if(!reportedPlayerId) throw new Error("The selected party member could not be identified.");
    const details=window.prompt("Optional: briefly describe what was not completed (500 characters maximum).","");
    if(details===null){target.dataset.reportCancelled="true";return;}
    delete target.dataset.reportCancelled;
    const {error}=await db().rpc("ua_report_quest_noncompletion",{p_room_id:roomId,p_reported_player_id:reportedPlayerId,p_details:details.slice(0,500)});if(error)throw error;
  }
  if(questId) await loadQuestPartyLobby(questId);
}
export async function submitQuestPartyForm(form:HTMLFormElement):Promise<void>{
  const values=new FormData(form),questId=form.dataset.questId||"";
  if(form.id==="quest-party-create-form"){
    const location=normalizeLocation(values.get("locationCity"),values.get("locationState"));
    const {error}=await db().rpc("ua_quest_party_create",{p_quest_id:questId,p_name:String(values.get("name")||"").trim(),p_visibility:"public",p_admission:String(values.get("admission")||"open"),p_location_city:location.city,p_location_state:location.state});
    if(error)throw error;
  }else if(form.id.startsWith("quest-party-location-form-")){
    const roomId=form.dataset.roomId||""; if(!roomId)throw new Error("Party room not found.");
    const location=normalizeLocation(values.get("locationCity"),values.get("locationState"));
    const {error}=await db().rpc("ua_quest_party_set_location",{p_room_id:roomId,p_city:location.city,p_state:location.state}); if(error)throw error;
  }
  await loadQuestPartyLobby(questId);
}

export async function submitQuestPartyChatForm(form:HTMLFormElement):Promise<void>{
  const questId=form.dataset.questId||"";
  const body=String(new FormData(form).get("body")||"").trim();
  if(!questId) throw new Error("Party lobby not found.");
  if(!body||body.length>500) throw new Error("Messages must contain 1–500 characters.");
  const {data,error}=await db().auth.getUser(); if(error) throw error;
  if(!data.user) throw new Error("Sign in to join the conversation.");
  const {error:insertError}=await db().from("ua_quest_party_messages").insert({room_id:null,quest_id:questId,sender_id:data.user.id,body});
  if(insertError) throw insertError;
  await loadQuestPartyLobby(questId);
}
