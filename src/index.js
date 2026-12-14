const headers = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "content-type" };
const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers });
const words = [
 ["奶茶","果汁"],["可乐","雪碧"],["火锅","烧烤"],["西瓜","哈密瓜"],["手机","平板"],["猫","狗"],["咖啡","奶茶"],["飞机","高铁"],["夏天","冬天"],["太阳","月亮"],["饺子","包子"],["面包","蛋糕"],["老虎","狮子"],["篮球","足球"],["电影","电视剧"],["雨伞","雨衣"],["牙刷","梳子"],["牛肉","羊肉"],["海边","湖边"],["露营","野餐"]
];
function code(){ return Math.random().toString(36).slice(2,7).toUpperCase(); }
export default {
 async fetch(req, env) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null,{headers});
  if (url.pathname === "/api/rooms" && req.method === "POST") {
   const body = await req.json().catch(()=>({}));
   const room = code(), playerId = crypto.randomUUID(), token = crypto.randomUUID();
   const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
   const r = await stub.fetch("https://room/init", {method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({room,host:playerId,hostToken:token,name:(body.name||"房主").slice(0,12)})});
   if (!r.ok) return r;
   return json({room,playerId,token});
  }
  if (url.pathname.startsWith("/api/room/")) {
   const room = url.pathname.split("/").pop().toUpperCase();
   const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
   const body = await req.json().catch(()=>({}));
   const endpoint = url.pathname.split("/").pop();\n   return stub.fetch("https://room/"+endpoint+url.search,{method:req.method,headers:{"content-type":"application/json"},body:req.method==="GET"?undefined:JSON.stringify(body)});
  }
  if (url.pathname === "/ws") {
   const room = (url.searchParams.get("room")||"").toUpperCase();
   const stub = env.ROOMS.get(env.ROOMS.idFromName(room));
   return stub.fetch("https://room/ws"+url.search,{headers:req.headers});
  }
  if (env.ASSETS) return env.ASSETS.fetch(req);
  return new Response("Party Room is running");
 }
};
export class GameRoom {
 constructor(ctx, env){ this.ctx=ctx; this.env=env; this.state=null; this.ready=this.load(); }
 async load(){ this.state=await this.ctx.storage.get("state") || null; }
 async save(){ await this.ctx.storage.put("state",this.state); }
 sendAll(data){ const msg=JSON.stringify(data); for(const ws of this.ctx.getWebSockets()) { try{ws.send(msg)}catch{} } }
 async broadcast(){ this.sendAll({type:"state",state:this.publicState()}); }
 publicState(){
  if(!this.state) return null;
  return {room:this.state.room,phase:this.state.phase,players:this.state.players.map(p=>({id:p.id,name:p.name,alive:p.alive,host:p.id===this.state.host})),round:this.state.round,turn:this.state.turn,wordsRevealed:this.state.phase==="ended"?{civilian:this.state.civilian,undercover:this.state.undercover}:undefined,result:this.state.result};
 }
 async fetch(req){
  await this.ready;
  const url=new URL(req.url);
  if(url.pathname==="/init" && req.method==="POST"){
   if(this.state) return new Response("exists",{status:409});
   const b=await req.json();
   this.state={room:b.room,host:b.host,players:[{id:b.host,token:b.hostToken,name:b.name,alive:true}],phase:"lobby",round:1,turn:0,roles:{},civilian:null,undercover:null,result:null,votes:{}};
   await this.save(); return Response.json({ok:true});
  }
  if(url.pathname==="/join" && req.method==="POST"){
   if(!this.state) return new Response("房间不存在",{status:404});
   const b=await req.json();
   if(this.state.phase!=="lobby") return new Response("游戏已经开始",{status:409});
   if(this.state.players.length>=20) return new Response("房间已满",{status:409});
   const p={id:crypto.randomUUID(),token:crypto.randomUUID(),name:(b.name||"玩家").slice(0,12),alive:true};
   this.state.players.push(p); await this.save(); await this.broadcast();
   return Response.json({playerId:p.id,token:p.token});
  }
  if(url.pathname==="/state"){
   if(!this.state) return new Response("房间不存在",{status:404});
   return Response.json(this.publicState());
  }
  if(url.pathname==="/start" && req.method==="POST"){
   const b=await req.json(); if(!this.auth(b)) return new Response("无权限",{status:403});
   if(this.state.players.length<3) return new Response("至少需要3名玩家",{status:400});
   if(this.state.phase!=="lobby") return new Response("游戏已开始",{status:409});
   const pair=words[Math.floor(Math.random()*words.length)];
   this.state.civilian=pair[0]; this.state.undercover=pair[1];
   const undercoverCount=Math.max(1,Math.min(4,Number(b.undercover)||1));
   const whiteCount=Math.max(1,Math.min(2,Number(b.whiteboard)||1));
   const ids=this.state.players.map(p=>p.id).sort(()=>Math.random()-.5);
   this.state.roles={};
   ids.forEach((id,i)=>this.state.roles[id]=i<whiteCount?"white":i<whiteCount+undercoverCount?"undercover":"civilian");
   this.state.phase="playing"; this.state.turn=0; this.state.votes={}; await this.save(); await this.broadcast(); return Response.json({ok:true});
  }
  if(url.pathname==="/vote" && req.method==="POST"){
   const b=await req.json(); const voter=this.state?.players.find(p=>p.id===b.playerId&&p.token===b.token&&p.alive); if(!voter||this.state.phase!=="voting") return new Response("当前不能投票",{status:403});
   if(!this.state.players.find(p=>p.id===b.target&&p.alive)) return new Response("目标无效",{status:400});
   this.state.votes[b.playerId]=b.target;
   const alive=this.state.players.filter(p=>p.alive);
   if(alive.every(p=>this.state.votes[p.id])){
    const counts={}; Object.values(this.state.votes).forEach(id=>counts[id]=(counts[id]||0)+1);
    const max=Math.max(...Object.values(counts)); const top=Object.keys(counts).filter(id=>counts[id]===max);
    if(top.length===1){const out=this.state.players.find(p=>p.id===top[0]); out.alive=false; out.eliminatedRole=this.state.roles[out.id];}
    this.state.votes={}; this.state.round++;
    const aliveNow=this.state.players.filter(p=>p.alive);
    const whites=aliveNow.filter(p=>this.state.roles[p.id]==="white").length;
    const unders=aliveNow.filter(p=>this.state.roles[p.id]==="undercover").length;
    const civs=aliveNow.length-whites-unders;
    if(whites===0&&unders===0) {this.state.phase="ended";this.state.result="平民获胜";}
    else if(unders+whites>=civs) {this.state.phase="ended";this.state.result="卧底与白板获胜";}
    else this.state.phase="playing";
   }
   await this.save(); await this.broadcast(); return Response.json({ok:true});
  }
  if(url.pathname==="/voting" && req.method==="POST"){
   const b=await req.json(); if(!this.auth(b)||this.state.phase!=="playing") return new Response("无权限",{status:403});
   this.state.phase="voting";this.state.votes={};await this.save();await this.broadcast();return Response.json({ok:true});
  }
  if(url.pathname==="/me"){
   const id=url.searchParams.get("id"), token=url.searchParams.get("token");
   const p=this.state?.players.find(x=>x.id===id&&x.token===token);
   if(!p) return new Response("身份验证失败",{status:403});
   return Response.json({id:p.id,name:p.name,role:this.state.roles[id]||null,word:this.state.roles[id]==="civilian"?this.state.civilian:this.state.roles[id]==="undercover"?this.state.undercover:null,alive:p.alive,host:id===this.state.host,phase:this.state.phase});
  }
  if(url.pathname==="/ws"){
   if(req.headers.get("Upgrade")!=="websocket") return new Response("WebSocket required",{status:426});
   const pair=new WebSocketPair();this.ctx.acceptWebSocket(pair[1]);pair[1].send(JSON.stringify({type:"state",state:this.publicState()}));return new Response(null,{status:101,webSocket:pair[0]});
  }
  return new Response("Not found",{status:404});
 }
 auth(b){const p=this.state?.players.find(x=>x.id===b.playerId&&x.token===b.token);return !!p&&b.playerId===this.state.host;}
 async webSocketMessage(ws,msg){ await this.ready; try{const d=JSON.parse(msg);if(d.type==="ping")ws.send(JSON.stringify({type:"pong"}));}catch{} }
 webSocketClose(){}
}