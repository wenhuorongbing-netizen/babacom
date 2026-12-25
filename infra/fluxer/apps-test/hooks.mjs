// 测试在 node 里跑小程序：把浏览器里由外壳给的两种名字（sdk、app/…）指到文件上。
// 测试里按路径引入小程序的文件，如 import('../easy/apps/chess/rules.js')，它里面的 app/… 就指同一个目录。
import { registerHooks } from 'node:module';
const apps = new URL('../easy/apps/', import.meta.url);
registerHooks({ resolve(name, from, next) {
  if (name === 'sdk') return next(new URL('sdk.js', apps).href, from);
  const file = name.match(/^app\/(.+)$/)?.[1];
  if (!file) return next(name, from);
  return next(new URL(file.startsWith('vendor/') ? '../../' + file : file, from.parentURL).href, from);
} });
