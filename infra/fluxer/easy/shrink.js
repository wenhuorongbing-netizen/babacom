// 保存头像、横幅、社区图标时，先把图变小再上传。
// Fluxer 裁完图一律存成 PNG，一张普通照片就有 2 MB。换成 WebP 后小十倍左右，尺寸不变。
// 只碰大的静态 PNG。不支持 WebP 的浏览器（iPhone）、会动的图、转换出错，都照原样发。
// p2p.js 加载它。官方应用不加载我们的脚本。
const BIG = 200_000
const PNG = /"data:image\/png;base64,([A-Za-z0-9+/=]+)"/g

const toWebp = async base64 => {
  const raw = atob(base64)
  if (raw.slice(0, raw.indexOf('IDAT')).includes('acTL')) return null // 会动的 PNG
  const picture = await createImageBitmap(new Blob([Uint8Array.from(raw, c => c.charCodeAt(0))]))
  const canvas = Object.assign(document.createElement('canvas'), { width: picture.width, height: picture.height })
  canvas.getContext('2d').drawImage(picture, 0, 0)
  const url = canvas.toDataURL('image/webp', 0.9)
  return url.startsWith('data:image/webp') && url.length < base64.length ? url : null
}

const shrink = async body => {
  for (const [whole, base64] of body.matchAll(PNG)) {
    const url = base64.length > BIG && await toWebp(base64).catch(() => null)
    if (url) body = body.replace(whole, `"${url}"`)
  }
  return body
}

const send = XMLHttpRequest.prototype.send
XMLHttpRequest.prototype.send = function (body) {
  if (typeof body !== 'string' || body.length < BIG || !body.includes('"data:image/png;base64,')) return send.call(this, body)
  shrink(body).then(smaller => send.call(this, smaller))
}
