const fs = require('node:fs')
const path = require('node:path')
const { DatabaseSync } = require('node:sqlite')
const sources = new Map()

function playerStore(local, source) {
  if (source === 'pc') return local
  if (source !== 'phone') throw Error('Invalid player source')
  const file = path.resolve(__dirname, '../../work/phone/kunal/practice.sqlite')
  if (!fs.existsSync(file)) throw Error('Phone demo has not started')
  if (!sources.has(file)) {
    const phone = new DatabaseSync(file)
    phone.exec('PRAGMA busy_timeout=3000')
    sources.set(file,phone)
  }
  return sources.get(file)
}
function prepareStore(db){
  db.exec(`CREATE TABLE IF NOT EXISTS adjustments(
    id INTEGER PRIMARY KEY, uid INTEGER NOT NULL, delta INTEGER NOT NULL,
    balance INTEGER NOT NULL, reason TEXT NOT NULL, created TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS revocations(uid INTEGER PRIMARY KEY, cut INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS plays_uid_idx ON plays(uid,id);
  CREATE INDEX IF NOT EXISTS plays_round_idx ON plays(game,issue);
  CREATE INDEX IF NOT EXISTS adjustments_player ON adjustments(uid,id)`)
}
function ledger(db,uid) {
  const rows=db.prepare(`SELECT id, game, issue, choice, stake, payout FROM plays WHERE uid=? ORDER BY id DESC LIMIT 40`).all(uid)
  const adjustments=db.prepare('SELECT delta,balance,created FROM adjustments WHERE uid=? ORDER BY id DESC LIMIT 20').all(uid)
  const rewards=db.prepare('SELECT day,prize FROM spins WHERE uid=? ORDER BY id DESC LIMIT 14').all(uid)
  return {rows,adjustments,rewards}
}
function summarize(db,now){
 const count=db.prepare('SELECT COUNT(*) entries,COUNT(*) FILTER (WHERE payout IS NULL) open,COUNT(DISTINCT uid) players,COALESCE(SUM(stake),0) stake,COALESCE(SUM(payout),0) paid,COALESCE(SUM(CASE WHEN payout IS NULL THEN stake ELSE 0 END),0) pending FROM plays').get()
 const games=db.prepare('SELECT game, COUNT(*) n,COUNT(DISTINCT uid) people,SUM(stake) coins FROM plays GROUP BY game ORDER BY coins DESC').all()
 const jetIssue=Math.floor(now/24000)
 const jet=db.prepare("SELECT COUNT(*) n,COALESCE(SUM(stake),0) coins FROM plays WHERE game='jet' AND issue=? AND payout IS NULL").get(jetIssue)
 return {count,games,jet,jetIssue}
}
module.exports={playerStore,prepareStore,ledger,summarize}
