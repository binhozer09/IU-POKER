import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, idempotency-key","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const rand=(n:number)=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n};
const shuffle=(a:any[])=>{for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const makeDeck=()=>shuffle(Array.from({length:52},(_,i)=>({r:i%13+2,s:Math.floor(i/13)})));
const score5=(c:any[])=>{
 const ranks=c.map(x=>x.r).sort((a,b)=>b-a),flush=c.every(x=>x.s===c[0].s),counts:any={};
 ranks.forEach(x=>counts[x]=(counts[x]||0)+1);
 const groups=Object.keys(counts).map(Number).sort((a,b)=>counts[b]-counts[a]||b-a),uniq=[...new Set(ranks)];
 let straight=0;if(uniq.length===5){if(uniq[0]-uniq[4]===4)straight=uniq[0];else if(uniq[0]===14&&uniq[1]===5)straight=5}
 const a=counts[groups[0]],b=counts[groups[1]];
 const cat=straight&&flush?8:a===4?7:a===3&&b===2?6:flush?5:straight?4:a===3?3:a===2&&b===2?2:a===2?1:0;
 const tie=(straight?[straight]:groups).reduce((x,y)=>x*15+y,0);
 return cat*1e10+tie;
};
const best=(cards:any[])=>{let high=0;for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++)high=Math.max(high,score5(cards.filter((_,k)=>k!==i&&k!==j)));return high};
const catOf=(v:number)=>Math.floor(v/1e10);
const pickPrize=(_buy:number,_table:number)=>{
  // Probabilidades exatas por giro: X3 = 1/20, X4 = 1/120 e Ouro = 1/1.000.000.
  // X2 recebe todos os resultados restantes. O sorteio único usa 3.000.000
  // resultados equiprováveis para representar exatamente os três denominadores.
  const roll=rand(3000000);
  if(roll<3)return 1000;       // 3 / 3.000.000 = 1 em 1.000.000
  if(roll<25003)return 4;      // 25.000 / 3.000.000 = 1 em 120
  if(roll<175003)return 3;     // 150.000 / 3.000.000 = 1 em 20
  return 2;                    // restante: X2
};
const next=(s:any,i:number,p:(j:number)=>boolean)=>{for(let k=1;k<=s.N;k++){const j=(i+k)%s.N;if(p(j))return j}return -1};
const live=(s:any)=>s.S.fold.filter((x:boolean)=>!x).length;
const canAct=(s:any,i:number)=>!s.S.fold[i]&&s.S.st[i]>0;
const total=(s:any)=>s.S.tot.reduce((a:number,b:number)=>a+b,0);
const post=(s:any,i:number,a:number)=>{a=Math.max(0,Math.min(a,s.S.st[i]));s.S.st[i]-=a;s.S.bet[i]+=a;s.S.tot[i]+=a};
const normalizeStacks=(s:any)=>{
 if(!s?.G?.st)return;
 s.G.st=s.G.st.map((v:number)=>Math.max(0,Math.floor(Number(v)||0)));
 if(s.S?.st)s.S.st=s.S.st.map((v:number)=>Math.max(0,Math.floor(Number(v)||0)));
};
const bounds=(s:any,i:number)=>{const max=s.S.st[i]+s.S.bet[i],minimum=Math.max(10,s.S.cur?Math.max(s.S.cur*2,s.S.cur+s.S.bb):s.S.bb);return{maxTo:max,minTo:Math.min(minimum,max),can:max>s.S.cur}};
const deal=(s:any)=>{const n=s.S.stage===1?3:1;for(let i=0;i<n;i++)s.S.board.push(s.S.d.pop())};
const equity=(s:any)=>{const ids=s.S.fold.map((f:boolean,i:number)=>f?-1:i).filter((i:number)=>i>=0);if(ids.length<2){s.S.eq=null;return}const w=ids.map(()=>0),n=120,need=5-s.S.board.length;for(let z=0;z<n;z++){const d=shuffle([...s.S.d]),bd=[...s.S.board,...d.slice(0,need)],scores=ids.map((i:number)=>best([...s.S.h[i],...bd])),mx=Math.max(...scores),count=scores.filter((x:number)=>x===mx).length;scores.forEach((x:number,k:number)=>{if(x===mx)w[k]+=1/count})}s.S.eq={};ids.forEach((id:number,k:number)=>s.S.eq[id]=(w[k]/n*100).toFixed(2))};
const distributePots=(tot:number[],fold:boolean[],scores:Record<number,number>,button:number,count:number)=>{
 const won=tot.map(()=>0),live=fold.map((f,i)=>!f?i:-1).filter(i=>i>=0);
 const levels=[...new Set(tot.filter(x=>x>0))].sort((a,b)=>a-b);
 let prev=0;
 for(const level of levels){
  const contributors=tot.map((x,i)=>x>=level?i:-1).filter(i=>i>=0);
  const amount=(level-prev)*contributors.length;prev=level;
  if(amount<=0)continue;
  let eligible=contributors.filter(i=>!fold[i]);
  if(!eligible.length)eligible=live;
  if(!eligible.length)continue;
  if(eligible.length===1){won[eligible[0]]+=amount;continue;}
  const high=Math.max(...eligible.map(i=>Number(scores[i])||0));
  const winners=eligible.filter(i=>(Number(scores[i])||0)===high);
  const ordered=winners.sort((a,b)=>((a-button+count)%count)-((b-button+count)%count));
  const share=Math.floor(amount/ordered.length),odd=amount%ordered.length;
  ordered.forEach((i,k)=>won[i]+=share+(k<odd?1:0));
 }
 return won;
};
const settleHand=(s:any)=>{
 const S=s.S,ids=S.fold.map((f:boolean,i:number)=>f?-1:i).filter((i:number)=>i>=0),scores:any={};S.over=true;S.turn=-1;S.show=ids.length>1;
 if(ids.length>1)ids.forEach((i:number)=>scores[i]=best([...S.h[i],...S.board]));
 const won=distributePots(S.tot,S.fold,scores,s.G.btn,s.N);
 won.forEach((x:number,i:number)=>S.st[i]=Math.max(0,Math.floor(Number(S.st[i])||0))+x);s.G.st=[...S.st];S.ws=won.map((x:number,i:number)=>x>0?i:-1).filter((i:number)=>i>=0);S.eq=null;
 S.result={winner_seats:S.ws,won,total:won.reduce((a:number,b:number)=>a+b,0),hand_rank:ids.length>1?catOf(Math.max(...ids.map((i:number)=>scores[i]||0))):-1};
 s.last_hand_result={winner_seats:[...S.ws],won:[...won],total:S.result.total,hand_rank:S.result.hand_rank};
 S.hands++;
 const alive=S.st.map((x:number)=>x>0).filter(Boolean).length;
 if(S.st[0]<=0||alive<=1){
  s.completed=true;
  s.user_finish_place=S.st[0]>0?1:alive+1;
  s.winner_user_id=S.st[0]>0?s.user_id:null;
  return;
 }
 // Preserva a mão encerrada por 2,5s para exibir pote, fichas e WIN.
};
const beginHand=(s:any)=>{
 const G=s.G,N=s.N,alive=G.st.map((x:number,i:number)=>x>0?i:-1).filter((i:number)=>i>=0);
 if(G.st[0]<=0||alive.length<=1){s.completed=true;s.user_finish_place=G.st[0]>0?1:alive.length+1;s.winner_user_id=G.st[0]>0?s.user_id:null;return}
 const handNumber=(Number(G.hands)||0)+1;G.hands=handNumber;
 const [sb,bb]=[[10,20],[15,30],[25,50],[50,100],[75,150],[100,200],[150,300],[200,400]][Math.min(Math.floor((handNumber-1)/5),7)];
 G.btn=next(s,G.btn,(i:number)=>G.st[i]>0);
 const d=makeDeck(),S:any={d,st:[...G.st],bet:Array(N).fill(0),tot:Array(N).fill(0),fold:G.st.map((x:number)=>x<=0),acted:Array(N).fill(false),lastAction:Array(N).fill(null),h:G.st.map((x:number)=>x>0?[d.pop(),d.pop()]:[]),dealt:false,board:[],stage:0,over:false,show:false,msg:null,sb,bb,cur:0,turn:-1,btn:G.btn,hands:G.hands||0};
 // Ante fixo: 20 fichas de cada jogador no início de cada mão, antes dos blinds.
 // post() é chamado uma única vez aqui; fold não devolve o ante.
 G.st.forEach((stack:number,i:number)=>{if(stack<=0)return;post({S},i,Math.min(20,stack))});
 const small=alive.length===2?G.btn:next(s,G.btn,(i:number)=>G.st[i]>0),big=next(s,small,(i:number)=>G.st[i]>0);
 post({S},small,sb);post({S},big,bb);S.cur=Math.max(S.bet[small],S.bet[big]);G.st=[...S.st];S.turn=next(s,big,(i:number)=>canAct({S},i));s.S=S;
};
const applyAction=(s:any,i:number,kind:string,to?:number)=>{
 const S=s.S;if(!S||S.over||S.turn!==i)throw new Error("NOT_YOUR_TURN");
 // Reconcile the current wager against every seat before computing a call.
 // This prevents a stale S.cur from hiding or undercharging a bot raise.
 S.cur=Math.max(Number(S.cur)||0,...(Array.isArray(S.bet)?S.bet.map((v:number)=>Number(v)||0):[]));
 s.last_hand_result=null;
 S.lastAction??=Array(s.N).fill(null);
 if(kind==="fold"){S.fold[i]=true;S.lastAction[i]={text:"DESISTIU",type:"fold"};}
 else if(kind==="check_call"){const call=S.cur-S.bet[i];if(call>0)post(s,i,call);S.lastAction[i]=call>0?{text:"PAGOU "+call,type:"call"}:{text:"PASSOU",type:"check"};}
 else if(kind==="raise"){
  const b=bounds(s,i);if(!b.can)throw new Error("RAISE_NOT_ALLOWED");
  const target=Math.max(b.minTo,Math.min(Number(to),b.maxTo));if(!Number.isFinite(target)||target<=S.cur)throw new Error("INVALID_RAISE");
  const amount=Math.max(0,target-S.bet[i]);post(s,i,amount);S.lastAction[i]={text:(S.cur>0?"AUMENTOU ":"APOSTOU ")+amount,type:"bet"};
  if(S.bet[i]>S.cur){S.cur=S.bet[i];S.acted=S.acted.map(()=>false)}
 }else throw new Error("INVALID_ACTION");
 S.acted[i]=true;
 if(live(s)===1){settleHand(s);return}
 const need=S.fold.map((f:boolean,k:number)=>!f&&S.st[k]>0&&(!S.acted[k]||S.bet[k]<S.cur)?k:-1).filter((k:number)=>k>=0);
 if(!need.length){endRound(s);return}
 S.turn=next(s,i,(j:number)=>need.includes(j));
};
const endRound=(s:any)=>{
 const S=s.S;S.bet=S.bet.map(()=>0);S.cur=0;S.acted=S.acted.map(()=>false);
 const canBet=S.fold.map((f:boolean,k:number)=>!f&&S.st[k]>0).filter(Boolean).length;
 if(S.stage===3){settleHand(s);return}
 if(canBet<=1){S.turn=-1;equity(s);runout(s);return}
 S.stage++;deal(s);S.turn=next(s,S.btn,(i:number)=>canAct(s,i));
};
const runout=(s:any)=>{const S=s.S;if(S.stage<3){S.stage++;deal(s)}if(S.stage===3)settleHand(s)};
const botEquity=(s:any,i:number)=>{
 // Mesma estimativa do APRENDER: o bot conhece apenas a própria mão e as cartas públicas.
 const S=s.S,active=S.fold.map((f:boolean,k:number)=>!f&&k!==i?k:-1).filter((k:number)=>k>=0);
 if(!S.h[i]||S.h[i].length!==2)return 0;
 const known=new Set([...S.h[i],...S.board].map((c:any)=>c.r+":"+c.s));
 const pool=makeDeck().filter((c:any)=>!known.has(c.r+":"+c.s));
 const needed=active.length*2+(5-S.board.length);if(needed>pool.length)return 0;
 const samples=120;let share=0;
 for(let z=0;z<samples;z++){
  const d=shuffle([...pool]);let p=0;
  const opp=active.map(()=>[d[p++],d[p++]]);
  const board=[...S.board];while(board.length<5)board.push(d[p++]);
  const mine=best([...S.h[i],...board]),scores=opp.map((h:any[])=>best([...h,...board]));
  const max=Math.max(mine,...scores),ties=(mine===max?1:0)+scores.filter((v:number)=>v===max).length;
  if(mine===max)share+=1/ties;
 }
 return share/samples;
};
const botAction=(s:any)=>{
 const S=s.S,i=S.turn;if(!S||S.over||i<=0)return;
 const call=Math.max(0,S.cur-S.bet[i]),pot=total(s),eq=botEquity(s,i),b=bounds(s,i);
 const profiles=[{tight:.04,agg:.55,bluff:.025},{tight:0,agg:.72,bluff:.055},{tight:-.035,agg:.82,bluff:.085},{tight:.025,agg:.62,bluff:.035},{tight:-.015,agg:.76,bluff:.065}];
 const p=profiles[(i-1)%profiles.length],n=s.N,dist=(i-S.btn+n)%n,late=dist>=Math.floor(n/2);
 const potOdds=call>0?call/(pot+call):0,value=eq+(rand(10000)/10000-.5)*.025+(late?.025:0)-p.tight;
 const raiseChance=Math.min(.95,p.agg+(late?.08:0));
 const size=()=>Math.min(b.maxTo,Math.max(b.minTo,S.cur+Math.ceil((pot+call)*(eq>.82?.85:.62))));
 if(call>0){
  if(value<potOdds-.075)applyAction(s,i,"fold");
  else if(b.can&&value>Math.max(.59,potOdds+.19)&&rand(10000)/10000<raiseChance)applyAction(s,i,"raise",size());
  else applyAction(s,i,"check_call");
 }else if(b.can&&((value>(late?.54:.61)&&rand(10000)/10000<raiseChance)||rand(10000)/10000<p.bluff)){
  applyAction(s,i,"raise",size());
 }else applyAction(s,i,"check_call");
};
const advanceBots=(s:any)=>{
 let guard=0;
 while(!s.completed&&guard++<300){
  if(s.S?.over)break;
  if(!s.S){beginHand(s);if(s.completed)break}
  if(s.S?.over)break;
  if(s.S.turn===0)break;
  if(s.S.turn>0){botAction(s);continue}
  if(s.S.turn===-1){runout(s);break}
  break;
 }
};
const publicState=(s:any)=>{
 const S=s.S?structuredClone(s.S):null;
 // Mantém a presença das duas cartas dos bots para a mesa renderizar os versos,
 // mas substitui os valores reais até o showdown para não revelar as mãos.
 if(S&&!S.show)S.h=S.h.map((h:any[],i:number)=>i===0?h:(h?.length===2?[{r:2,s:0},{r:2,s:0}]:[]));
 return {match_id:s.match_id,table_size:s.N,buy_in:s.buy_in,prize:s.prize_amount,G:s.G,S,last_hand_result:s.last_hand_result||null,completed:!!s.completed,winner_user_id:s.winner_user_id||null,prize_amount:s.prize_amount||0,user_finish_place:s.user_finish_place??null,second_place_amount:s.N===6?s.buy_in:0};
};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({success:false,error:"METHOD_NOT_ALLOWED"},405);
 const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!anon||!service)return json({success:false,error:"SERVER_CONFIGURATION_ERROR"},500);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return json({success:false,error:"AUTH_REQUIRED"},401);
 const admin={apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"};
 try{
  const auth=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token}});
  if(!auth.ok)return json({success:false,error:"INVALID_SESSION"},401);
  const user=await auth.json();if(!user?.id)return json({success:false,error:"INVALID_SESSION"},401);
  const body=await req.json(),action=String(body?.action||""),matchId=String(body?.match_id||"");
  if(action==="reserve"){
   const tableSize=Number(body?.table_size),buyIn=Number(body?.buy_in),key=String(req.headers.get("Idempotency-Key")||body?.idempotency_key||"");
   if(![3,6].includes(tableSize)||![1,3,5,10,20,50,100,250,500].includes(buyIn)||key.length<12||key.length>100)return json({success:false,error:"INVALID_MATCH_PARAMETERS"},400);
   const rpc=await fetch(url+"/rest/v1/rpc/iu_poker_reserve_buyin",{method:"POST",headers:admin,body:JSON.stringify({p_user_id:user.id,p_table_size:tableSize,p_buy_in:buyIn,p_idempotency_key:key})});
   const result=await rpc.json().catch(()=>({}));
   if(!rpc.ok){const m=String(result?.message||result?.details||"");const error=m.includes("INSUFFICIENT_FUNDS")?"INSUFFICIENT_FUNDS":m.includes("CPF_REQUIRED")?"CPF_REQUIRED":m.includes("WALLET_NOT_FOUND")?"WALLET_NOT_FOUND":"RESERVATION_FAILED";return json({success:false,error},error==="INSUFFICIENT_FUNDS"?409:400)}
   return json({success:true,reservation:result,playable:true},201);
  }
  if(!uuid(matchId))return json({success:false,error:"INVALID_MATCH_ID"},400);
  const get=await fetch(url+"/rest/v1/iu_poker_matches?id=eq."+matchId+"&select=id,user_id,table_size,buy_in,prize_multiplier,prize_amount,status,server_state,settled_at,updated_at&limit=1",{headers:admin});
  const rows=await get.json();if(!get.ok||!rows?.[0]||rows[0].user_id!==user.id)return json({success:false,error:"MATCH_NOT_FOUND"},404);
  const row=rows[0];
  let state=row.server_state?.engine||null;
  if(action==="cancel"){
   const rpc=await fetch(url+"/rest/v1/rpc/iu_poker_refund_reserved",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId,p_reason:"cancelled_by_player_before_server_start"})});
   const result=await rpc.json().catch(()=>({}));if(!rpc.ok)return json({success:false,error:"MATCH_NOT_REFUNDABLE"},409);return json({success:true,refund:result});
  }
  if(action==="forfeit"){
   if(row.status!=="STARTED"||!state||state.completed)return json({success:false,error:"MATCH_NOT_ACTIVE"},409);
   state.completed=true;state.winner_user_id=null;state.user_finish_place=null;state.prize_amount=0;
   if(state.G?.st)state.G.st[0]=0;
   if(state.S){state.S.fold[0]=true;state.S.over=true;state.S.show=true;state.S.turn=-1;state.S.result={winner_seats:[],won:state.S.tot.map(()=>0),total:0,hand_rank:-1};}
   const save=await fetch(url+"/rest/v1/rpc/iu_poker_store_engine_state",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId,p_expected_updated_at:row.updated_at,p_server_state:{engine:state,winner_user_id:null,prize_amount:0,user_finish_place:null},p_status:"COMPLETED",p_prize_multiplier:Number(row.prize_multiplier||0),p_prize_amount:0})});
   const saved=await save.json().catch(()=>({}));
   if(!save.ok||saved?.saved!==true)return json({success:false,error:"MATCH_FORFEIT_CONFLICT"},409);
   return json({success:true,state:publicState(state)});
  }
  if(action==="settle"){
   if(row.status!=="COMPLETED"&&!row.settled_at)return json({success:false,error:"MATCH_NOT_COMPLETED"},409);
   const rpc=await fetch(url+"/rest/v1/rpc/iu_poker_settle_match",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId})});
   const result=await rpc.json().catch(()=>({}));if(!rpc.ok){const m=String(result?.message||result?.details||"");return json({success:false,error:m.includes("SERVER_RESULT_MISSING")?"SERVER_RESULT_MISSING":m.includes("INVALID_PRIZE_AMOUNT")?"INVALID_PRIZE_AMOUNT":"SETTLEMENT_FAILED"},409)}
   return json({success:true,settlement:result});
  }
  if(action==="start"){
   if(state)return json({success:true,state:publicState(state),reused:true});
   if(row.status!=="RESERVED")return json({success:false,error:"MATCH_NOT_RESERVED"},409);
   const seatsRes=await fetch(url+"/rest/v1/iu_poker_match_seats?match_id=eq."+matchId+"&select=seat_index,user_id,is_bot,display_name,stack&order=seat_index.asc",{headers:admin});
   const seats=await seatsRes.json();if(!seatsRes.ok||!Array.isArray(seats)||seats.length!==row.table_size||!seats.some((x:any)=>x.user_id===user.id&&!x.is_bot))return json({success:false,error:"MATCH_SEATS_INVALID"},409);
   const mult=pickPrize(Number(row.buy_in),Number(row.table_size)),amount=Number(row.buy_in)*mult;
   state={match_id:matchId,user_id:user.id,N:Number(row.table_size),buy_in:Number(row.buy_in),prize_amount:amount,prize_multiplier:mult,G:{st:seats.map(()=>500),btn:rand(Number(row.table_size)),hands:0,tn:100000+rand(900000)},S:null,completed:false,winner_user_id:null,user_finish_place:null};
   beginHand(state);advanceBots(state);
   const save=await fetch(url+"/rest/v1/rpc/iu_poker_store_engine_state",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId,p_expected_updated_at:row.updated_at,p_server_state:{engine:state,winner_user_id:state.winner_user_id,prize_amount:state.prize_amount,user_finish_place:state.user_finish_place??null},p_status:state.completed?"COMPLETED":"STARTED",p_prize_multiplier:mult,p_prize_amount:amount})});
   const saved=await save.json().catch(()=>({}));if(!save.ok||saved?.saved!==true)return json({success:false,error:"MATCH_START_CONFLICT"},409);
   return json({success:true,state:publicState(state)});
  }
  if(action==="state"){
   if(!state)return json({success:false,error:"MATCH_NOT_STARTED"},409);
   normalizeStacks(state);
   return json({success:true,state:publicState(state)});
  }
  if(action==="advance"){
   if(row.status!=="STARTED"||!state||state.completed)return json({success:false,error:"MATCH_NOT_ACTIVE"},409);
   if(state.S?.over){state.S=null;beginHand(state);}
   advanceBots(state);
   const save=await fetch(url+"/rest/v1/rpc/iu_poker_store_engine_state",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId,p_expected_updated_at:row.updated_at,p_server_state:{engine:state,winner_user_id:state.winner_user_id,prize_amount:state.prize_amount,user_finish_place:state.user_finish_place??null},p_status:state.completed?"COMPLETED":"STARTED",p_prize_multiplier:Number(row.prize_multiplier||2),p_prize_amount:Number(row.prize_amount||state.prize_amount||0)})});
   const saved=await save.json().catch(()=>({}));
   if(!save.ok||saved?.saved!==true)return json({success:false,error:"MATCH_STATE_CONFLICT"},409);
   return json({success:true,state:publicState(state)});
  }
  if(action==="action"){
   if(row.status!=="STARTED"||!state||state.completed)return json({success:false,error:"MATCH_NOT_ACTIVE"},409);
   const actionId=String(body?.action_id||"");
   if(!uuid(actionId))return json({success:false,error:"INVALID_ACTION_ID"},400);
   normalizeStacks(state);
   const kind=String(body?.move||"");const amount=body?.to===undefined?undefined:Number(body.to);
   applyAction(state,0,kind,amount);advanceBots(state);
   const save=await fetch(url+"/rest/v1/rpc/iu_poker_store_engine_action",{method:"POST",headers:admin,body:JSON.stringify({p_match_id:matchId,p_expected_updated_at:row.updated_at,p_server_state:{engine:state,winner_user_id:state.winner_user_id,prize_amount:state.prize_amount,user_finish_place:state.user_finish_place??null},p_status:state.completed?"COMPLETED":"STARTED",p_prize_multiplier:Number(row.prize_multiplier||2),p_prize_amount:Number(row.prize_amount||state.prize_amount||0),p_action_request_id:actionId,p_action_payload:{move:kind,to:amount??null}})});
   const saved=await save.json().catch(()=>({}));
   if(!save.ok||saved?.saved!==true)return json({success:false,error:"MATCH_STATE_CONFLICT"},409);
   const latestRes=await fetch(url+"/rest/v1/iu_poker_matches?id=eq."+matchId+"&select=server_state,status&limit=1",{headers:admin});
   const latestRows=await latestRes.json().catch(()=>[]);
   const latestEngine=latestRows?.[0]?.server_state?.engine;
   if(!latestRes.ok||!latestEngine)return json({success:false,error:"MATCH_STATE_UNAVAILABLE"},503);
   return json({success:true,state:publicState(latestEngine),duplicate:!!saved.duplicate});
  }
  return json({success:false,error:"UNKNOWN_ACTION"},400);
 }catch(e){const msg=e instanceof Error?e.message:"INTERNAL_ERROR";return json({success:false,error:msg},400)}
});