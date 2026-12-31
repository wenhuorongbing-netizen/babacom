// 音效板不限次数，靠的是这个文件：在通话里把“放哪一声”直接送给大家，不经过 Fluxer 的接口。
// 官方网页（web.js）、老人版（../app.js）和音效板（app.js）都用它。声音文件还是各人自己去服务器取。
// Fluxer 的接口照样每 30 秒叫 3 次，给官方应用和还没刷新的网页听。所以同一声可能来两次，先到的放，后到的跳过。
const TOPIC = 'bb-sound'

const came = [] // 这几秒来过的、另一条路还没送到的
export function first(way, user, hash) {
  const now = Date.now()
  while (came[0]?.at < now - 5000) came.shift()
  const same = came.findIndex(x => x.way !== way && x.user === user && x.hash === hash)
  if (same < 0) return came.push({ way, user, hash, at: now }) > 0
  came.splice(same, 1)
  return false
}

// 听别人放的。是谁放的看语音服务器给的身份，不看消息里写的；只认这个人自己的声音文件。
// 一个账号开两个标签页进同一个通话，两页都会送，同一下（id）只算一次。手点不出 5 秒 50 下，多出来的不放
const heard = [], MOST = 50
function fresh(user, id) {
  while (heard[0]?.at < Date.now() - 5000) heard.shift()
  const his = heard.filter(x => x.user === user)
  return his.length < MOST && !his.some(x => x.id === id) && heard.push({ user, id, at: Date.now() }) > 0
}
export function listen(room, play) {
  room.on('dataReceived', (bytes, from, _, topic) => {
    const user = topic === TOPIC && /^user_(\d+)/.exec(from?.identity)?.[1]
    if (!user || room.localParticipant?.identity?.startsWith(`user_${user}_`)) return // 自己放的，音效板里已经响过
    try {
      const { id, path, hash, ms } = JSON.parse(new TextDecoder().decode(bytes))
      const own = /^\/(?:media\/)?entrance-sounds\/(\d+)\/(\w+)\.\w+$/.exec(path)
      if (own?.[1] !== user || own[2] !== hash || !(ms > 0 && ms < 10000)) return
      if (fresh(user, id) && first('call', user, hash)) play({ user_id: user, hash, url: (globalThis.bbSite || location.origin) + path, duration_ms: ms })
    } catch {}
  })
}

// 音效板开在小窗里、设置里或别的标签页里，通话只在其中一个标签页，所以隔着标签页问。
// 有通话的那一页用 carry 应答：now() 给出正在哪个频道，和它的 LiveKit 房间；送不了消息就不给房间。
// Fluxer 自己的新语音引擎也有 publishData，但里面是空的；LiveKit 的才有 sendDataPacket
const sends = room => !!room?.engine?.sendDataPacket && room.localParticipant.permissions?.canPublishData !== false
export function carry(now) {
  const line = new BroadcastChannel(TOPIC)
  line.onmessage = async ({ data: { id, channel, sound } }) => {
    const call = id && now()
    if (!call || (sound && (channel !== call.channel || !sends(call.room)))) return
    if (sound) await call.room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify({ id, ...sound })), { reliable: true, topic: TOPIC })
    line.postMessage({ to: id, channel: call.channel, sends: sends(call.room) })
  }
}

// 音效板用：问正在哪个频道通话、送不送得了，或者交出去一声。没有人应就是 undefined
let line, last = 0
const waits = new Map()
function ask(what, wait) {
  if (!line) {
    line = new BroadcastChannel(TOPIC)
    line.onmessage = e => waits.get(e.data.to)?.(e.data)
  }
  const id = `${performance.timeOrigin}-${++last}`
  line.postMessage({ id, ...what })
  return new Promise(done => { waits.set(id, done); setTimeout(done, wait) }).finally(() => waits.delete(id))
}
export const where = () => ask({}, 400)
export const hand = (channel, { url, hash, duration_ms: ms }) => ask({ channel, sound: { path: new URL(url).pathname, hash, ms } }, 2000)
