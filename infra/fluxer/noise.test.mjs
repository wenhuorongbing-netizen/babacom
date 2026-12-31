// 撤回强力降噪的测试：node --test noise.test.mjs
// 只测“该不该改、改成什么”。真的写进浏览器、Fluxer 认不认，要在测试站上看。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { undo } from './easy/noise.js'

const ours = { __mps__: { version: 1 }, inputVolume: 70, voiceProcessingMode: 'custom', noiseSuppressionBackendPrefV1: 'deep_filter', deepFilterDefaultRetiredMigratedV1: true, echoCancellation: true, vadAutoSensitivity: true }

test('我们改过的人：换回 Fluxer 的默认，别的设置不动，改完不再改', () => {
  const back = undo(JSON.stringify(ours))
  assert.deepEqual(JSON.parse(back), { ...ours, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: null })
  assert.equal(undo(back), null)
})
test('后来按麦克风选过别的方式：默认照样换回来，选的留着', () => {
  const old = { ...ours, voiceProcessingModeByDeviceLabel: { 麦克风: 'studio' } }
  assert.deepEqual(JSON.parse(undo(JSON.stringify(old))), { ...old, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: null })
})
test('给一支麦克风选了“自定义”：那支照旧，别的麦克风换回默认', () => {
  const old = { ...ours, voiceProcessingModeByDeviceLabel: { 麦克风: 'custom' } }
  assert.deepEqual(JSON.parse(undo(JSON.stringify(old))), { ...old, voiceProcessingMode: 'voice' })
})
test('不是我们改的：不动', () => {
  for (const old of [{}, { voiceProcessingMode: 'studio' }, { ...ours, noiseSuppressionBackendPrefV1: 'rnnoise' }, { ...ours, voiceProcessingMode: 'voice' }]) assert.equal(undo(JSON.stringify(old)), null)
})
test('没存过或存坏了：不动，也不报错', () => { for (const bad of [undefined, '{不是 JSON', 'null']) assert.equal(undo(bad), null) })
