(() => {
  const cfg=window.APP_CONFIG||{}, $=id=>document.getElementById(id);
  const loginView=$("loginView"),chatView=$("chatView"),loginForm=$("loginForm"),messageForm=$("messageForm");
  const loginError=$("loginError"),messageInput=$("messageInput"),messageList=$("messageList"),bottomAnchor=$("bottomAnchor");
  let db=null,session=null,channel=null,known=new Map(),selectedFile=null,recorder=null,recordChunks=[],recording=false;
  const EMOJIS=["❤️","🥰","😂","😍","😘","💕","👍","✨"];
  const email=v=>(v||"").trim().toLowerCase();
  const meName=()=>email(session?.user.email)===email(cfg.MUMU_EMAIL)?"Mumu":"Bubuuu";
  const toast=t=>{const el=$("toast");el.textContent=t;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2800)};
  const safe=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
  const fmt=t=>new Date(t).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  function showLogin(){loginView.classList.remove("hidden");chatView.classList.add("hidden")}
  function showChat(){loginView.classList.add("hidden");chatView.classList.remove("hidden")}
  function drawMessage(m){
    if(!m||known.has(m.id))return;known.set(m.id,m);
    const mine=m.user_id===session.user.id,row=safe("div",`message-row ${mine?"mine":"theirs"}`);
    if(!mine)row.append(safe("div","msg-avatar",(m.sender_name||"B").slice(0,1)));
    const stack=safe("div","message-stack");stack.append(safe("span","sender",mine?"YOU":(m.sender_name||"BUBUUU").toUpperCase()));
    const bubble=safe("div","bubble");
    if(m.message_type==="voice"&&m.media_url){const audio=document.createElement("audio");audio.controls=true;audio.className="voice-player";bubble.append(audio);signedMedia(m.media_url).then(url=>{if(url)audio.src=url})}
    else if(m.message_type==="image"&&m.media_url){const img=document.createElement("img");img.alt="Shared photo";img.className="chat-image";img.loading="lazy";img.addEventListener("click",()=>{if(img.src)window.open(img.src,"_blank","noopener")});bubble.append(img);signedMedia(m.media_url).then(url=>{if(url)img.src=url});if(m.content)bubble.append(safe("div","image-caption",m.content))}
    else bubble.textContent=m.content||"";
    stack.append(bubble);
    const meta=safe("div","message-meta");meta.append(safe("span","msg-time",fmt(m.created_at)));
    if(mine)meta.append(safe("span","msg-time","✓"));
    const react=safe("div","reaction-bar");
    const reactions=m.reactions||{};
    EMOJIS.forEach(emoji=>{if((reactions[emoji]||[]).length){const b=safe("button","reaction",`${emoji} ${reactions[emoji].length}`);b.type="button";b.addEventListener("click",()=>toggleReaction(m,emoji));react.append(b)}});
    const reactBtn=safe("button","react-trigger","☺");reactBtn.type="button";reactBtn.title="React";reactBtn.addEventListener("click",()=>showReactionPicker(m,row));meta.append(reactBtn);
    if(mine){const del=safe("button","msg-delete","⋯");del.type="button";del.title="Delete message";del.addEventListener("click",()=>deleteMessage(m));meta.append(del)}
    stack.append(meta);if(react.childNodes.length)stack.append(react);row.append(stack);
    if(mine)row.append(safe("div","msg-avatar","♡"));
    messageList.append(row);bottomAnchor.scrollIntoView({behavior:"smooth",block:"end"});
  }
  function showReactionPicker(m,row){
    document.querySelectorAll(".reaction-picker").forEach(x=>x.remove());
    const picker=safe("div","reaction-picker");
    EMOJIS.forEach(emoji=>{const b=safe("button","",emoji);b.type="button";b.addEventListener("click",()=>{toggleReaction(m,emoji);picker.remove()});picker.append(b)});
    row.append(picker);
  }
  async function toggleReaction(m,emoji){
    const reactions={...(m.reactions||{})},users=[...(reactions[emoji]||[])],uid=session.user.id;
    reactions[emoji]=users.includes(uid)?users.filter(x=>x!==uid):[...users,uid];
    if(!reactions[emoji].length)delete reactions[emoji];
    const {error}=await db.from("messages").update({reactions}).eq("id",m.id);
    if(error)toast("Reaction not saved. Run the updated database SQL.");
  }
  async function deleteMessage(m){
    if(!confirm("Delete this message?"))return;
    const {error}=await db.from("messages").delete().eq("id",m.id).eq("user_id",session.user.id);
    if(error)toast("Could not delete message.");else toast("Message deleted");
  }
  async function signedMedia(path){
    const {data,error}=await db.storage.from("chat-media").createSignedUrl(path,3600);
    if(error){console.warn(error);return null}return data.signedUrl;
  }
  async function loadMessages(){
    const {data:clearRow}=await db.from("chat_clears").select("cleared_at").eq("user_id",session.user.id).maybeSingle();
    const clearedAt=clearRow?.cleared_at?new Date(clearRow.cleared_at).getTime():0;
    const {data,error}=await db.from("messages").select("*").order("created_at",{ascending:true}).limit(1000);
    if(error){toast("Database update required: "+error.message);return}
    messageList.replaceChildren();known.clear();(data||[]).filter(m=>new Date(m.created_at).getTime()>clearedAt).forEach(drawMessage);
  }
  function subscribe(){
    if(channel)db.removeChannel(channel);
    channel=db.channel("only-us-live").on("postgres_changes",{event:"*",schema:"public",table:"messages"},payload=>{
      if(payload.eventType==="INSERT")drawMessage(payload.new);
      if(payload.eventType==="UPDATE"){const old=known.get(payload.new.id);if(old){known.delete(old.id);const row=[...messageList.children].find(x=>x.dataset?.id===String(old.id));if(row)row.remove()}loadMessages()}
      if(payload.eventType==="DELETE"){known.delete(payload.old.id);loadMessages()}
    }).subscribe(status=>{if(status==="CHANNEL_ERROR")toast("Live sync interrupted. Refresh the page.")});
  }
  async function enter(s){
    session=s;
    if(![email(cfg.MUMU_EMAIL),email(cfg.BUBUUU_EMAIL)].includes(email(s.user.email))){await db.auth.signOut();loginError.textContent="This account is not invited.";showLogin();return}
    $("partnerName").textContent=meName()==="Mumu"?"Bubuuu":"Mumu";showChat();await loadMessages();subscribe();
  }
  async function sendText(e){
    e.preventDefault();const text=messageInput.value.trim();if(!text&&!selectedFile)return;
    if(selectedFile){await uploadAttachment(selectedFile,text);return}
    await insertMessage({content:text,message_type:"text"});messageInput.value="";
  }
  async function insertMessage(payload){
    const {error}=await db.from("messages").insert({user_id:session.user.id,sender_name:meName(),...payload});
    if(error)toast("Send failed: "+error.message);
  }
  async function uploadAttachment(file,caption="",typeOverride){
    const isVoice=typeOverride==="voice",ext=(file.name?.split(".").pop()|| (isVoice?"webm":"jpg")).replace(/[^a-z0-9]/gi,"");
    const path=`${session.user.id}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const {error:upErr}=await db.storage.from("chat-media").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});
    if(upErr){toast("Upload failed. Check chat-media bucket setup.");return}
    await insertMessage({content:caption,message_type:isVoice?"voice":"image",media_url:path});
    selectedFile=null;$("attachmentPreview").classList.add("hidden");$("attachmentPreview").textContent="";$("fileInput").value="";
  }
  async function clearMine(){
    if(!confirm("Clear your chat history on this device/account? The other person will still see their messages."))return;
    const {error}=await db.from("chat_clears").upsert({user_id:session.user.id,cleared_at:new Date().toISOString()},{onConflict:"user_id"});
    if(error){toast("Could not clear chat. Run the updated SQL setup.");return}
    messageList.replaceChildren();known.clear();toast("Your chat view has been cleared");
  }
  async function deleteBoth(){
    if(!confirm("Delete the conversation for BOTH Mumu and Bubuuu? This cannot be undone."))return;
    const {error}=await db.from("messages").delete().not("id","is",null);
    if(error){toast("Could not delete chat. Run the updated SQL setup.");return}
    messageList.replaceChildren();known.clear();toast("Conversation deleted for both");
  }
  function exportChat(){
    const rows=[...known.values()].map(m=>`[${new Date(m.created_at).toLocaleString()}] ${m.sender_name}: ${m.content||`[${m.message_type}]`}`);
    const blob=new Blob([rows.join("\n")],{type:"text/plain"}),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download="only-us-chat.txt";a.click();URL.revokeObjectURL(url);
  }
  async function startVoice(){
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){toast("Voice recording needs HTTPS and a supported browser.");return}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      recorder=new MediaRecorder(stream);recordChunks=[];
      recorder.ondataavailable=e=>{if(e.data.size)recordChunks.push(e.data)};
      recorder.onstop=async()=>{
        const blob=new Blob(recordChunks,{type:recorder.mimeType||"audio/webm"});
        stream.getTracks().forEach(t=>t.stop());
        $("recordBtn").classList.remove("recording");$("recordBtn").textContent="🎙";recording=false;
        if(blob.size)await uploadAttachment(new File([blob],`voice-note.${(blob.type.split("/")[1]||"webm").split(";")[0]}`,{type:blob.type}),"", "voice");
      };
      recorder.start();recording=true;$("recordBtn").classList.add("recording");$("recordBtn").textContent="■";toast("Recording… tap stop when finished");
    }catch(e){toast("Microphone permission was denied or unavailable.")}
  }
  async function init(){
    if(!window.supabase||!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY){loginError.textContent="Add Supabase URL and publishable key in config.js.";return}
    db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
    const {data}=await db.auth.getSession();if(data.session)await enter(data.session);
    db.auth.onAuthStateChange(async(_event,s)=>{if(s)await enter(s);else{session=null;if(channel)db.removeChannel(channel);showLogin()}});
  }
  loginForm.addEventListener("submit",async e=>{e.preventDefault();loginError.textContent="";const {error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)loginError.textContent="Login failed. Check your email and password."});
  messageForm.addEventListener("submit",sendText);
  $("heartBtn").addEventListener("click",()=>$("emojiTray").classList.toggle("hidden"));
  $("emojiTray").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{messageInput.value+=b.textContent;messageInput.focus()}));
  $("fileInput").addEventListener("change",e=>{selectedFile=e.target.files[0]||null;if(selectedFile){const p=$("attachmentPreview");p.textContent=`Selected: ${selectedFile.name} · Send a message to upload`;p.classList.remove("hidden")}});
  $("recordBtn").addEventListener("click",()=>recording?recorder.stop():startVoice());
  $("chatMenuBtn").addEventListener("click",()=>$("chatMenu").classList.toggle("hidden"));
  $("clearChatBtn").addEventListener("click",()=>{$("chatMenu").classList.add("hidden");clearMine()});
  $("deleteChatBtn").addEventListener("click",()=>{$("chatMenu").classList.add("hidden");deleteBoth()});
  $("exportChatBtn").addEventListener("click",()=>{$("chatMenu").classList.add("hidden");exportChat()});
  $("logoutBtn").addEventListener("click",async()=>{await db.auth.signOut();messageList.replaceChildren();known.clear()});
  messageInput.addEventListener("focus",()=>setTimeout(()=>bottomAnchor.scrollIntoView({behavior:"smooth",block:"end"}),250));
  init();
})();