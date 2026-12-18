import React,{useEffect,useMemo,useRef,useState} from 'react'
import {Radio,Users,Globe2,Gavel,Wallet,Trophy,Search,Plus,ArrowRight,Upload,Wifi,WifiOff,RefreshCw,History,ShieldCheck} from 'lucide-react'
import seedTeams from './data/teams.json'
import seedPlayers from './data/players.json'
import TeamCard from './components/TeamCard'
import {formatCr,nextBid,canBuy,aiShouldBid,csvToPlayers} from './lib/auction'
import {supabase} from './lib/supabase'

const strategies=['balanced','aggressive','budget','allrounder','bowling']
const cloneTeams=()=>seedTeams.map(t=>({...t,squad:[],overseasCount:0,spent:0}))
const makeRoomCode=()=>Math.random().toString(36).slice(2,8).toUpperCase()
export default function App(){
 const [mode,setMode]=useState('single'),[teams,setTeams]=useState(cloneTeams),[players,setPlayers]=useState(seedPlayers)
 const [selectedTeam,setSelectedTeam]=useState('CSK'),[humanTeams,setHumanTeams]=useState(['CSK']),[playerIndex,setPlayerIndex]=useState(0)
 const [currentBid,setCurrentBid]=useState(0),[bidTeam,setBidTeam]=useState(null),[logs,setLogs]=useState([])
 const [sold,setSold]=useState([]),[unsold,setUnsold]=useState([]),[search,setSearch]=useState(''),[roleFilter,setRoleFilter]=useState('ALL')
 const [roomCode,setRoomCode]=useState(''),[joinCode,setJoinCode]=useState(''),[roomName,setRoomName]=useState('Friday night auction')
 const [displayName,setDisplayName]=useState('Player'),[roomStatus,setRoomStatus]=useState('Not connected'),[isHost,setIsHost]=useState(false)
 const [strategy,setStrategy]=useState('balanced'),[showSetup,setShowSetup]=useState(true),[notice,setNotice]=useState(''),[spectators,setSpectators]=useState([])
 const channelRef=useRef(null),fileRef=useRef(null),player=players[playerIndex]
 const isHuman=teamId=>humanTeams.includes(teamId)
 const updateNotice=t=>{setNotice(t);setTimeout(()=>setNotice(''),3500)}
 const filtered=useMemo(()=>players.filter(p=>!sold.some(s=>s.player.id===p.id)&&!unsold.some(s=>s.id===p.id)&&(!search||p.name.toLowerCase().includes(search.toLowerCase()))&&(roleFilter==='ALL'||p.role===roleFilter)),[players,sold,unsold,search,roleFilter])
 const teamsById=Object.fromEntries(teams.map(t=>[t.id,t]))
 const reset=()=>{setTeams(cloneTeams());setPlayerIndex(0);setCurrentBid(0);setBidTeam(null);setLogs([]);setSold([]);setUnsold([]);updateNotice('Auction reset. All budgets restored.')}
 const selectHumanTeam=id=>{setHumanTeams(prev=>prev.includes(id)?prev.filter(x=>x!==id):prev.length<10?[...prev,id]:prev)}
 const sendState=payload=>{if(channelRef.current)channelRef.current.send({type:'broadcast',event:'auction',payload})}
 const applyRemote=payload=>{if(!payload)return; if(payload.teams)setTeams(payload.teams);if(payload.playerIndex!==undefined)setPlayerIndex(payload.playerIndex);if(payload.currentBid!==undefined)setCurrentBid(payload.currentBid);if(payload.bidTeam!==undefined)setBidTeam(payload.bidTeam);if(payload.logs)setLogs(payload.logs);if(payload.sold)setSold(payload.sold);if(payload.unsold)setUnsold(payload.unsold)}
 const stateSnapshot=()=>({teams,playerIndex,currentBid,bidTeam,logs,sold,unsold})
 const disconnect=()=>{if(channelRef.current){supabase?.removeChannel(channelRef.current);channelRef.current=null}setRoomStatus('Disconnected')}
 const createRoom=async()=>{
  if(!supabase){updateNotice('Add Supabase URL and anon key in Vercel environment variables to enable online rooms.');return}
  const code=makeRoomCode();setRoomCode(code);setIsHost(true)
  const channel=supabase.channel('ipl-room-'+code,{config:{broadcast:{self:true},presence:{key:displayName}}})
  channel.on('broadcast',{event:'auction'},({payload})=>applyRemote(payload))
  channel.on('broadcast',{event:'request-state'},()=>{if(channelRef.current===channel)channel.send({type:'broadcast',event:'auction',payload:stateSnapshot()})})
  channel.on('presence',{event:'sync'},()=>{const state=channel.presenceState();setSpectators(Object.keys(state))})
  channel.subscribe(status=>{if(status==='SUBSCRIBED'){channelRef.current=channel;channel.track({name:displayName,team:humanTeams[0]});setRoomStatus('Connected');updateNotice('Room created. Share code '+code)}})
 }
 const joinRoom=async()=>{
  if(!supabase){updateNotice('Add Supabase URL and anon key in Vercel environment variables to enable online rooms.');return}
  if(!joinCode.trim()){updateNotice('Enter a room code.');return}
  disconnect();const code=joinCode.trim().toUpperCase();setRoomCode(code);setIsHost(false)
  const channel=supabase.channel('ipl-room-'+code,{config:{broadcast:{self:true},presence:{key:displayName}}})
  channel.on('broadcast',{event:'auction'},({payload})=>applyRemote(payload))
  channel.on('presence',{event:'sync'},()=>setSpectators(Object.keys(channel.presenceState())))
  channel.subscribe(status=>{if(status==='SUBSCRIBED'){channelRef.current=channel;channel.track({name:displayName,team:humanTeams[0]});channel.send({type:'broadcast',event:'request-state',payload:{}});setRoomStatus('Connected');updateNotice('Joined room '+code)}})
 }
 useEffect(()=>()=>{if(channelRef.current&&supabase)supabase.removeChannel(channelRef.current)},[])
 const bid=teamId=>{
  if(!player)return
  const team=teamsById[teamId],amount=currentBid?nextBid(currentBid):player.basePrice
  if(!team||!canBuy(team,player,amount)){updateNotice('This team cannot afford this bid or has reached a squad limit.');return}
  if(mode==='wisher'&&!isHuman(teamId)){updateNotice('Spectator teams cannot bid in Wisher Mode.');return}
  if(mode==='multiplayer'&&!isHuman(teamId)){updateNotice('Only selected human teams can bid in this room.');return}
  const entry={teamId,amount,player:player.name,at:new Date().toLocaleTimeString()}
  setCurrentBid(amount);setBidTeam(teamId);setLogs(prev=>[entry,...prev].slice(0,100))
  const nextLogs=[entry,...logs].slice(0,100)
  sendState({...stateSnapshot(),currentBid:amount,bidTeam:teamId,logs:nextLogs})
 }
 const aiTurn=()=>{
  if(mode==='wisher'){updateNotice('Wisher Mode has no AI bidding.');return}
  if(!player)return
  const aiTeams=teams.filter(t=>!isHuman(t.id))
  const amount=currentBid?nextBid(currentBid):player.basePrice
  for(const t of aiTeams){const style=t.id==='CSK'?'allrounder':t.id==='RCB'?'budget':strategy;if(aiShouldBid(t,player,style,amount)){bidAI(t.id,amount);return}}
 }
 const bidAI=(teamId,amount)=>{
  const t=teamsById[teamId];if(!canBuy(t,player,amount))return
  const entry={teamId,amount,player:player.name,at:new Date().toLocaleTimeString(),ai:true}
  setCurrentBid(amount);setBidTeam(teamId);setLogs(prev=>[entry,...prev].slice(0,100));sendState({...stateSnapshot(),currentBid:amount,bidTeam:teamId,logs:[entry,...logs].slice(0,100)})
 }
 const sell=()=>{
  if(!player||!bidTeam){updateNotice('No bid received. Mark the player unsold instead.');return}
  const winner=teamsById[bidTeam],amount=currentBid
  if(!canBuy(winner,player,amount)){updateNotice('Sale blocked by purse or squad limit.');return}
  const updated=teams.map(t=>t.id!==bidTeam?t:{...t,purse:Number((t.purse-amount).toFixed(2)),spent:Number((t.spent+amount).toFixed(2)),squad:[...t.squad,player],overseasCount:t.overseasCount+(player.overseas?1:0)})
  setTeams(updated);const soldEntry={player,teamId:bidTeam,amount};setSold(prev=>[...prev,soldEntry]);setCurrentBid(0);setBidTeam(null)
  const next=playerIndex+1;setPlayerIndex(next);setLogs(prev=>[{teamId:bidTeam,amount,player:player.name,at:new Date().toLocaleTimeString(),result:'SOLD'},...prev])
  sendState({teams:updated,playerIndex:next,currentBid:0,bidTeam:null,sold:[...sold,soldEntry],logs})
 }
 const markUnsold=()=>{if(!player)return;setUnsold(prev=>[...prev,player]);setCurrentBid(0);setBidTeam(null);setPlayerIndex(i=>i+1);updateNotice(player.name+' marked UNSOLD.')}
 const restartUnsold=()=>{const remaining=players.filter(p=>unsold.some(u=>u.id===p.id));if(!remaining.length)return;setPlayers(prev=>[...prev,...remaining.map(p=>({...p,id:p.id+'-R2',set:'ACCELERATED'}))]);setUnsold([]);updateNotice('Unsold players added to accelerated round.')}
 const importCSV=e=>{const f=e.target.files?.[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{const rows=csvToPlayers(String(reader.result));if(rows.length){setPlayers(rows);reset();updateNotice(`Imported ${rows.length} players. Auction state reset.`)}else updateNotice('CSV could not be read. Check the sample template in README.')}};reader.readAsText(f)}
 const begin=()=>{if(!humanTeams.length){updateNotice('Select at least one franchise.');return}setSelectedTeam(humanTeams[0]);setShowSetup(false)}
 const activeTeam=teamsById[selectedTeam]
 return <div className="app-shell">
  <header className="topbar"><div className="brand"><div className="brand-icon"><Gavel size={21}/></div><div><b>IPL <span>2027</span> MOCK AUCTION</b><small>THE FRANCHISE BUILDER</small></div></div><div className="top-actions"><span className={`connection ${roomStatus==='Connected'?'online':''}`}>{roomStatus==='Connected'?<Wifi size={14}/>:<WifiOff size={14}/>} {roomStatus}</span><button className="icon-btn" onClick={reset} title="Reset auction"><RefreshCw size={17}/></button></div></header>
  <main>
   <section className="hero"><div><div className="eyebrow"><span className="live-dot"/> YOUR AUCTION. YOUR STRATEGY.</div><h1>Build a <em>champion.</em><br/>Own the auction.</h1><p>Pick your franchise, challenge the room and assemble your dream IPL squad.</p></div><div className="hero-stat"><Trophy size={22}/><b>10</b><small>FRANCHISES</small></div></section>
   {showSetup&&<section className="panel setup-panel"><div className="section-heading"><div><span className="eyebrow">01 / CONFIGURE YOUR SESSION</span><h2>Choose your auction mode</h2></div></div>
    <div className="mode-grid">
     <button className={`mode-card ${mode==='single'?'active':''}`} onClick={()=>{setMode('single');setHumanTeams([selectedTeam])}}><Radio/><b>Single Player</b><small>1 human franchise · 9 AI teams</small></button>
     <button className={`mode-card ${mode==='multiplayer'?'active':''}`} onClick={()=>setMode('multiplayer')}><Users/><b>Multiplayer</b><small>1–10 human franchises · remaining teams AI</small></button>
     <button className={`mode-card ${mode==='wisher'?'active':''}`} onClick={()=>setMode('wisher')}><Globe2/><b>Wisher Mode</b><small>Human franchises bid · other teams spectate</small></button>
    </div>
    <div className="setup-row"><div><span className="eyebrow">02 / SELECT FRANCHISES</span><h2>{mode==='single'?'Choose your team':'Choose human-controlled teams'}</h2><p>{mode==='single'?'The other nine teams will be controlled by AI.':mode==='multiplayer'?'Each selected team is controlled by a human participant. Remaining teams are AI.':'Unselected teams remain visible but cannot bid.'}</p></div><div className="selected-count">{humanTeams.length}<small>SELECTED</small></div></div>
    <div className="team-grid">{teams.map(t=><TeamCard key={t.id} team={t} selected={humanTeams.includes(t.id)} onClick={()=>mode==='single'?setHumanTeams([t.id]):selectHumanTeam(t.id)}/>)}</div>
    <div className="setup-footer"><div className="field"><label>DISPLAY NAME</label><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name"/></div><div className="field"><label>AI STRATEGY</label><select value={strategy} onChange={e=>setStrategy(e.target.value)}>{strategies.map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></div><button className="primary-btn" onClick={begin}>Continue to auction <ArrowRight size={17}/></button></div>
    {mode!=='single'&&<div className="room-tools"><div className="room-title"><b>Online room</b><small>Supabase configuration is required for cross-device rooms.</small></div><div className="room-create"><input value={roomName} onChange={e=>setRoomName(e.target.value)} aria-label="Room name"/><button className="secondary-btn" onClick={createRoom}><Plus size={15}/> Create public room</button></div><div className="room-join"><input value={joinCode} onChange={e=>setJoinCode(e.target.value)} placeholder="Enter room code"/><button className="secondary-btn" onClick={joinRoom}>Join room <ArrowRight size={15}/></button></div>{roomCode&&<div className="room-code">ROOM CODE <b>{roomCode}</b> <button onClick={()=>navigator.clipboard?.writeText(roomCode)}>Copy</button> · {spectators.length} connected</div>}</div>}
   </section>}
   {!showSetup&&<section className="auction-layout">
    <div className="auction-main">
     <div className="panel player-panel"><div className="player-top"><span className="eyebrow">LIVE LOT · {player?player.set:'AUCTION COMPLETE'}</span><span className="lot-count">LOT {Math.min(playerIndex+1,players.length)} / {players.length}</span></div>
      {player?<><div className="player-card"><div className="player-avatar">{player.name.split(' ').map(x=>x[0]).join('').slice(0,2)}</div><div className="player-info"><h2>{player.name}</h2><div className="player-tags"><span>{player.role}</span><span>{player.country}</span><span>{player.status}</span></div><small>{player.overseas?'OVERSEAS PLAYER':'INDIAN PLAYER'} · BASE PRICE</small></div><div className="base-price"><small>BASE PRICE</small><b>{formatCr(player.basePrice)}</b></div></div>
       <div className="active-team-row"><label>YOUR FRANCHISE</label><select value={selectedTeam} onChange={e=>setSelectedTeam(e.target.value)}>{humanTeams.map(id=><option key={id} value={id}>{id} — {teamsById[id]?.name}</option>)}</select><span>{mode==='wisher'?'Only selected franchises can bid.':mode==='multiplayer'?'Select the franchise assigned to your player.':'AI teams compete against you.'}</span></div>
       <div className="bid-stage"><div><small>CURRENT BID</small><strong>{formatCr(currentBid||player.basePrice)}</strong><span>{bidTeam?`Leading: ${teamsById[bidTeam]?.short}`:'Waiting for opening bid'}</span></div><div className="bid-actions"><button className="secondary-btn" onClick={()=>bid(selectedTeam)}>Bid for {selectedTeam} · {formatCr(currentBid?nextBid(currentBid):player.basePrice)}</button><button className="primary-btn" onClick={aiTurn}>AI turn <ArrowRight size={15}/></button></div></div>
       <div className="auction-controls"><button className="sell-btn" onClick={sell}>SOLD <Gavel size={16}/></button><button className="unsold-btn" onClick={markUnsold}>UNSOLD</button><button className="text-btn" onClick={()=>setShowSetup(true)}>Session settings</button></div>
      </>:<div className="complete"><Trophy size={42}/><h2>Auction complete</h2><p>All players in the current auction pool have been processed.</p><button className="primary-btn" onClick={restartUnsold}>Run accelerated round</button></div>}
     </div>
     <div className="panel"><div className="panel-heading"><div><span className="eyebrow">FRANCHISE OVERVIEW</span><h2>Team purses</h2></div><button className="text-btn" onClick={()=>setShowSetup(true)}>Edit teams</button></div><div className="purse-grid">{teams.map(t=><div className="purse-card" key={t.id}><div><b style={{color:t.color}}>{t.short}</b><small>{t.squad.length} players</small></div><strong>{formatCr(t.purse)}</strong><div className="progress"><i style={{width:`${Math.max(0,Math.min(100,t.purse/(seedTeams.find(x=>x.id===t.id).purse||1)*100))}%`,background:t.color}}/></div><small>Spent {formatCr(t.spent)}</small></div>)}</div></div>
    </div>
    <aside className="side-column">
     <div className="panel side-panel"><div className="panel-heading"><div><span className="eyebrow">PLAYER POOL</span><h2>Available players</h2></div><button className="icon-btn" onClick={()=>fileRef.current?.click()} title="Import player CSV"><Upload size={16}/></button><input ref={fileRef} type="file" accept=".csv" hidden onChange={importCSV}/></div><div className="searchbox"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search players..."/></div><select className="filter-select" value={roleFilter} onChange={e=>setRoleFilter(e.target.value)}><option value="ALL">All roles</option>{['BATTER','BOWLER','ALL-ROUNDER','WICKETKEEPER'].map(r=><option key={r}>{r}</option>)}</select><div className="player-list">{filtered.slice(0,50).map(p=><button key={p.id} className={`pool-player ${player?.id===p.id?'current':''}`} onClick={()=>setPlayerIndex(players.findIndex(x=>x.id===p.id))}><span><b>{p.name}</b><small>{p.role} · {p.country}</small></span><strong>{formatCr(p.basePrice)}</strong></button>)}</div><small className="muted-note">Showing {filtered.length} available players. Import the official full player CSV to load the complete register.</small></div>
     <div className="panel side-panel"><div className="panel-heading"><div><span className="eyebrow">LATEST ACTIVITY</span><h2>Bid history</h2></div><History size={18}/></div><div className="history-list">{logs.slice(0,12).map((l,i)=><div className="history-row" key={i}><span className="history-dot"/><div><b>{l.teamId} {l.ai?'· AI':''}</b><small>{l.player} · {l.at}</small></div><strong>{formatCr(l.amount)}</strong></div>)}{!logs.length&&<p className="empty-note">Bids will appear here as the auction progresses.</p>}</div></div>
    </aside>
   </section>}
   <section className="panel bottom-panel"><div className="panel-heading"><div><span className="eyebrow">SQUAD MANAGEMENT</span><h2>Franchise squads</h2></div><span className="muted-note">Max 25 players · Max 8 overseas</span></div><div className="squad-grid">{teams.map(t=><div className="squad-card" key={t.id}><div className="squad-title"><b style={{color:t.color}}>{t.short}</b><small>{t.squad.length}/25 · {t.overseasCount}/8 overseas</small></div>{t.squad.length?<div className="squad-names">{t.squad.map(p=><span key={p.id}>{p.name}</span>)}</div>:<small className="muted-note">No players purchased yet</small>}</div>)}</div></section>
  </main>
  <footer><span>IPL 2027 MOCK AUCTION</span><span>Fan-made simulation · Not affiliated with BCCI or IPL</span><span>Public access · Dark edition</span></footer>
  {notice&&<div className="toast">{notice}</div>}
 </div>
}
