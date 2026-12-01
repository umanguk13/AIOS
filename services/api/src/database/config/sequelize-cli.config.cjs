require('ts-node/register/transpile-only');

const configModule = require('./database.config.ts');

module.exports = configModule.default ?? configModule;
