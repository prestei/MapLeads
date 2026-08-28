const { join } = require("node:path");

/** Cache local ao projeto — evita depender de $HOME (ex.: sandbox do Cursor). */
module.exports = {
  cacheDirectory: join(__dirname, ".cache", "puppeteer"),
};
