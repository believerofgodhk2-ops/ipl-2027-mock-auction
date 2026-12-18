export const formatCr = n => `₹${Number(n).toFixed(2)} Cr`
export const nextBid = current => current < 1 ? current + 0.05 : current < 2 ? current + 0.10 : current < 5 ? current + 0.20 : current + 0.25
export function canBuy(team, player, amount) {
  if (!team || team.squad.length >= 25 || team.purse + 1e-8 < amount) return false
  if (player.overseas && team.overseasCount >= 8) return false
  const slotsLeft = 25 - team.squad.length
  return team.purse - amount >= 0 && slotsLeft > 0
}
export function aiShouldBid(team, player, strategy, amount) {
  if (!canBuy(team, player, amount)) return false
  const roleCounts = team.squad.reduce((a,p)=>(a[p.role]=(a[p.role]||0)+1,a),{})
  const need = Math.max(0, 3 - (roleCounts[player.role] || 0))
  const budgetRatio = amount / Math.max(team.purse, 0.1)
  const overseasPenalty = player.overseas && team.overseasCount >= 6 ? 0.3 : 0
  const styles = {balanced:0.58,aggressive:0.88,budget:0.38,allrounder:player.role==="ALL-ROUNDER"?0.9:0.3,bowling:player.role==="BOWLER"?0.9:0.25}
  const appetite = (styles[strategy] ?? styles.balanced) + Math.min(0.25, need*0.06) - overseasPenalty
  return budgetRatio < appetite && Math.random() < Math.max(0.15, appetite - budgetRatio*0.35)
}
export function csvToPlayers(text) {
  const lines = text.trim().split(/\r?\n/)
  const headers = lines.shift().split(",").map(x=>x.trim().toLowerCase())
  const idx = key => headers.indexOf(key)
  return lines.map((line,i)=>{
    const cols = line.split(",").map(x=>x.trim())
    const role = (cols[idx("role")] || cols[idx("specialism")] || "BATTER").toUpperCase().replace("BATSMAN","BATTER")
    const country = cols[idx("country")] || "India"
    const base = Number(cols[idx("baseprice")] || cols[idx("base_price")] || cols[idx("reserve price rs lakh")] || 30)
    const priceCr = base > 10 ? base/100 : base
    return {id:cols[idx("id")] || `CSV-${i+1}`,name:cols[idx("name")] || `${cols[idx("first name")]||""} ${cols[idx("surname")]||""}`.trim(),country,role,basePrice:priceCr,set:cols[idx("set")]||"Imported",status:cols[idx("status")]||"Uncapped",overseas:country.toLowerCase()!=="india"}
  }).filter(p=>p.name && p.basePrice>0)
}
