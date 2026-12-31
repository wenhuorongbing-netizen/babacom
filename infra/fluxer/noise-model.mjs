// 取通话降噪用的模型和运行库，放进 easy/noise/model/。在 infra/fluxer 里执行：node noise-model.mjs
// 不入仓（约 14 MB），传 easy/ 到服务器之前先取一次。版本和哈希都写死，对不上就不要。
// 模型是 Ceva 的 DPDFNet（Apache-2.0），运行库是微软的 ONNX Runtime Web（MIT），许可文件在 easy/noise/ 里。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const MODEL = ['https://huggingface.co/Ceva-IP/DPDFNet/resolve/dd6818d00f50c836fed43a6243ebe49116de5964/onnx/dpdfnet2_48khz_hr.onnx', 'sha256', 'fwV1pc7Auk/9j4vWV+BtAH5MzdlV12+quSK50ykdwUs=']
const RUNTIME = ['https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz', 'sha512', '5GeH+bWQ+HxM10z7erGlsWqryrwMbSvm/1tkIsKTT48g0fI19VXVVC435t4t7VsPdSQeS7NmuZPXrQ73k82URw==']

async function get([url, kind, hash]) {
  const r = await fetch(url), data = Buffer.from(await r.arrayBuffer())
  if (createHash(kind).update(data).digest('base64') !== hash) throw Error(`${url} 的哈希对不上，HTTP ${r.status}`)
  return data
}

const to = fileURLToPath(new URL('./easy/noise/model/', import.meta.url))
const [model, runtime] = await Promise.all([get(MODEL), get(RUNTIME)])
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'babacom-noise-')), from = path.join(tmp, 'package/dist')
const names = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']
execFileSync('tar', ['-xzf', '-', ...names.map(n => 'package/dist/' + n)], { cwd: tmp, input: runtime })
fs.mkdirSync(to, { recursive: true })
fs.writeFileSync(path.join(to, 'model.onnx'), model)
// 网页服务器不认识 .mjs 时会给错类型，浏览器就不肯运行，所以都存成 .js
fs.writeFileSync(path.join(to, 'ort.js'), fs.readFileSync(path.join(from, names[0])))
fs.writeFileSync(path.join(to, 'ort-wasm.js'), fs.readFileSync(path.join(from, names[1])))
fs.writeFileSync(path.join(to, 'ort.wasm.gz'), zlib.gzipSync(fs.readFileSync(path.join(from, names[2])), { level: 9 }))
fs.rmSync(tmp, { recursive: true })
for (const f of fs.readdirSync(to)) console.log(f, (fs.statSync(path.join(to, f)).size / 1e6).toFixed(1), 'MB')
