const fs = require('node:fs');
const output = 'dist/io.ecms.ai-bulk-layer-toggle';
fs.rmSync(output, {recursive: true, force: true});
for (const dir of ['CSXS', 'client', 'host']) {
  fs.cpSync(dir, output + '/' + dir, {recursive: true});
}
