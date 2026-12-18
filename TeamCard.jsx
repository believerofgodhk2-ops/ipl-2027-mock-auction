import { formatCr } from '../lib/auction'
export default function TeamCard({team,selected,onClick}) {
 return <button className={`team-card ${selected?'selected':''}`} onClick={onClick} style={{'--team':team.color}}>
  <span className="team-mark">{team.short}</span><span className="team-name">{team.name}</span>
  <strong>{formatCr(team.purse)}</strong><small>{team.slots} slots · {team.overseasSlots} overseas slots</small>
 </button>
}
