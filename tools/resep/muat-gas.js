// Memuat file Apps Script (gas/*.js, tanpa module) ke konteks Node untuk dites.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function muatGas(...nama) {
  const ctx = vm.createContext({ console });
  nama.forEach(n => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'gas', n), 'utf8'), ctx, { filename: n }));
  return ctx;
};
