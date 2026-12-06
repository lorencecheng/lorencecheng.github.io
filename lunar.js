/* 这个文件只是“取库器”：GitHub Pages 上没有 436KB 的真库，
   先试 jsDelivr，再试 unpkg，任一个成功即可。
   本机（局域网服务器）目录里的 lunar.js 是真库，覆盖此文件也不影响。 */
if (typeof Solar === "undefined") {
  document.write('<scr' + 'ipt src="https://cdn.jsdelivr.net/npm/lunar-javascript@1.7.8/lunar.js"><\/scr' + 'ipt>');
}
if (typeof Solar === "undefined") {
  document.write('<scr' + 'ipt src="https://unpkg.com/lunar-javascript@1.7.8/lunar.js"><\/scr' + 'ipt>');
}
