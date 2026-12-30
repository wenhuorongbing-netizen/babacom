// 默认强力降噪的测试：node --test noise.test.mjs
// 只测“该不该改、改成什么”。真的写进浏览器、Fluxer 认不认，要在测试站上看。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strong } from './easy/noise.js'

const change = old => JSON.parse(strong(old && JSON.stringify(old)))
const deep = { voiceProcessingMode: 'custom', noiseSuppressionBackendPrefV1: 'deep_filter', deepFilterDefaultRetiredMigratedV1: true, echoCancellation: true, vadAutoSensitivity: true }

test('没存过设置的人：给一份 Fluxer 认的新记录', () => {
  assert.deepEqual(change(undefined), { __mps__: { version: 1 }, ...deep })
})
test('只改过音量的人：别的设置不动', () => {
  assert.deepEqual(change({ __mps__: { version: 1 }, inputVolume: 70, voiceProcessingMode: 'voice', noiseSuppressionBackendPrefV1: null, voiceProcessingModeByDeviceLabel: {} }),
    { __mps__: { version: 1 }, inputVolume: 70, voiceProcessingModeByDeviceLabel: {}, ...deep })
})
test('自己选过的人：不动', () => {
  for (const old of [{ voiceProcessingMode: 'studio' }, { voiceProcessingMode: 'custom' }, { noiseSuppressionBackendPrefV1: 'none' }, { voiceProcessingModeByDeviceLabel: { 麦克风: 'voice' } }]) assert.equal(strong(JSON.stringify(old)), null)
})
test('存坏了的记录：不动，也不报错', () => { for (const bad of ['{不是 JSON', 'null']) assert.equal(strong(bad), null) })
test('改过一次就不再改', () => { assert.equal(strong(strong()), null) })
